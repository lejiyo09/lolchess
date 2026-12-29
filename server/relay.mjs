#!/usr/bin/env node
/* TFT Tournament Lab — multiplayer relay (zero dependencies, Node 18+).
   - Serves this repo's static files over http (so LAN players can open http://<ip>:8787 and use same-origin ws://).
   - WebSocket endpoint /ws (RFC 6455, text frames only) with rooms:
       client → {t:'join', room, name}            server → {t:'welcome', id, host, room}
       server → {t:'roster', members:[{id,name,tac}], host}   (broadcast on every join/leave)
       client → {t:'send', to:'all'|'host'|'others'|<id>, data}  server → {t:'msg', from, data}
     First member of a room is host; if the host leaves, the next member becomes host.
   The relay never looks at game data: the host's browser is authoritative (see js/mp.js).
   Usage: node server/relay.mjs [port]   (env PORT also works; default 8787) */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.argv[2] || process.env.PORT || 8787);
const MAX_MSG = 4 * 1024 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.resolve(ROOT, '.' + p);
  if (!file.startsWith(ROOT + path.sep) || /(^|[\\/])\.(?!well-known)/.test(path.relative(ROOT, file))) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
});

/* ---------- RFC 6455 ---------- */
function frame(str, op = 1) {
  const data = Buffer.from(str); const n = data.length; let head;
  if (n < 126) head = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, data]);
}
const rooms = new Map(); // room → { members: Map(id → client), host: id }
let nextId = 1;

server.on('upgrade', (req, sock) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws' || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { sock.destroy(); return; }
  const key = req.headers['sec-websocket-key']; if (!key) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);
  const c = { id: 'p' + (nextId++), sock, name: '', room: null, buf: Buffer.alloc(0), parts: [], alive: true };
  const send = obj => { if (!sock.destroyed) sock.write(frame(JSON.stringify(obj))); };
  c.send = send;
  sock.on('data', d => {
    c.buf = Buffer.concat([c.buf, d]);
    while (c.buf.length >= 2) {
      const b0 = c.buf[0], b1 = c.buf[1]; const fin = b0 & 0x80, op = b0 & 0x0f, masked = b1 & 0x80; let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (c.buf.length < 10) return; len = Number(c.buf.readBigUInt64BE(2)); off = 10; }
      if (len > MAX_MSG) { sock.destroy(); return; }
      const need = off + (masked ? 4 : 0) + len; if (c.buf.length < need) return;
      let payload = c.buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const m = c.buf.subarray(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
      c.buf = c.buf.subarray(need);
      if (op === 8) { try { sock.write(Buffer.from([0x88, 0])); } catch {} sock.end(); return; }
      if (op === 9) { sock.write(frame(payload.toString(), 10)); continue; }
      if (op === 10) { c.alive = true; continue; }
      if (op === 1 || op === 2 || op === 0) { c.parts.push(payload); if (!fin) continue; const txt = Buffer.concat(c.parts).toString(); c.parts = []; onMessage(c, txt); }
    }
  });
  sock.on('close', () => leave(c));
  sock.on('error', () => leave(c));
});

function roster(r) {
  const room = rooms.get(r); if (!room) return;
  const msg = { t: 'roster', room: r, host: room.host, members: [...room.members.values()].map(m => ({ id: m.id, name: m.name, tac: m.tac, arena: m.arena })) };
  room.members.forEach(m => m.send(msg));
}
function onMessage(c, txt) {
  let m; try { m = JSON.parse(txt); } catch { return; }
  if (m.t === 'join') {
    if (c.room) return;
    const r = String(m.room || '').trim().slice(0, 24).toUpperCase(); if (!r) return c.send({ t: 'error', msg: 'room required' });
    let room = rooms.get(r); if (!room) { room = { members: new Map(), host: c.id, ver: m.ver }; rooms.set(r, room); }
    if (room.ver !== m.ver) return c.send({ t: 'error', msg: `앱 버전이 서로 달라 함께할 수 없어 (방장 ${room.ver || '옛 버전'} · 참가자 ${m.ver || '옛 버전'}). 둘 다 새로고침해서 같은 버전으로 맞춰 줘.` });
    if (room.members.size >= 8) return c.send({ t: 'error', msg: 'room full (8)' });
    if (room.started && !m.rejoin) return c.send({ t: 'error', msg: 'game already started' });
    c.name = String(m.name || '').trim().slice(0, 16) || c.id; c.tac = /^\d{1,7}$/.test(m.tac) ? String(m.tac) : '1'; c.arena = /^[a-z]{1,16}$/.test(m.arena) ? m.arena : undefined; c.room = r; room.members.set(c.id, c);
    c.send({ t: 'welcome', ver: room.ver, id: c.id, host: room.host, room: r }); roster(r); return;
  }
  const room = c.room && rooms.get(c.room); if (!room) return;
  if (m.t === 'lock') { if (c.id === room.host) room.started = true; return; }
  if (m.t === 'send') {
    const out = { t: 'msg', from: c.id, data: m.data };
    if (m.to === 'all') room.members.forEach(x => x.send(out));
    else if (m.to === 'others') room.members.forEach(x => { if (x !== c) x.send(out); });
    else if (m.to === 'host') room.members.get(room.host)?.send(out);
    else room.members.get(m.to)?.send(out);
  }
}
function leave(c) {
  if (!c.room) return; const r = c.room; c.room = null; const room = rooms.get(r); if (!room) return;
  room.members.delete(c.id);
  if (!room.members.size) { rooms.delete(r); return; }
  if (room.host === c.id) room.host = room.members.keys().next().value;
  roster(r);
}
setInterval(() => rooms.forEach(room => room.members.forEach(m => { try { m.sock.write(Buffer.from([0x89, 0])); } catch {} })), 25000).unref();

server.listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log(`TFT Lab relay on :${PORT}\n  this PC:  http://localhost:${PORT}/\n${ips.map(ip => `  LAN:      http://${ip}:${PORT}/`).join('\n')}\n  ws path:  /ws`);
});

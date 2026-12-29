/* Data & Settings — TFT dataset status, validation, import/export, backups and preferences */
'use strict';
(function (TL) {
  const V = {};
  const slug = s => String(s).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ---------- converters ---------- */
  TL.convert = {
    detect(o) {
      if (!o || typeof o !== 'object') return 'unknown';
      if (o.setData && o.sets && o.items) return 'cdragon';
      if (o['patch-info'] && o.champions && o.traits) return 'bundle';
      if (o.type === 'tft-lab-comp') return 'comp';
      if (o.version === 2 && o.settings) return 'state';
      if (Array.isArray(o.champions) && o.traits && !Array.isArray(o.traits)) return 'legacy';
      if (o.schemaVersion && o.dataVersion) return 'patch-info';
      if (o.meta && Array.isArray(o.arenas)) return 'arenas';
      if (o.meta && Array.isArray(o.tacticians)) return 'tacticians';
      if (o.meta && Array.isArray(o.champions)) return 'champions';
      if (o.meta && Array.isArray(o.traits)) return 'traits';
      if (o.meta && Array.isArray(o.items)) return 'items';
      if (o.meta && Array.isArray(o.augments)) return 'augments';
      if (o.odds && o.poolSize) return 'shop-odds';
      if (o.meta && Array.isArray(o.comps)) return 'meta-comps';
      if (o.meta && Array.isArray(o.decks)) return 'tier-decks';
      if (o.xpToNext && o.stageDamage) return 'game-rules';
      return 'unknown';
    },
    legacy(o) { // v0.1.0 dataset → bundle (keeps current items/augments/rules)
      const b = TL.clone(TL.data.bundle());
      const traitNames = new Set(o.champions.flatMap(c => c.traits || []));
      const uniq = new Set(o.uniqueTraits || []);
      b.traits.traits = [...traitNames].map(n => { const old = b.traits.traits.find(t => t.name === n); const bp = o.traits[n] || (uniq.has(n) ? [1] : null); return { ...(old || { id: slug(n), name: n, nameKo: null, description: '', champions: [], notes: [] }), type: uniq.has(n) ? 'unique' : (old?.type || 'trait'), countMode: old?.countMode || 'units', tiers: (bp || [1]).map(m => ({ min: +m, effect: old?.tiers?.find(t => t.min === +m)?.effect || '' })), status: 'unverified' }; });
      b.champions.champions = o.champions.map(c => { const old = TL.data.champByName(c.name); return { id: old?.id || slug(c.name), name: c.name, nameKo: old?.nameKo || null, cost: +c.cost, traits: c.traits || [], role: c.role || '', effects: [], unlock: !!c.unlock, unlockCondition: old?.unlockCondition || null, status: 'unverified' }; });
      b.champions.meta = { ...b.champions.meta, source: o.source || 'v0.1.0 dataset', patch: o.snapshot || 'v0.1.0', status: 'unverified', updated: TL.today() };
      b.traits.meta = { ...b.traits.meta, source: o.source || 'v0.1.0 dataset', patch: o.snapshot || 'v0.1.0', status: 'unverified', updated: TL.today() };
      b['patch-info'] = { ...b['patch-info'], dataVersion: 'legacy-import-' + TL.today(), currentDataPatch: o.snapshot || 'v0.1.0 dataset' };
      return b;
    },
    cdragonSets(o) { return (o.setData || []).map(s => ({ mutator: s.mutator, number: s.number, champions: (s.champions || []).length })).sort((a, b) => b.number - a.number); },
    cdragon(o, mutator, status, patchLabel) {
      const sd = o.setData.find(s => s.mutator === mutator); if (!sd) throw new Error('세트 없음: ' + mutator);
      const items = Object.fromEntries(o.items.map(i => [i.apiName, i]));
      const clean = (desc, eff) => { if (!desc) return ''; const e = {}; Object.entries(eff || {}).forEach(([k, v]) => { if (typeof v === 'number') e[k.toLowerCase()] = v; }); return desc.replace(/@([A-Za-z0-9_]+)(?:\*([0-9.]+))?@/g, (m, k, mul) => { const v = e[k.toLowerCase()]; if (v == null) return '?'; const x = v * (mul ? +mul : 1); return Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1); }).replace(/@[^@\s]*@?/g, '').replace(/%i:[^%]*%/g, '').replace(/\{\{[^}]*\}\}/g, '').replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); };
      const traits = (sd.traits || []).map(t => { const tiers = (t.effects || []).map(e => ({ min: e.minUnits, effect: '' })).filter(x => x.min >= 1); return { id: slug(t.name), name: t.name, nameKo: null, type: tiers.length === 1 && tiers[0].min === 1 ? 'unique' : 'trait', countMode: 'units', description: clean(t.desc, {}), tiers: tiers.length ? tiers : [{ min: 1, effect: '' }], champions: [], status, notes: ['CommunityDragon 변환 — 단계 효과 수치는 desc 참고'], apiName: t.apiName }; });
      const tn = new Set(traits.map(t => t.name));
      const champions = (sd.champions || []).filter(c => c.cost >= 1 && c.cost <= 10 && (c.traits || []).length && c.traits.every(t => tn.has(t))).map(c => ({ id: slug(c.name) + (c.apiName ? '' : ''), name: c.name, nameKo: null, cost: c.cost, traits: c.traits, role: c.role || '', effects: [], unlock: false, unlockCondition: null, status, apiName: c.apiName, stats: c.stats ? { hp: c.stats.hp, ad: c.stats.damage, as: c.stats.attackSpeed, range: c.stats.range, mana: c.stats.mana } : null, ability: c.ability ? { name: c.ability.name, desc: clean(c.ability.desc, Object.fromEntries((c.ability.variables || []).map(v => [v.name, (v.value || [])[1]]))) } : null }));
      const seen = {}; champions.forEach(c => { if (seen[c.id]) c.id += '-' + (++seen[c.id]); else seen[c.id] = 1; });
      traits.forEach(t => { t.champions = champions.filter(c => c.traits.includes(t.name)).map(c => c.name); });
      const augments = (sd.augments || []).map(a => items[a]).filter(Boolean).map(a => ({ id: slug(a.name || a.apiName), name: a.name, tier: /_III|Prismatic|T3/i.test(a.apiName + (a.icon || '')) ? 'Prismatic' : /_II|Gold|T2/i.test(a.apiName + (a.icon || '')) ? 'Gold' : 'Silver', description: clean(a.desc, a.effects), kind: (a.associatedTraits || []).length ? 'trait' : 'general', categories: [], relatedTraits: (a.associatedTraits || []).map(x => traits.find(t => t.apiName === x)?.name).filter(Boolean), numbers: a.effects || null, status: 'unverified', apiName: a.apiName }));
      const auSeen = {}; augments.forEach(a => { a.rounds = TL.data.augRounds(a.id); if (auSeen[a.id]) a.id += '-' + (++auSeen[a.id]); else auSeen[a.id] = 1; });
      const b = TL.clone(TL.data.bundle());
      const meta = (n) => ({ set: sd.number, patch: patchLabel, source: ['CommunityDragon ' + mutator], updated: TL.today(), status, count: n });
      b.champions = { meta: meta(champions.length), champions }; b.traits = { meta: meta(traits.length), traits };
      if (augments.length) b.augments = { meta: { ...meta(augments.length), note: '등급은 apiName/아이콘 패턴으로 추정(unverified). 확인 후 수정 필요.' }, augments };
      b['patch-info'] = { ...b['patch-info'], set: sd.number, dataVersion: `cdragon-${mutator}-${TL.today()}`, currentDataPatch: patchLabel };
      return b;
    },
  };

  /* ---------- import flow ---------- */
  async function handleFiles(files) {
    let cand = TL.clone(TL.data.bundle()); const labels = []; let touched = false;
    for (const f of files) {
      let o; try { o = JSON.parse(await TL.readFile(f)); } catch (e) { TL.toast(`${f.name}: JSON 파싱 실패`, 'err'); continue; }
      const kind = TL.convert.detect(o);
      if (kind === 'bundle') { cand = o; touched = true; labels.push(f.name + ' (전체 번들)'); }
      else if (kind === 'legacy') { cand = TL.convert.legacy(o); touched = true; labels.push(f.name + ' (v0.1.0 데이터셋)'); }
      else if (kind === 'cdragon') { await cdragonDialog(o, f.name); return; }
      else if (['patch-info', 'champions', 'traits', 'items', 'augments', 'shop-odds', 'game-rules', 'meta-comps', 'tier-decks', 'arenas', 'tacticians'].includes(kind)) { cand[kind] = o; touched = true; labels.push(`${f.name} (${kind})`); }
      else if (kind === 'state') { TL.toast('앱 기록 백업 파일이야 — 아래 "앱 기록 복원"을 사용해.', 'err'); }
      else TL.toast(`${f.name}: 알 수 없는 형식`, 'err');
    }
    if (touched) previewApply(cand, labels.join(', '));
  }
  async function cdragonDialog(o, name) {
    const sets = TL.convert.cdragonSets(o);
    TL.modal('CommunityDragon 데이터 변환', `<p class="small">${TL.esc(name)} — 변환할 세트(mutator)를 골라. Set 19가 PBE/라이브에 반영되면 <code>TFTSet19</code>가 나타나.</p>
      <div class="field"><label>세트</label><select id="cdSet">${sets.map(s => `<option value="${TL.esc(s.mutator)}">${TL.esc(s.mutator)} (Set ${s.number}, ${s.champions}개 유닛)</option>`).join('')}</select></div>
      <div class="fgrid" style="margin-top:6px"><div class="field"><label>검증 상태</label><select id="cdSt"><option value="pbe">pbe</option><option value="live">live</option><option value="unverified">unverified</option></select></div><div class="field"><label>패치 표기</label><input id="cdP" placeholder="예: 19.2 live"/></div></div>
      <div class="notice tiny" style="margin-top:6px">챔피언·특성 단계·증강은 교체, 아이템/상점 확률/규칙은 현재 값 유지. 해금 정보·한글명·증강 등급은 CDragon에 없거나 추정이라 변환 후 확인이 필요해.</div>`,
    { buttons: [{ label: '취소' }, { label: '변환', cls: 'primary', onClick: () => { try { const b = TL.convert.cdragon(o, TL.$('#cdSet').value, TL.$('#cdSt').value, TL.$('#cdP').value || TL.$('#cdSet').value); setTimeout(() => previewApply(b, name + ' → ' + TL.$('#cdSet')?.value), 50); } catch (e) { TL.toast('변환 실패: ' + e.message, 'err'); } } }] });
  }
  function previewApply(cand, label) {
    const v = TL.data.validate(cand);
    let diff, diffError = '';
    try { diff = TL.data.diff(TL.data.bundle(), cand); }
    catch (e) {
      diffError = e && e.message ? e.message : String(e);
      diff = {
        champions: { added: [], removed: [], changed: [] },
        traits: { added: [], removed: [], changed: [] },
        items: { added: [], removed: [] },
        augments: { added: [], removed: [] },
        arenas: { added: [], removed: [], changed: [] },
        tacticians: { added: [], removed: [], changed: [] },
        odds: [], rules: []
      };
    }
    const list = (t, arr) => arr.length ? `<div class="tiny"><b>${t}</b> ${arr.slice(0, 40).map(TL.esc).join(', ')}${arr.length > 40 ? ` 외 ${arr.length - 40}` : ''}</div>` : '';
    const body = `<div class="tiny">${TL.esc(label)}</div>
      <h4>검증 결과</h4>${v.errors.length ? `<div class="notice red tiny">오류 ${v.errors.length}개 — 그대로는 적용할 수 없어. "자동 복구 후 적용"을 쓰거나 파일을 수정해.<br>${v.errors.slice(0, 15).map(TL.esc).join('<br>')}</div>` : '<div class="notice green tiny">오류 없음</div>'}${v.warnings.length ? `<details><summary>경고 ${v.warnings.length}개</summary><div class="tiny">${v.warnings.slice(0, 60).map(TL.esc).join('<br>')}</div></details>` : ''}
      ${diffError ? `<div class="notice tiny">변경 내역 계산을 생략했어: ${TL.esc(diffError)}</div>` : ''}
      <h4>변경 내역 (현재 → 가져올 데이터)</h4><div class="tiny gold-t">${TL.esc(TL.data.diffSummary(diff))}</div>
      ${list('챔피언 추가:', diff.champions.added)}${list('챔피언 제거:', diff.champions.removed)}${list('챔피언 변경:', diff.champions.changed)}${list('특성 추가:', diff.traits.added)}${list('특성 제거:', diff.traits.removed)}${list('특성 단계 변경:', diff.traits.changed)}${list('아이템 +:', diff.items.added)}${list('아이템 −:', diff.items.removed)}${list('증강 +:', diff.augments.added.slice(0, 20))}${list('증강 −:', diff.augments.removed.slice(0, 20))}${list('아레나 추가:', diff.arenas.added)}${list('아레나 제거:', diff.arenas.removed)}${list('전략가 추가:', diff.tacticians.added)}${list('전략가 제거:', diff.tacticians.removed)}${list('상점 확률:', diff.odds)}${list('규칙:', diff.rules)}
      <div class="notice blue tiny" style="margin-top:6px">적용 전 현재 데이터셋은 IndexedDB에 자동 백업돼(최근 8개 유지). 저장된 조합/기록에서 사라진 챔피언은 표시되지 않을 수 있어.</div>`;
    const btns = [{ label: '취소' }];
    if (v.errors.length) btns.push({ label: '자동 복구 후 적용', cls: 'gold', onClick: () => { const r = TL.data.repair(cand); doApply(r.fixed, label + ' (복구)', r.log); } });
    else btns.push({ label: '적용', cls: 'primary', onClick: () => doApply(cand, label) });
    TL.modal('데이터 가져오기 미리 보기', body, { buttons: btns });
  }
  async function doApply(b, label, repairLog) {
    try { const r = await TL.data.apply(b, label); TL.refreshHeader(); render(); TL.toast('데이터 적용 완료: ' + TL.data.diffSummary(r.diff), 'ok'); if (repairLog?.length) TL.modal('자동 복구 내역', '<div class="tiny">' + repairLog.map(TL.esc).join('<br>') + '</div>'); }
    catch (e) { TL.modal('적용 실패', `<pre>${TL.esc(e.message)}</pre>`); }
  }

  /* ---------- render ---------- */
  async function render() {
    const el = TL.$('#view-settings'); const b = TL.data.bundle(); const p = b['patch-info']; const s = TL.state.settings;
    const v = TL.data.validate(b);
    const rows = [['patch-info', p.dataVersion, p.currentDataPatch, '-', p.built, '-'], ...TL.DATA_FILES.slice(1).map(f => { const m = b[f].meta || {}; const n = (b[f][f] || b[f].champions || b[f].traits || b[f].items || b[f].augments || []).length || (f === 'shop-odds' ? Object.keys(b[f].odds || {}).length + ' 레벨' : f === 'game-rules' ? Object.keys(b[f]).length - 1 + ' 항목' : ''); return [f, n, m.patch, Array.isArray(m.source) ? m.source.join(' · ') : m.source, m.updated, m.status]; }), ...TL.OPTIONAL_DATA_FILES.map(f => { const d = b[f] || {}; const m = d.meta || {}; return [f, (d[f] || []).length ? (d[f] || []).length + '개' : '목록 준비 중', m.patch, Array.isArray(m.source) ? m.source.join(' · ') : m.source, m.updated, m.status]; })];
    const MC = TL.data.meta(); if (MC) rows.push(['meta-comps', MC.comps.length + ' 조합', MC.meta.scope, (MC.meta.source || []).join(' · '), MC.meta.computedAt, MC.meta.status]);
    const TD = TL.data.tierDecks(); if (TD) rows.push(['tier-decks', TD.decks.length + ' 덱', `${TD.meta.patch} · ${TD.meta.rank || ''}`, (TD.meta.source || []).join(' · '), (TD.meta.fetchedAt || '').slice(0, 16), TD.meta.status]);
    el.innerHTML = `<div class="view-head"><div><h2>데이터 · 설정 <span class="muted small">Data &amp; Settings</span></h2><p>패치가 바뀌면 data/*.json만 교체하면 돼. 앱 안에서 가져오기/검증/복구/백업까지 처리할 수 있어.</p></div><div class="row">${TL.data.isOverridden() ? '<span class="pill cyan">사용자 데이터 사용 중</span>' : '<span class="pill">내장 데이터</span>'}<span class="pill ${v.errors.length ? 'red' : 'green'}">검증 ${v.errors.length ? '오류 ' + v.errors.length : '통과'} · 경고 ${v.warnings.length}</span></div></div>
    <div class="notice" style="margin-bottom:12px"><b>TFT Set 19.2 데이터</b> · ${TL.esc(TL.data.patchLabel(p.currentDataPatch))} (${TL.statusPill(b.champions.meta.status)}). 19.2 공식 변경을 반영했지만, 일부 특수 효과와 전투 엔진 세부는 계속 검증이 필요해. 상점 확률은 19.1d 값 유지, 메타 통계는 19.1c/19.1d의 이전 패치 통계야.</div>
    <div class="split">
      <div class="col" style="gap:12px">
        <div class="panel"><h3>데이터 파일 상태</h3><div class="scroll"><table class="table"><thead><tr><th>파일</th><th>항목</th><th>패치</th><th>출처</th><th>업데이트</th><th>상태</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${r[0]}.json</b></td><td>${TL.esc(r[1])}</td><td class="tiny">${TL.esc(r[2] || '')}</td><td class="tiny" style="max-width:300px">${TL.esc(r[3] || '')}</td><td class="tiny">${TL.esc(r[4] || '')}</td><td>${r[5] && r[5] !== '-' ? TL.statusPill(r[5]) : ''}</td></tr>`).join('')}</tbody></table></div>
          <div class="legend" style="margin-top:6px">${Object.entries(TL.data.statusLegend()).map(([k, t]) => `<span>${TL.statusPill(k)} ${TL.esc(t)}</span>`).join('')}</div>
          <div class="row" style="margin-top:8px"><button class="sm" id="dValidate">데이터 검증</button><button class="sm" id="dRepair">자동 복구</button><button class="sm danger" id="dReset" ${TL.data.isOverridden() ? '' : 'disabled'}>내장 데이터로 되돌리기</button></div>
        </div>
        <div class="panel"><h3>데이터 가져오기 / 내보내기</h3>
          <div class="tiny" style="margin-bottom:6px">지원 형식: ① 전체 번들(내보내기 파일) ② 개별 파일(champions.json 등, 여러 개 동시 선택 가능) ③ v0.1.0 데이터셋(tft-set19-dataset.json) ④ CommunityDragon <code>cdragon/tft/en_us.json</code> (약 24MB, PBE/라이브 반영 후 사용)</div>
          <div class="row"><button class="primary sm" id="dImportBtn">JSON 가져오기…</button><input type="file" id="dImport" accept="application/json,.json" multiple hidden/><button class="sm" id="dExportAll">전체 번들 내보내기</button></div>
          <div class="row" style="margin-top:6px">${[...TL.DATA_FILES, ...TL.OPTIONAL_DATA_FILES, ...(TL.data.meta() ? ['meta-comps'] : []), ...(TL.data.tierDecks() ? ['tier-decks'] : [])].map(f => `<button class="xs" data-exp="${f}">${f}.json</button>`).join('')}</div>
          <div class="tiny" style="margin-top:6px">데이터 원본 링크: <a href="https://raw.communitydragon.org/pbe/cdragon/tft/en_us.json" target="_blank" rel="noopener">CDragon PBE</a> · <a href="https://raw.communitydragon.org/latest/cdragon/tft/en_us.json" target="_blank" rel="noopener">CDragon Live</a> · <a href="https://teamfighttactics.leagueoflegends.com/ko-kr/news/game-updates/" target="_blank" rel="noopener">Riot 패치 노트</a> · <a href="https://wiki.leagueoflegends.com/en-us/TFT:Gold" target="_blank" rel="noopener">LoL Wiki</a> · <a href="https://namu.wiki/w/%EC%A0%84%EB%9E%B5%EC%A0%81%20%ED%8C%80%20%EC%A0%84%ED%88%AC" target="_blank" rel="noopener">나무위키</a></div>
        </div>
        <div class="panel"><h3>백업 (IndexedDB) <button class="xs" id="bkNow">지금 기록 백업</button></h3><div id="bkList" class="tiny">불러오는 중…</div></div>
        <div class="panel"><h3>패치 · 데이터 변경 내역</h3>
          <h4>일정</h4><div class="timeline">${p.schedule.map(x => `<div class="${x.date < TL.today() ? 'past' : ''}"><span>${TL.esc(x.date)}</span><span class="pill ${x.confirmed ? 'green' : ''}">${TL.esc(x.patch)}</span><span class="tiny">${TL.esc(x.what)}${x.confirmed ? '' : ' (미확정)'}</span></div>`).join('')}</div>
          <h4>데이터 버전 기록</h4>${p.changelog.map(c => `<details ${c.version === p.dataVersion ? 'open' : ''}><summary>${TL.esc(c.version)} · ${TL.esc(c.date)}</summary><ul class="tiny">${c.changes.map(x => `<li>${TL.esc(TL.data.koText(x))}</li>`).join('')}</ul></details>`).join('')}
          <h4>가져오기 기록</h4>${TL.state.importLog.length ? TL.state.importLog.map(l => `<div class="tiny">${TL.fmtDate(l.date)} · <b>${TL.esc(l.label)}</b> · ${TL.esc(l.version || '')} · ${TL.esc(TL.data.diffSummary(l.diff))}</div>`).join('') : '<div class="tiny">아직 없음</div>'}
          <h4>출처</h4>${p.sources.map(x => `<div class="tiny">· <a href="${TL.esc(x.url)}" target="_blank" rel="noopener">${TL.esc(x.name)}</a> — ${TL.esc(x.used)}</div>`).join('')}
        </div>
      </div>
      <div class="col" style="gap:12px">
        <div class="panel"><h3>앱 설정</h3>
          <div class="field"><label>내 이름 (기록에서 내 순위로 집계)</label><input id="stName" value="${TL.esc(s.playerName)}"/></div>
          <div class="field" style="margin-top:6px"><label>기본 패치 표기</label><input id="stPatch" value="${TL.esc(s.defaultPatch)}"/></div>
          <label class="row" style="margin-top:8px;color:var(--text)"><input type="checkbox" id="st3d" ${s.board3d !== false ? 'checked' : ''}/> 인게임 스타일 3D 기울임 보드 (끄면 평면 — 저사양 기기용)</label>
          <label class="row" style="margin-top:8px;color:var(--text)"><input type="checkbox" id="stKo" ${s.showKo ? 'checked' : ''}/> 한글 표시 — 챔피언·특성·아이템·증강·조우자 이름과 설명을 게임 내 공식 한글로 (끄면 영문)</label>
          <div class="row" style="margin-top:8px"><button class="primary sm" id="stSave">설정 저장</button></div>
        </div>
        ${TL.offline.can() ? `<div class="panel" id="offBox"><h3>오프라인 플레이</h3><div class="small" id="offSay" aria-live="polite">확인하는 중…</div><progress id="offBar" max="1" value="0" style="width:100%;margin:8px 0" hidden></progress>
          <div class="row" style="margin-top:6px"><button class="primary sm" id="offSave">지금 전부 저장</button>${TL.pwa.standalone() ? '' : '<button class="sm" id="offInstall">앱으로 설치</button>'}</div>
          <div class="tiny" style="margin-top:6px">한 번 저장하면 인터넷 없이도 봇과 게임할 수 있어 (친구와 멀티플레이는 인터넷 필요). 오프라인에서는 <b>설치한 앱</b>으로 열거나, 주소 끝에 <b>/</b>까지 넣어 <code>${TL.esc(new URL('./', location.href).href)}</code>로 열어 줘. <b>/</b>가 없으면 열리지 않아. 방문 기록이나 사이트 데이터를 지우면 저장한 파일도 지워져.</div></div>` : ''}
        <div class="panel"><h3>AI 상대 — 제미나이 사용</h3><div class="tiny">켜면 2-6, 3-1, 4-1, 4-5, 5-1에 AI 상대들의 덱과 운영(리롤·저축)을 제미나이가 고르고, 꺼 두거나 응답이 없으면 원래 AI가 그대로 해. 멀티플레이에서는 방장만 켜면 돼.<br>본인 API 키가 필요해. 키는 이 기기에만 저장되고 백업 파일이나 다른 플레이어에게 가지 않아. Google에는 AI 상대들의 게임 상태만 보내.</div>
          <div class="field" style="margin-top:6px"><label for="gmKey">제미나이 API 키</label><input id="gmKey" type="password" autocomplete="off" spellcheck="false" placeholder="${TL.advisor.has() ? '저장되어 있어' : ''}"/></div>
          <div class="row" style="margin-top:6px"><button class="primary sm" id="gmSave">저장하고 켜기</button><button class="sm" id="gmOff" ${TL.advisor.has() ? '' : 'disabled'}>끄고 키 지우기</button></div><div class="tiny" id="gmSay" aria-live="polite" style="margin-top:6px">${TL.advisor.has() ? '사용 중' + (TL.advisor.said() ? ' — 마지막 요청: ' + TL.esc(TL.advisor.said()) : '') : '꺼져 있어'}</div></div>
        ${TL.views.sim.practice.html()}
        <div class="panel"><h3>앱 기록 백업 / 복원</h3><div class="tiny">조합·시뮬레이터·증강·정찰·매치 기록·설정 전체(JSON). 다른 기기/브라우저로 옮길 때 사용.</div>
          <div class="row" style="margin-top:6px"><button class="sm gold" id="aExport">전체 기록 내보내기</button><button class="sm" id="aImportBtn">앱 기록 복원…</button><input type="file" id="aImport" accept="application/json,.json" hidden/></div>
          <div class="divider"></div><button class="sm danger" id="aReset">전체 기록 초기화</button>
          <div class="tiny" style="margin-top:6px">저장 위치: 이 브라우저의 localStorage(기록) + IndexedDB(데이터셋·백업). 공용 PC에서는 내보낸 뒤 초기화해.</div></div>
        <div class="panel"><h3>정보</h3><div class="tiny">TFT Lab v${TL.APP_VERSION} · 데이터 ${TL.esc(p.dataVersion)} · 정적 HTML/CSS/JS<br>비공식 팬 제작 도구이며 Riot Games와 무관합니다.</div></div>
      </div>
    </div>`;
    bind(); renderBackups();
  }
  async function renderBackups() {
    const host = TL.$('#bkList'); if (!host) return;
    let list = []; try { list = await TL.idb.backups(); } catch (e) { host.textContent = '백업 목록을 불러오지 못했어: ' + e.message; return; }
    host.innerHTML = list.length ? `<table class="table"><thead><tr><th>시각</th><th>종류</th><th>메모</th><th></th></tr></thead><tbody>${list.map(b => `<tr><td>${TL.fmtDate(b.created)}</td><td>${b.kind === 'dataset' ? '데이터셋' : '앱 기록'}</td><td>${TL.esc(b.note || '')} ${b.version ? '· ' + TL.esc(b.version) : ''}</td><td><button class="xs" data-bkr="${b.id}">복원</button><button class="xs" data-bkd="${b.id}">내려받기</button><button class="xs danger" data-bkx="${b.id}">✕</button></td></tr>`).join('')}</tbody></table>` : '<div class="tiny">백업 없음 (데이터 가져오기 전/일일 자동 백업이 여기에 쌓여)</div>';
    const get = id => list.find(b => b.id === id);
    TL.$$('[data-bkr]', host).forEach(x => x.onclick = () => { const b = get(x.dataset.bkr); TL.confirm('백업 복원', `${TL.fmtDate(b.created)} ${b.kind === 'dataset' ? '데이터셋' : '앱 기록'} 백업으로 복원할까? (현재 상태는 먼저 백업돼)`, async () => { if (b.kind === 'dataset') { await doApply(b.data, '백업 복원 ' + TL.fmtDate(b.created)); } else { await TL.idb.addBackup({ id: TL.uid('bk'), kind: 'state', created: new Date().toISOString(), note: '복원 전 자동 백업', data: TL.clone(TL.state) }); TL.replaceState(b.data); TL.refreshHeader(); render(); TL.toast('앱 기록 복원 완료', 'ok'); } }); });
    TL.$$('[data-bkd]', host).forEach(x => x.onclick = () => { const b = get(x.dataset.bkd); TL.download(`tft-lab-backup-${b.kind}-${b.created.slice(0, 10)}.json`, b.data); });
    TL.$$('[data-bkx]', host).forEach(x => x.onclick = async () => { await TL.idb.delBackup(x.dataset.bkx); renderBackups(); });
  }
  function bindOffline() {
    const say = TL.$('#offSay'), bar = TL.$('#offBar'), go = TL.$('#offSave'); if (!say) return; const shown = () => say.isConnected;
    const check = async () => { const { total, todo } = await TL.offline.missing(true); if (!shown()) return; say.textContent = todo.length ? `${total}개 중 ${total - todo.length}개 저장됨` : `저장 완료 — 인터넷 없이도 할 수 있어 (${total}개)`; go.hidden = !todo.length; };
    go.onclick = async () => { if (!navigator.onLine) return TL.toast('저장하려면 인터넷에 연결돼 있어야 해.', 'err'); go.disabled = true; bar.hidden = false;
      const failed = await TL.offline.save((n, total) => { bar.value = n / total; say.textContent = `저장하는 중… ${n} / ${total}`; }).catch(e => [e.message]); if (!shown()) return; bar.hidden = true; go.disabled = false; await check(); if (failed.length) TL.toast(`${failed.length}개를 받지 못했어. 저장 공간과 인터넷을 확인하고 다시 눌러 줘.`, 'err'); };
    const inst = TL.$('#offInstall'); if (inst) inst.onclick = () => TL.$('#installBtn').onclick(); check().catch(() => { say.textContent = '이 브라우저에서는 저장 상태를 확인할 수 없어.'; });
  }
  function bind() {
    TL.views.sim.practice.bind(render);
    bindOffline();
    const s = TL.state.settings;
    TL.$('#dValidate').onclick = () => { const v = TL.data.validate(TL.data.bundle()); TL.modal('데이터 검증 결과', `<div class="notice ${v.errors.length ? 'red' : 'green'} tiny">오류 ${v.errors.length} · 경고 ${v.warnings.length}</div>${v.errors.length ? '<h4>오류</h4><div class="tiny">' + v.errors.map(TL.esc).join('<br>') + '</div>' : ''}${v.warnings.length ? '<h4>경고</h4><div class="tiny">' + v.warnings.map(TL.esc).join('<br>') + '</div>' : ''}<h4>상태 분포</h4><div class="tiny">${['champions', 'traits', 'items', 'augments', 'arenas', 'tacticians'].map(f => { const c = {}; (TL.data.bundle()[f]?.[f] || []).forEach(x => c[x.status || '?'] = (c[x.status || '?'] || 0) + 1); return `${f}: ${Object.entries(c).map(([k, n]) => k + ' ' + n).join(', ') || '목록 준비 중'}`; }).join('<br>')}</div>`); };
    TL.$('#dRepair').onclick = () => { const r = TL.data.repair(TL.data.bundle()); if (!r.log.length) return TL.toast('복구할 문제가 없어.', 'ok'); TL.confirm('자동 복구', '<div class="tiny">' + r.log.map(TL.esc).join('<br>') + '</div>', () => doApply(r.fixed, '자동 복구', r.log), '복구 적용'); };
    TL.$('#dReset').onclick = () => TL.confirm('내장 데이터로 되돌리기', '사용자 데이터셋을 지우고 내장 데이터(build 시점)로 되돌릴까? 현재 데이터셋은 백업돼.', async () => { await TL.data.resetToBuiltIn(); TL.refreshHeader(); render(); TL.toast('내장 데이터로 복원', 'ok'); });
    TL.$('#dImportBtn').onclick = () => TL.$('#dImport').click();
    TL.$('#dImport').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) handleFiles(fs); };
    TL.$('#dExportAll').onclick = () => TL.download(`tft19-data-bundle-${TL.data.patch().dataVersion}.json`, TL.data.bundle());
    TL.$$('[data-exp]').forEach(b => b.onclick = () => TL.download(b.dataset.exp + '.json', b.dataset.exp === 'meta-comps' ? TL.data.meta() : b.dataset.exp === 'tier-decks' ? TL.data.tierDecks() : TL.data.bundle()[b.dataset.exp]));
    TL.$('#bkNow').onclick = async () => { await TL.idb.addBackup({ id: TL.uid('bk'), kind: 'state', created: new Date().toISOString(), note: '수동 백업', data: TL.clone(TL.state) }); await TL.idb.pruneBackups('state', 10); renderBackups(); TL.toast('백업 완료', 'ok'); };
    TL.$('#stSave').onclick = () => { s.playerName = TL.$('#stName').value.trim() || '나'; s.defaultPatch = TL.$('#stPatch').value.trim() || '19.2'; s.showKo = TL.$('#stKo').checked; s.board3d = TL.$('#st3d').checked; TL.save(); TL.refreshHeader(); TL.toast('설정 저장', 'ok'); render(); };
    TL.$('#gmSave').onclick = async () => { const v = TL.$('#gmKey').value.trim(), say = t => { const e = TL.$('#gmSay'); if (e) e.textContent = t; }; if (!v && !TL.advisor.has()) return say('키를 넣어 줘.'); if (v && !TL.advisor.set(v)) return say('이 브라우저에는 저장할 수 없어.'); say('확인하는 중…'); const bad = await TL.advisor.test(); if (bad && v && bad === '키가 맞지 않아') TL.advisor.set(''); await render(); say(bad ? bad + (TL.advisor.has() ? ' (키는 저장했어)' : '') : '사용 중'); };
    TL.$('#gmOff').onclick = () => { TL.advisor.set(''); render(); };
    TL.$('#aExport').onclick = () => TL.download(`tft-lab-backup-${TL.today()}.json`, { ...TL.state, exportedAt: new Date().toISOString(), appVersion: TL.APP_VERSION, dataVersion: TL.data.patch().dataVersion });
    TL.$('#aImportBtn').onclick = () => TL.$('#aImport').click();
    TL.$('#aImport').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      let o; try { o = JSON.parse(await TL.readFile(f)); } catch (err) { return TL.toast('JSON 파싱 실패', 'err'); }
      const errs = TL.validateState(o); if (errs.length) return TL.modal('복원 불가', '<div class="tiny">' + errs.map(TL.esc).join('<br>') + '</div>');
      const st = o.version === 2 ? o : TL.migrateLegacy(o);
      TL.confirm('앱 기록 복원', `${TL.esc(f.name)}로 현재 기록을 교체할까? (조합 ${st.comps?.length || 0} · 경기 ${st.records?.games?.length || 0}) 현재 기록은 먼저 IndexedDB에 백업돼.`, async () => { await TL.idb.addBackup({ id: TL.uid('bk'), kind: 'state', created: new Date().toISOString(), note: '복원 전 자동 백업', data: TL.clone(TL.state) }); delete st.exportedAt; delete st.appVersion; delete st.dataVersion; TL.replaceState(st); TL.refreshHeader(); render(); TL.toast('복원 완료', 'ok'); });
    };
    TL.$('#aReset').onclick = () => TL.confirm('전체 기록 초기화', '모든 조합·시뮬레이션·기록·설정을 지울까? (먼저 IndexedDB에 백업돼. 데이터셋은 유지)', async () => { await TL.idb.addBackup({ id: TL.uid('bk'), kind: 'state', created: new Date().toISOString(), note: '초기화 전 자동 백업', data: TL.clone(TL.state) }); TL.replaceState(TL.defaultState()); TL.history?.forget(); try { localStorage.removeItem('tftLab19'); } catch (e) { /* ignore */ } TL.refreshHeader(); render(); TL.toast('초기화 완료', 'ok'); }, '초기화', 'danger');
  }
  V.render = render; V.handleFiles = handleFiles; V.previewApply = previewApply;
  TL.views.settings = V;
})(window.TL);

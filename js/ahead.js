/* TFT Lab — works fights out on a second thread while the player still plans, so that nothing stands still when the fight begins.
   Same rules (js/battle.js), same data: the thread loads the app's own files. Where it cannot run (the single-file build, old browsers) the page does it itself, as before. */
'use strict';
(function (TL) {
  const NEED = /\/(data\/(bundle|cosmetics)|js\/(core|abilities|mixer|aug-rules|battle))\.js/, rules = TL.battle.run; let thread, n = 0; const waits = new Map();
  // Enough of a page for the files to load without one
  const SHIM = 'self.window=self;const none=()=>{},el=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>"":k==="length"?0:k===Symbol.iterator?function*(){}:el(),set:()=>true,apply:()=>el(),construct:()=>el()});self.document=new Proxy({addEventListener:none,querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null},{get:(t,k)=>k in t?t[k]:el(),set:()=>true});self.localStorage={getItem:()=>null,setItem:none,removeItem:none};self.matchMedia=()=>({matches:false,addEventListener:none});self.addEventListener=(a=>(t,f)=>t==="message"&&a.call(self,t,f))(self.addEventListener);';
  const RUN = ';const up=TL.data.init();onmessage=async e=>{await up;const{id,seed,mine,theirs,opts}=e.data;let res=null;try{res=TL.battle.seeded(seed,()=>TL.battle.run(mine,theirs,opts))}catch(x){}postMessage({id,res})};postMessage({id:0});';
  function wake() {
    if (thread !== undefined) return thread; thread = null; const files = [...document.scripts].map(s => s.src).filter(s => NEED.test(s));
    if (location.protocol === 'file:' || TL.data.isOverridden() /* own data: only the page has it */ || files.length < 7 || !window.Worker) return thread;
    try {
      const url = URL.createObjectURL(new Blob([SHIM + 'importScripts(' + files.map(f => JSON.stringify(f)).join() + ')' + RUN], { type: 'text/javascript' })), w = new Worker(url);
      w.onmessage = ({ data }) => { if (!data.id) { URL.revokeObjectURL(url); w.ready = true; return; } waits.get(data.id)?.(data.res); waits.delete(data.id); };
      w.onerror = () => { w.terminate(); thread = null; waits.forEach(f => f(null)); waits.clear(); }; thread = w;
    } catch (e) { thread = null; }
    return thread;
  }
  // → the result, or null when the page has to do it itself
  const ask = (seed, mine, theirs, opts) => new Promise(ok => { const w = TL.battle.run === rules && !TL.data.isOverridden() && wake(); if (!w) return ok(null); waits.set(++n, ok); try { w.postMessage({ id: n, seed, mine, theirs, opts }); } catch (e) { waits.delete(n); ok(null); } });
  TL.ahead = { ask, get on() { return TL.battle.run === rules && !TL.data.isOverridden() && !!wake(); } };
})(window.TL);

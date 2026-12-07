/* WebTopo – rozhranie: prístroje (Web Serial / Web Bluetooth), tabuľka, náčrt, dialógy. */
(() => {
  'use strict';
  const WT = window.WT, U = WT.UUID;
  const APP_VERSION = '1.53';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => parseFloat(String(v).trim().replace(',', '.'));
  const validName = n => /^[A-Za-z0-9._\-]+$/.test(n);

  // dvojšípka denivelácie ako čiara v hrúbke písma (znak ↕ sa v Androide môže ukázať ako emoji)
  const UPDN = '<svg class="updn" viewBox="0 0 8 16" aria-label="denivelácia"><path d="M4 2v12M1.5 4.5 4 2l2.5 2.5M1.5 11.5 4 14l2.5-2.5"/></svg>';
  const ICON = {
    hand: '<svg viewBox="0 0 24 24"><path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3.3 15.6a1.6 1.6 0 0 1 2.4-2.1L8 15"/></svg>',
    // priečny rez: zjednodušený rez chodbou (obrys, dno, sediment) podľa kresby
    xsec: '<svg viewBox="0 0 24 24"><path d="M4.60 20.60C4.53 20.03 4.23 18.37 4.20 17.20 4.17 16.03 4.00 14.67 4.40 13.60 4.80 12.53 5.85 11.68 6.60 10.80 7.35 9.92 8.43 9.23 8.90 8.30 9.37 7.37 8.88 6.05 9.40 5.20 9.92 4.35 11.07 3.47 12.00 3.20 12.93 2.93 14.17 3.17 15.00 3.60 15.83 4.03 16.28 5.22 17.00 5.80 17.72 6.38 18.82 6.58 19.30 7.10 19.78 7.62 20.02 8.15 19.90 8.90 19.78 9.65 18.88 10.65 18.60 11.60 18.32 12.55 18.20 13.60 18.20 14.60 18.20 15.60 18.50 16.60 18.60 17.60 18.70 18.60 18.77 20.10 18.80 20.60"/><path d="M4.60 20.60H18.80" stroke-width="1.3" opacity=".6"/><path d="M5.60 22.50h.01M8.65 22.70h.01M11.70 22.50h.01M14.75 22.70h.01M17.80 22.50h.01" stroke-width="1.5"/></svg>',
    // menšie verzie do pruhu nad náčrtom: rovnaká výška a stred ako späť a tam
    xsecS: '<svg viewBox="0 0 24 24"><path d="M5.78 18.61C5.72 18.14 5.47 16.75 5.45 15.78 5.42 14.80 5.28 13.66 5.61 12.77 5.95 11.88 6.82 11.17 7.45 10.43 8.08 9.69 8.98 9.12 9.37 8.34 9.76 7.56 9.36 6.47 9.79 5.76 10.22 5.05 11.18 4.31 11.96 4.09 12.74 3.86 13.77 4.06 14.46 4.42 15.16 4.78 15.53 5.77 16.13 6.26 16.73 6.74 17.65 6.91 18.05 7.34 18.46 7.77 18.65 8.22 18.55 8.84 18.46 9.47 17.71 10.31 17.47 11.10 17.23 11.89 17.14 12.77 17.14 13.60 17.14 14.44 17.39 15.27 17.47 16.11 17.55 16.94 17.61 18.20 17.64 18.61"/><path d="M5.78 18.61H17.64" stroke-width="1.3" opacity=".6"/><path d="M6.61 20.20h.01M9.16 20.37h.01M11.71 20.20h.01M14.25 20.37h.01M16.80 20.20h.01" stroke-width="1.5"/></svg>',
    photoS: '<svg viewBox="0 0 24 24"><g transform="translate(12 12) scale(.85) translate(-12.375 -11)" stroke-width="2.35"><path d="M14.5 6.5h-1.3l-1.4-2H7.2l-1.4 2H4A1.5 1.5 0 0 0 2.5 8v9.5A1.5 1.5 0 0 0 4 19h13a1.5 1.5 0 0 0 1.5-1.5V13"/><circle cx="10.5" cy="12.5" r="3.3"/><path d="M19 3v6.5M15.75 6.25h6.5"/></g></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
    photo: '<svg viewBox="0 0 24 24"><path d="M14.5 6.5h-1.3l-1.4-2H7.2l-1.4 2H4A1.5 1.5 0 0 0 2.5 8v9.5A1.5 1.5 0 0 0 4 19h13a1.5 1.5 0 0 0 1.5-1.5V13"/><circle cx="10.5" cy="12.5" r="3.3"/><path d="M19 3v6.5M15.75 6.25h6.5"/></svg>',
    erase: '<svg viewBox="0 0 24 24"><path d="M7 21h13M5.5 15.5l8-8 5 5-6.5 6.5H9z"/><path d="M13.5 7.5l2-2a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8l-2 2"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
    target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    fit: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    zin: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    zout: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    vData: '<svg viewBox="0 0 24 24"><text x="12" y="16.6" text-anchor="middle" font-size="12.5" font-weight="700" font-family="system-ui,sans-serif" fill="currentColor" stroke="none" letter-spacing="-.3">123</text></svg>',
    v3D: '<svg viewBox="0 0 24 24"><path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><path d="M4 7.4l8 4.6 8-4.6M12 12v9.2"/></svg>',
    vPlan: '<svg viewBox="0 0 24 24"><path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/></svg>',
    vElev: '<svg viewBox="0 0 24 24"><path d="M2 6h20" stroke-dasharray="2 2.5"/><path d="M4 10l5 4 4-2 7 6"/><circle cx="4" cy="10" r="1.3"/><circle cx="9" cy="14" r="1.3"/><circle cx="13" cy="12" r="1.3"/><circle cx="20" cy="18" r="1.3"/></svg>'
  };
  const PEN_K = 0.75;   // čiary v kreslení o 25 % tenšie ako hodnota v nastaveniach
  // hrúbka rastie s priblížením až po najväčšie (800 px/m); pod 24 px/m ostane rovnaká, aby čiara nezmizla
  const penZoom = s => Math.max(0.6, s / 40);
  const PEN = { black: '#141414', gray: '#8a8a8a', brown: '#8d5524', blue: '#1565c0', red: '#d32f2f', green: '#2e7d32', orange: '#f57c00' };
  const PEN_SK = { black: 'čierna', gray: 'sivá', brown: 'hnedá', blue: 'modrá', red: 'červená', green: 'zelená', orange: 'oranžová' };

  // ---------------- nastavenia ----------------
  const DEF = { tolD: 0.05, tolA: 1.7, legShots: 3, branch: 'series', sound: true, vib: true, autoRe: true, wakeDev: true, autoExt: 'azimuth',
    sketchSplays: true, hideSplays: false, font: 'm', pen: 2, devType: 'distox2', wake: false, labels: true };
  let S = Object.assign({}, DEF);
  try { Object.assign(S, JSON.parse(localStorage.getItem('wt.settings') || '{}')); } catch (e) { /* prázdne */ }
  const saveSettings = () => { try { localStorage.setItem('wt.settings', JSON.stringify(S)); } catch (e) { /* plné */ } };

  // ---------------- úložisko (IndexedDB) ----------------
  // merania v 'surveys', fotky (originál ako Blob) v 'photos' { id, sid, blob, type, t }
  const DB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('webtopo', 2);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('surveys')) db.createObjectStore('surveys', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (store, mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction(store, mode), req = fn(t.objectStore(store));
        t.oncomplete = () => res(req ? req.result : undefined);
        t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      });
    };
    return { put: s => tx('surveys', 'readwrite', st => st.put(s)), get: id => tx('surveys', 'readonly', st => st.get(id)),
      del: id => tx('surveys', 'readwrite', st => st.delete(id)), all: () => tx('surveys', 'readonly', st => st.getAll()),
      putPhoto: p => tx('photos', 'readwrite', st => st.put(p)), getPhoto: id => tx('photos', 'readonly', st => st.get(id)),
      delPhoto: id => tx('photos', 'readwrite', st => st.delete(id)) };
  })();

  // ---------------- stav ----------------
  let sv = null, geo = null, flashId = null, curView = 'vData', dev = null, persistAsked = false;
  let sel = null;   // zvýraznený bod {t:'st', name} alebo riadok {t:'sh', id}
  function select(x) { sel = x; applySel(); planView.requestRender(); elevView.requestRender(); }
  function rowSel(sh) { return !!sel && (sel.t === 'sh' ? sel.id === sh.id : (!!sh.to && sh.to === sel.name)); }
  function applySel() {
    document.querySelectorAll('#tbody tr[data-id]').forEach(tr => {
      const sh = sv.shots.find(x => x.id === tr.dataset.id);
      tr.classList.toggle('sel', !!sh && rowSel(sh));
    });
  }

  // ---------------- krok späť a tam ----------------
  // Spoločné poradie krokov hU / hR: { k: 'd' } zámery a hodnoty (vracia sa len v tabuľke), { k: 'ds' } rozvinutie,
  // otočenie ťahu, premenovanie, pokračovanie, scrap (v tabuľke aj v náčrte), { k: 'plan' | 'elev' } kresba náčrtu.
  // Krok dát si pamätá len to, čo zmenil (polia zámerov, ďalšie polia merania, ukotvenie kresby), takže sa dá
  // vrátiť aj starší krok bez novších (napr. rozvinutie v reze, keď medzitým pribudla úprava v tabuľke).
  let hU = [], hR = [], pend = null;
  const T_KINDS = ['d', 'ds'], skKinds = proj => ['ds', proj];
  function histPush(x) {
    hU.push(x); if (hU.length > 300) hU.shift();
    hR = [];   // nová zmena: krok tam už nie je
    if (planView) planView.redo = [];
    if (elevView) elevView.redo = [];
    syncUndo();
  }
  const viewOf = k => k === 'plan' ? planView : elevView;
  const DATA_KEYS = ['cur', 'next', 'ext', 'start', 'fix', 'scraps', 'act'];
  function dataObj() {
    const o = { shots: new Map(), order: sv.shots.map(x => x.id), keys: {}, anc: new Map() };
    for (const sh of sv.shots) o.shots.set(sh.id, JSON.parse(JSON.stringify(sh)));
    for (const k of DATA_KEYS) o.keys[k] = JSON.stringify(sv[k] === undefined ? null : sv[k]);
    for (const p of ['plan', 'elev']) for (const st of sv.sketch[p]) o.anc.set(st.id, st.anc);
    return o;
  }
  const J = v => v === undefined ? '\u0000' : JSON.stringify(v), unJ = s => s === '\u0000' ? undefined : JSON.parse(s);
  function dataDiff(a, b) {
    const d = { add: [], del: [], mod: [], keys: {}, anc: [], order: null };
    const prev = (order, id) => { const k = order.indexOf(id); return k > 0 ? order[k - 1] : null; };
    for (const id of b.order) {
      const x = a.shots.get(id), y = b.shots.get(id);
      if (!x) { d.add.push({ shot: y, after: prev(b.order, id) }); continue; }
      const f = {};
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (J(x[k]) !== J(y[k])) f[k] = [J(x[k]), J(y[k])];
      if (Object.keys(f).length) d.mod.push({ id, f });
    }
    for (const id of a.order) if (!b.shots.has(id)) d.del.push({ shot: a.shots.get(id), after: prev(a.order, id) });
    for (const k of DATA_KEYS) if (a.keys[k] !== b.keys[k]) d.keys[k] = [a.keys[k], b.keys[k]];
    for (const [id, x] of b.anc) if (a.anc.has(id) && a.anc.get(id) !== x) d.anc.push([id, a.anc.get(id), x]);
    const ca = a.order.filter(id => b.shots.has(id)), cb = b.order.filter(id => a.shots.has(id));
    if (ca.join() !== cb.join()) d.order = [ca, cb];
    return d.add.length || d.del.length || d.mod.length || d.anc.length || d.order || Object.keys(d.keys).length ? d : null;
  }
  function applyDiff(d, un) {
    const clone = x => JSON.parse(JSON.stringify(x));
    const rem = id => { const k = sv.shots.findIndex(x => x.id === id); if (k >= 0) sv.shots.splice(k, 1); };
    const ins = (shot, after) => {
      if (sv.shots.some(x => x.id === shot.id)) return;
      const k = after == null ? -1 : sv.shots.findIndex(x => x.id === after);
      if (after != null && k < 0) sv.shots.push(clone(shot)); else sv.shots.splice(k + 1, 0, clone(shot));
    };
    if (un) { d.add.forEach(x => rem(x.shot.id)); d.del.forEach(x => ins(x.shot, x.after)); }
    else { d.del.forEach(x => rem(x.shot.id)); d.add.forEach(x => ins(x.shot, x.after)); }
    for (const m of d.mod) {
      const sh = sv.shots.find(x => x.id === m.id); if (!sh) continue;
      for (const [k, v] of Object.entries(m.f)) { const val = unJ(v[un ? 0 : 1]); if (val === undefined) delete sh[k]; else sh[k] = val; }
    }
    for (const [k, v] of Object.entries(d.keys)) sv[k] = JSON.parse(v[un ? 0 : 1]);
    const anc = new Map(d.anc.map(x => [x[0], x[un ? 1 : 2]]));
    if (anc.size) for (const p of ['plan', 'elev']) for (const st of sv.sketch[p]) if (anc.has(st.id)) st.anc = anc.get(st.id);
    if (d.order) {   // poradie spoločných riadkov (napr. po zlúčení zámerov)
      const pos = new Map(d.order[un ? 0 : 1].map((id, k) => [id, k]));
      const slots = [], items = [];
      sv.shots.forEach((sh, k) => { if (pos.has(sh.id)) { slots.push(k); items.push(sh); } });
      items.sort((x, y) => pos.get(x.id) - pos.get(y.id));
      slots.forEach((k, j) => { sv.shots[k] = items[j]; });
    }
    return true;
  }
  // pred zmenou dát: zapamätať stav; krok sa zapíše pri changed() ako rozdiel. op = krok, ktorý sa vracia
  // opačnou operáciou (premenovanie: aj zámery pridané po ňom dostanú pôvodný názov)
  function snap(kind, op) {
    if (!sv) return;
    commitPend();
    if (op) { histPush({ k: kind || 'd', op }); return; }
    pend = { k: kind || 'd', s0: dataObj() };
  }
  function commitPend() {
    if (!pend) return;
    const d = dataDiff(pend.s0, dataObj()), k = pend.k;
    pend = null;
    if (d) histPush({ k, d });
  }
  function stepData(x, un) {
    if (editing) finishEdit(false);
    commitPend();
    if (x.op && x.op.rename) {
      const [a, b] = un ? [x.op.rename[1], x.op.rename[0]] : x.op.rename;
      if (!WT.stationNames(sv).has(a) || (WT.stationNames(sv).has(b) && a !== b)) { toast('Premenovanie ' + a + ' → ' + b + ' sa nedá vrátiť', 'bad'); return false; }
      WT.renameStation(sv, a, b); renameRefs(a, b);
    } else applyDiff(x.d, un);
    if (multi) { multi = null; syncMulti(); }
    if (sel && sel.t === 'sh' && !sv.shots.some(y => y.id === sel.id)) sel = null;
    changed(true);
    return true;
  }
  function histStep(dir, kinds) {
    commitPend();
    const from = dir < 0 ? hU : hR, to = dir < 0 ? hR : hU;
    for (let k = from.length - 1; k >= 0; k--) {
      const x = from[k];
      if (!kinds.includes(x.k)) continue;
      from.splice(k, 1);
      const ok = x.k[0] === 'd' ? stepData(x, dir < 0) : (dir < 0 ? viewOf(x.k).doUndo() : viewOf(x.k).doRedo());
      if (ok) { to.push(x); syncUndo(); toast(dir < 0 ? 'Krok späť' : 'Krok tam'); return; }
    }
    syncUndo();
    toast(dir < 0 ? 'Nie je čo vrátiť' : 'Nie je čo zopakovať');
  }
  function syncUndo() {
    const has = (L, kinds) => L.some(x => kinds.includes(x.k));
    const u = document.getElementById('tDUndo'), r = document.getElementById('tDRedo');
    if (u) u.disabled = !has(hU, T_KINDS);
    if (r) r.disabled = !has(hR, T_KINDS);
    for (const v of [planView, elevView]) {
      const h = v && v.cv.parentElement.querySelector('.skh');
      if (!h) continue;
      h.querySelector('.skU').disabled = !has(hU, skKinds(v.proj)); h.querySelector('.skR').disabled = !has(hR, skKinds(v.proj));
    }
  }
  let saveT = 0, saving = Promise.resolve();
  const devLogLines = [];

  function save(now) {
    clearTimeout(saveT);
    const doSave = () => { const copy = JSON.parse(JSON.stringify(sv)); saving = saving.then(() => DB.put(copy)).catch(e => toast('Chyba ukladania: ' + e.message, 'bad')); return saving; };
    if (now) return doSave();
    saveT = setTimeout(doSave, 0);   // každá zmena hneď (viac zmien v jednom kroku = jeden zápis)
  }
  function changed(saveNow) {
    sv.modified = Date.now();
    WT.fixStart(sv);
    commitPend();
    geo = WT.compute(sv);
    save(saveNow);
    publishLive();
    renderAll();
  }
  // Loch (loch.js na tom istom pôvode) číta všetky merania z localStorage a zobrazí ich v 3D modeli
  let liveAll = new Map();
  function writeLive() { try { localStorage.setItem(WT.LIVE_KEY, JSON.stringify(WT.liveBundle([...liveAll.values()], sv && sv.id))); } catch (e) { /* plné úložisko */ } }
  function publishLive() { if (!sv) return; liveAll.set(sv.id, WT.toLive(sv)); writeLive(); }
  async function publishAll() {
    try {
      const list = await DB.all();
      liveAll = new Map(list.map(s => [s.id, WT.toLive(WT.normalizeSurvey(s))]));
      if (sv) liveAll.set(sv.id, WT.toLive(sv));
      writeLive();
    } catch (e) { /* bez úložiska */ }
  }
  const lochUrl = () => new URL('../loch.js/?webtopo=1', location.href).href;

  // ---------------- spojenia meraní ----------------
  // ostatné merania (na výber spojení, 3D a export spojených); načítajú sa pri otvorení 3D, Vlastností a Exportu
  let others = [];
  const geoCache = new Map();
  function geoOfSurvey(s) {
    if (sv && s.id === sv.id) return geo;
    const k = s.id + ':' + s.modified;
    let g = geoCache.get(k);
    if (!g) { g = WT.compute(s); geoCache.set(k, g); }
    return g;
  }
  async function loadOthers() {
    try { others = (await DB.all()).filter(x => x.id !== sv.id).map(WT.normalizeSurvey).sort((a, b) => b.modified - a.modified); } catch (e) { others = []; }
    return others;
  }
  const connection = () => WT.connectSurveys([sv].concat(others), sv.id, geoOfSurvey);
  const nMerani = n => n === 1 ? '1 spojené meranie' : n < 5 ? n + ' spojené merania' : n + ' spojených meraní';
  // premenovaná stanica: opraviť spojenia iných meraní, ktoré na ňu ukazujú
  async function renameRefs(old, nu) {
    try {
      const ref0 = WT.linkRef(sv.id, old);
      for (const s of await DB.all()) {
        if (s.id === sv.id) continue;
        let ch = false;
        const fix = r => {
          if (!r) return r;
          const x = r === ref0 ? { s: sv, st: old } : r.startsWith(WT.WEBTOPO_REF) ? null : WT.resolveRef(r, [sv], s.id);
          if (x && x.s === sv && x.st === old) { ch = true; return WT.linkRef(sv.id, nu); }
          return r;
        };
        s.attach = fix(s.attach || '');
        for (const l of s.links || []) l.ref = fix(l.ref);
        if (ch) { s.modified = Date.now(); await DB.put(s); liveAll.set(s.id, WT.toLive(WT.normalizeSurvey(s))); }
      }
      writeLive();
    } catch (e) { /* bez úložiska */ }
  }
  // výber: meranie → stanica (hodnota 'webtopo:<id>:<stanica>'), pri napojení aj bod modelu v Lochu
  const svOpts = (list, sel) => list.map(s => '<option value="' + s.id + '"' + (s.id === sel ? ' selected' : '') + '>' + esc(s.name) + ' · ' + esc(s.date) + '</option>').join('');
  const stOpts = (s, sel) => {
    const names = s ? [...geoOfSurvey(s).pos.keys()] : [];
    if (sel && !names.includes(sel)) names.unshift(sel);
    return names.map(n => '<option' + (n === sel ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
  };
  const attachHtml = () =>
    '<label>Napojené na <small>(stanica iného merania alebo bod modelu v Lochu; bez napojenia Loch použije GPS)</small><select id="atSv"></select></label>' +
    '<label id="atStW">Stanica merania<select id="atSt"></select></label>' +
    '<label id="atMdW">Bod modelu v Lochu <small>(25@hlavna; dá sa vybrať aj ťuknutím v Lochu)</small><input id="atMd" autocapitalize="off" spellcheck="false"></label>';
  function attachWire(root, list, ref, selfId) {
    const q = k => root.querySelector(k), r = WT.resolveRef(ref, list, selfId);
    const sid = r && r.s ? r.s.id : ref && !(r && r.gone) ? '@model' : '';
    q('#atSv').innerHTML = '<option value="">nenapojené</option>' + svOpts(list, sid) + '<option value="@model"' + (sid === '@model' ? ' selected' : '') + '>bod modelu v Lochu…</option>';
    if (sid === '@model') q('#atMd').value = ref;
    const sync = keep => {
      const v = q('#atSv').value, s = list.find(x => x.id === v);
      q('#atStW').hidden = !s; q('#atMdW').hidden = v !== '@model';
      if (s) q('#atSt').innerHTML = stOpts(s, keep && r && r.s === s ? r.st : s.cur);
    };
    q('#atSv').onchange = () => sync(false);
    sync(true);
    return () => { const v = q('#atSv').value; return v === '@model' ? q('#atMd').value.trim() : v ? WT.linkRef(v, q('#atSt').value) : ''; };
  }
  const linksHtml = n => '<details id="lkBox"' + (n ? ' open' : '') + '><summary>Ďalšie spojenia (slučky)</summary>' +
    '<p class="note">Stanica tohto merania je tá istá ako stanica iného merania, napr. keď sa polygón vráti do zameranej chodby. Polohy sa nevyrovnávajú: v 3D sa ukáže uzáver, Therion dostane equate a vyrovná polygón aj s kresbou.</p>' +
    '<div id="lkRows"></div><button type="button" class="btn sm" id="lkAdd">+ Pridať spojenie</button></details>';
  function linksWire(root, list, links) {
    const rows = root.querySelector('#lkRows'), own = [...geo.pos.keys()];
    const add = l => {
      const r = l ? WT.resolveRef(l.ref, list, sv.id) : null, s = r && r.s ? r.s : list[0], mine = l ? l.st : sv.cur;
      const d = document.createElement('div'); d.className = 'lkrow';
      d.innerHTML = '<select class="lkA" aria-label="Stanica tohto merania">' + (own.includes(mine) ? own : [mine].concat(own)).map(n => '<option' + (n === mine ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select><span class="lkEq">= stanica</span>' +
        '<select class="lkS" aria-label="Meranie">' + svOpts(list, s && s.id) + '</select><select class="lkT" aria-label="Stanica merania">' + stOpts(s, r && r.s ? r.st : s && s.cur) + '</select>' +
        '<button type="button" class="lkX" aria-label="Odstrániť spojenie">✕</button>';
      d.querySelector('.lkS').onchange = e => { const t = list.find(x => x.id === e.target.value); d.querySelector('.lkT').innerHTML = stOpts(t, t && t.cur); };
      d.querySelector('.lkX').onclick = () => d.remove();
      rows.appendChild(d);
    };
    links.forEach(add);
    root.querySelector('#lkAdd').onclick = () => { if (!list.length) { toast('Najprv treba mať ďalšie meranie', 'bad'); return; } add(null); };
    return () => [...rows.querySelectorAll('.lkrow')].map(d => ({ st: d.querySelector('.lkA').value, sid: d.querySelector('.lkS').value, t: d.querySelector('.lkT').value }))
      .filter(x => x.st && x.sid && x.t).map(x => ({ st: x.st, ref: WT.linkRef(x.sid, x.t) }));
  }

  // ---------------- spätná väzba ----------------
  let actx = null;
  function beep(freqs) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      let t = actx.currentTime + 0.01;
      for (const f of freqs) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(actx.destination);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.start(t); o.stop(t + 0.13); t += 0.15;
      }
    } catch (e) { /* bez zvuku */ }
  }
  const vib = p => { if (S.vib && navigator.vibrate) navigator.vibrate(p); };
  let toastT = 0;
  function toast(msg, kind) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'show ' + (kind || '');
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, kind === 'bad' ? 5000 : 2600);
  }

  // ---------------- modálne okná ----------------
  const stack = [];
  function modal(title, body, buttons, opt) {
    opt = opt || {};
    const tt = $('#toast'); if (!tt.classList.contains('bad')) tt.className = '';
    const el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="sheet' + (opt.wide ? ' wide' : '') + '"><div class="sh-h"><div class="ttl"><b></b><small></small></div><button class="x" aria-label="Zavrieť">✕</button></div><div class="sh-b"></div><div class="sh-f"></div></div>';
    el.querySelector('.sh-h b').textContent = title;
    if (opt.sub) el.querySelector('.sh-h small').textContent = opt.sub; else el.querySelector('.sh-h small').remove();
    // políčko pri písaní: okno sa zmestí nad klávesnicu, telo okna sa podľa potreby roluje
    el.addEventListener('focusin', e => {
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      setTimeout(() => { try { e.target.scrollIntoView({ block: 'nearest' }); } catch (x) { /* */ } }, 350);
    });
    const b = el.querySelector('.sh-b');
    if (typeof body === 'string') b.innerHTML = body; else if (body) b.append(body);
    const m = { el, close: () => close(m) };
    const f = el.querySelector('.sh-f');
    for (const bt of buttons || []) {
      if (bt.href) {
        const a = document.createElement('a');
        a.className = 'btn ' + (bt.cls || ''); a.textContent = bt.label; a.href = bt.href; a.target = bt.target || '_blank';
        a.onclick = () => { try { if (bt.onClick) bt.onClick(el, m); } catch (e) { /* */ } close(m); };
        f.append(a); continue;
      }
      const x = document.createElement('button');
      x.className = 'btn ' + (bt.cls || ''); x.textContent = bt.label;
      x.onclick = async () => { let r; try { r = bt.onClick ? await bt.onClick(el, m) : undefined; } catch (e) { toast(e.message || String(e), 'bad'); r = false; } if (r !== false) close(m); };
      f.append(x);
    }
    if (!f.children.length) f.remove();
    el.querySelector('.x').onclick = () => close(m);
    el.addEventListener('pointerdown', e => { if (e.target === el) close(m); });
    m.onClose = opt.onClose;
    document.body.append(el);
    stack.push(m);
    const first = el.querySelector('input[autofocus]');
    if (first) setTimeout(() => first.focus(), 50);
    return m;
  }
  function close(m) {
    const k = stack.indexOf(m); if (k < 0) return;
    stack.splice(k, 1); m.el.remove();
    if (m.onClose) m.onClose();
  }
  const closeAll = () => { while (stack.length) close(stack[stack.length - 1]); };
  function confirmBox(msg, okLabel) {
    return new Promise(res => {
      let done = false;
      modal('Potvrdiť', '<p>' + esc(msg) + '</p>', [
        { label: 'Zrušiť', onClick: () => { done = true; res(false); } },
        { label: okLabel || 'Áno', cls: 'bad', onClick: () => { done = true; res(true); } }
      ], { onClose: () => { if (!done) res(false); } });
    });
  }
  // tlačidlo Späť na Androide: zavrie okno / vráti sa na dáta, aplikáciu hneď nezatvorí
  history.replaceState({ wt: 0 }, ''); history.pushState({ wt: 1 }, '');
  window.addEventListener('popstate', () => {
    if (stack.length) { close(stack[stack.length - 1]); history.pushState({ wt: 1 }, ''); return; }
    if (curView !== 'vData') { showView('vData'); history.pushState({ wt: 1 }, ''); return; }
    toast('Ešte raz Späť = zatvoriť aplikáciu');
    setTimeout(() => history.pushState({ wt: 1 }, ''), 2500);
  });

  // ============================== prístroje ==============================
  const DEV_TYPES = {
    distox2: { label: 'DistoX2 / DistoX', sub: 'klasický Bluetooth (SPP) · Web Serial', api: 'serial' },
    distoxble: { label: 'DistoX BLE', sub: 'nová doska DistoXBLE · Web Bluetooth', api: 'ble' },
    sap6: { label: 'SAP6 / DiscoX', sub: 'Web Bluetooth', api: 'ble' },
    sap5: { label: 'SAP5', sub: 'Web Bluetooth', api: 'ble' },
    bric: { label: 'BRIC4 / BRIC5', sub: 'Web Bluetooth', api: 'ble' },
    cavway: { label: 'Cavway X1', sub: 'Web Bluetooth', api: 'ble' },
    auto: { label: 'Iný BLE prístroj', sub: 'zobrazí všetky BLE zariadenia, protokol zistí sám', api: 'ble' },
    sim: { label: 'Simulátor', sub: 'bez prístroja – na vyskúšanie', api: 'none' }
  };
  const hasSerial = () => 'serial' in navigator;
  const hasBle = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);

  class BaseDev {
    constructor(type) { this.type = type; this.state = 'off'; this.text = ''; this.stopped = false; this.name = DEV_TYPES[type].label; }
    setState(st, text) { this.state = st; this.text = text || ''; renderDev(); }
    log(t) { devLog(t); }
    emit(m) { onMeasurement({ d: m.d, a: m.a, i: m.i, dev: this.name, scan: !!m.scan }); }
    canShot() { return this.state === 'on'; }
  }

  class SerialDistoX extends BaseDev {
    async connect(user, opt) {
      opt = opt || {};
      if (!hasSerial()) throw new Error('Prehliadač nemá Web Serial. Treba Chrome 138+ na Androide (nie iPhone).');
      this.stopped = false;
      // prístroj, ktorý už bol raz povolený, sa pripojí bez okna výberu (Chrome si povolenie pamätá)
      if (!this.port && !opt.choose && !opt.all) this.port = await this.granted();
      if (!this.port) {
        if (!user) throw new Error('Žiadny povolený prístroj');
        if (opt.all) this.port = await navigator.serial.requestPort();
        else {
          try { this.port = await navigator.serial.requestPort({ filters: [{ bluetoothServiceClassId: U.SPP }] }); }
          catch (e) { if (e && e.name === 'TypeError') this.port = await navigator.serial.requestPort(); else throw e; }
        }
      }
      this.name = 'DistoX';
      this.fails = 0;
      this.open();
    }
    async granted() {
      try {
        const ps = await navigator.serial.getPorts();
        return ps.find(p => String((p.getInfo && p.getInfo().bluetoothServiceClassId) || '').toLowerCase() === U.SPP) || (ps.length === 1 ? ps[0] : null);
      } catch (e) { return null; }
    }
    async open() {
      if (this.stopped || this.opening || this.reader) return;
      clearTimeout(this.rt);
      // Chrome otvára Bluetooth sériový port zabezpečene (ConnectToService), takže starý DistoX si pri každom
      // novom spojení môže pýtať PIN – keď je appka na pozadí, nepripájať sa (žiadosť by vyskočila nad inou appkou)
      if (document.visibilityState === 'hidden') { this.waitVis = true; this.setState('wait', 'Čakám na prístroj…'); return; }
      this.waitVis = false;
      this.opening = true;
      this.setState('connecting', 'Pripájam…');
      try { await this.port.open({ baudRate: 9600 }); }
      catch (e) {
        if (!(e && e.name === 'InvalidStateError')) {
          this.opening = false; this.log('Nedá sa pripojiť: ' + (e.message || e));
          // po viacerých neúspechoch obnoviť objekt portu z povolených (bez okna výberu)
          if (++this.fails % 3 === 0) { const p = await this.granted(); if (p) this.port = p; }
          this.retry(); return;
        }
      }
      this.opening = false; this.fails = 0;
      S.devOK = true; saveSettings();
      this.log('Spojenie otvorené');
      this.setState('on', this.name);
      this.loop();
    }
    async loop() {
      const stream = new WT.DistoXStream();
      let reader = null, writer = null;
      try {
        writer = this.port.writable.getWriter(); this.writer = writer;
        reader = this.port.readable.getReader(); this.reader = reader;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value || !value.length) continue;
          for (const r of stream.push(value)) {
            this.log('← ' + WT.hex(r.p) + ' ' + r.msg.type + (r.dup ? ' (opakovanie)' : ''));
            if (r.ack != null) await writer.write(Uint8Array.of(r.ack));
            if (r.msg.type === 'shot' && !r.dup) this.emit(r.msg);
            else if (r.msg.type === 'calib' && !r.dup) calPacket(this, r.p);
            else if (r.msg.type === 'reply') this.onReply(WT.memReply(r.p)); // aj „opakovanie“ – rovnaká odpoveď na rovnakú adresu
          }
        }
      } catch (e) { this.log('Spojenie prerušené: ' + (e.message || e)); }
      try { if (reader) reader.releaseLock(); } catch (e) { /* */ }
      try { if (writer) writer.releaseLock(); } catch (e) { /* */ }
      this.reader = this.writer = null;
      try { await this.port.close(); } catch (e) { /* */ }
      if (this.stopped) this.setState('off', 'Odpojené'); else this.retry();
    }
    retry() {
      if (this.stopped) return;
      if (!S.autoRe) { this.setState('off', 'Odpojené'); return; }
      this.setState('wait', 'Čakám na prístroj…');
      // prvý pokus o 4 s, potom 8, 16, 30 s – každý pokus môže v Androide otvoriť žiadosť o párovanie
      const delay = Math.min(30000, 4000 * Math.pow(2, Math.max(0, (this.fails || 0) - 1)));
      clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), delay);
    }
    async command(c) {
      const b = WT.DISTOX_CMD[c];
      if (b == null || !this.writer) return false;
      await this.writer.write(Uint8Array.of(b)); this.log('→ ' + b.toString(16));
      if (c === 'calibOn' || c === 'calibOff') this.cal = c === 'calibOn';
      return true;
    }
    canCal() { return true; }
    async readFw() { const d = await this.memRead(0xe000); return [d[0], d[1]]; }
    // pamäť DistoX: požiadavky po jednej, odpoveď 0x38 s rovnakou adresou, 3 pokusy
    onReply(rep) { const p = this.pend; if (p && rep && rep.addr === p.addr) { this.pend = null; clearTimeout(p.t); p.res(rep.data); } }
    memReq(cmd, addr) {
      const once = () => new Promise((res, rej) => {
        if (!this.writer) { rej(new Error('Prístroj nie je pripojený')); return; }
        const p = { addr, res, t: setTimeout(() => { if (this.pend === p) this.pend = null; rej(new Error('DistoX neodpovedá (0x' + addr.toString(16) + ')')); }, 2000) };
        this.pend = p;
        this.writer.write(cmd).catch(e => { clearTimeout(p.t); if (this.pend === p) this.pend = null; rej(e); });
      });
      const go = async () => { let err; for (let k = 0; k < 3; k++) { try { return await once(); } catch (e) { err = e; } } throw err; };
      const q = (this.mq || Promise.resolve()).then(go, go);
      this.mq = q.catch(() => {});
      return q;
    }
    memRead(addr) { return this.memReq(WT.memReadCmd(addr), addr); }
    async memWrite(addr, d) {
      const r = await this.memReq(WT.memWriteCmd(addr, d), addr);
      if (!Array.from(d).every((v, k) => v === r[k])) throw new Error('DistoX zápis nepotvrdil (0x' + addr.toString(16) + ')');
      return r;
    }
    async disconnect() {
      this.stopped = true; clearTimeout(this.rt);
      try { if (this.reader) await this.reader.cancel(); else if (this.port) await this.port.close(); } catch (e) { /* */ }
      this.setState('off', 'Odpojené');
    }
  }

  class BleDev extends BaseDev {
    constructor(type) { super(type); this.q = Promise.resolve(); this.last = null; this.seen = new Set(); }
    options() {
      const all = [U.NUS_SVC, U.CC254X_SVC, U.RN4870_SVC, U.SAP6_SVC, U.BRIC_MEAS, U.BRIC_CTRL];
      switch (this.type) {
        case 'distoxble': return { filters: [{ namePrefix: 'DistoXBLE' }, { namePrefix: 'DistoX' }], optionalServices: [U.NUS_SVC] };
        case 'sap6': return { filters: [{ namePrefix: 'SAP6' }, { namePrefix: 'DiscoX' }, { services: [U.SAP6_SVC] }], optionalServices: [U.SAP6_SVC] };
        case 'sap5': return { filters: [{ namePrefix: 'Shetland' }, { namePrefix: 'SAP' }], optionalServices: [U.NUS_SVC, U.CC254X_SVC, U.RN4870_SVC] };
        case 'bric': return { filters: [{ namePrefix: 'BRIC' }], optionalServices: [U.BRIC_MEAS, U.BRIC_CTRL] };
        case 'cavway': return { filters: [{ namePrefix: 'Cavway' }], optionalServices: [U.NUS_SVC] };
        default: return { acceptAllDevices: true, optionalServices: all };
      }
    }
    async connect(user, opt) {
      opt = opt || {};
      if (!hasBle()) throw new Error('Prehliadač nemá Web Bluetooth. Treba Chrome na Androide.');
      this.stopped = false;
      if (!this.device && !opt.choose && S.bleId && navigator.bluetooth.getDevices) {
        try { this.device = (await navigator.bluetooth.getDevices()).find(d => d.id === S.bleId) || null; } catch (e) { this.device = null; }
        if (this.device) this.device.addEventListener('gattserverdisconnected', () => this.onDisc());
      }
      if (!this.device) {
        if (!user) throw new Error('Žiadny povolený prístroj');
        this.device = await navigator.bluetooth.requestDevice(this.options());
        this.device.addEventListener('gattserverdisconnected', () => this.onDisc());
        S.bleId = this.device.id; saveSettings();
      }
      this.name = this.device.name || DEV_TYPES[this.type].label;
      try { await this.open(); } catch (e) { this.log('Pripojenie zlyhalo: ' + e.message); this.retry(); }
    }
    async svc(server, uuid) { try { return await server.getPrimaryService(uuid); } catch (e) { return null; } }
    async open() {
      if (this.stopped || this.opening) return;
      clearTimeout(this.rt);
      this.opening = true;
      try { await this.open2(); } finally { this.opening = false; }
    }
    async open2() {
      this.setState('connecting', 'Pripájam…');
      for (const s of this.subs || []) s.chr.removeEventListener('characteristicvaluechanged', s.h);
      this.subs = [];
      const server = await this.device.gatt.connect();
      let kind = this.type;
      if (kind === 'auto') {
        if (await this.svc(server, U.SAP6_SVC)) kind = 'sap6';
        else if (await this.svc(server, U.BRIC_MEAS)) kind = 'bric';
        else if (await this.svc(server, U.NUS_SVC)) kind = /^DistoX/i.test(this.name) ? 'distoxble' : /^Cavway/i.test(this.name) ? 'cavway' : 'sap5';
        else kind = 'sap5';
        this.log('Zistený protokol: ' + kind);
      }
      this.proto = kind;
      const on = (chr, fn) => {
        const h = e => {
          const dv = e.target.value;
          fn(new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength)));
        };
        chr.addEventListener('characteristicvaluechanged', h);
        this.subs.push({ chr, h });
        return chr.startNotifications();
      };
      if (kind === 'distoxble' || kind === 'cavway') {
        const s = await server.getPrimaryService(U.NUS_SVC);
        this.wr = await s.getCharacteristic(U.NUS_RX);
        this.lastCw = null;
        await on(await s.getCharacteristic(U.NUS_TX), v => kind === 'cavway' ? this.onCavway(v) : this.onDistoXBle(v));
      } else if (kind === 'sap5') {
        let s = await this.svc(server, U.NUS_SVC), rd = null;
        if (s) {
          const cs = await s.getCharacteristics();
          rd = cs.find(c => c.properties.notify || c.properties.indicate);
          this.wr = cs.find(c => c !== rd && (c.properties.write || c.properties.writeWithoutResponse)) || rd;
        } else {
          s = (await this.svc(server, U.CC254X_SVC)) || (await this.svc(server, U.RN4870_SVC));
          if (!s) throw new Error('Nenašla sa sériová BLE služba');
          rd = this.wr = await s.getCharacteristic(s.uuid === U.CC254X_SVC ? U.CC254X_CHR : U.RN4870_CHR);
        }
        this.stream = new WT.DistoXStream();
        await on(rd, v => this.onSap5(v));
      } else if (kind === 'sap6') {
        const s = await server.getPrimaryService(U.SAP6_SVC);
        this.wr = await s.getCharacteristic(U.SAP6_CMD);
        await on(await s.getCharacteristic(U.SAP6_LEG), v => this.onSap6(v));
      } else if (kind === 'bric') {
        const s = await server.getPrimaryService(U.BRIC_MEAS);
        this.pending = null; this.lastPrim = null; clearTimeout(this.bricT);
        const props = c => ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter(k => c.properties[k]).join(' ');
        // jednotlivé charakteristiky: chyba pri vedľajšej nezhodí spojenie, len sa zapíše do denníka
        const sub = async (uuid, name, fn, must) => {
          try {
            const ch = await s.getCharacteristic(uuid);
            this.log('BRIC ' + name + ' [' + props(ch) + ']');
            await on(ch, fn); return true;
          } catch (e) { this.log('BRIC ' + name + ': ' + e.message); if (must) throw e; return false; }
        };
        // poradie ako TopoDroid: metadáta, chyby, posledný čas a až nakoniec samotné merania
        this.bricMeta = await sub(U.BRIC_META, 'metadáta', v => this.onBricMeta(v));
        this.bricErr = await sub(U.BRIC_ERR, 'chyby', v => this.onBricErr(v));
        await sub(U.BRIC_TIME, 'posledný čas', v => this.log('← BRIC čas ' + WT.hex(v)));
        await sub(U.BRIC_PRIM, 'meranie', v => this.onBricPrim(v), true);
        const c = await this.svc(server, U.BRIC_CTRL);
        this.wr = c ? await c.getCharacteristic(U.BRIC_CTRL_CHR).catch(() => null) : null;
        if (!this.wr) this.log('BRIC: ovládanie (meranie z mobilu) nie je dostupné');
      }
      S.devOK = true; saveSettings();
      this.log('Pripojené: ' + this.name + ' (' + kind + ')');
      this.setState('on', this.name);
    }
    write(chr, bytes) {
      if (!chr) return Promise.resolve();
      const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
      this.q = this.q.then(() => (chr.properties.write ? chr.writeValueWithResponse(data) : chr.writeValueWithoutResponse(data)))
        .catch(e => this.log('Chyba zápisu: ' + e.message));
      return this.q;
    }
    isDup(v) { const d = !!this.last && this.last.length === v.length && this.last.every((x, k) => x === v[k]); this.last = v; return d; }
    onDistoXBle(v) {
      const rep = WT.xbleReply(v);
      if (rep) { this.log('← ' + WT.hex(v)); this.onReply(rep); return; } // odpoveď pamäte, bez potvrdenia
      const r = WT.decodeDistoXBle(v), dup = this.isDup(v);
      this.log('← ' + WT.hex(v) + (dup ? ' (opakovanie)' : ''));
      if (r.kind === 'other') return;
      this.write(this.wr, WT.distoxBleFrame([r.ack]));
      if (r.kind === 'shot' && !dup && r.msg.type === 'shot') this.emit(r.msg);
      else if (r.kind === 'calib' && !dup && r.cal) { this.cal = true; calReading(this, r.cal); }
    }
    // Cavway X1: 64-bajtový paket; opakovaný (rovnaký) paket sa ignoruje a nepotvrdzuje – ako v TopoDroide
    onCavway(v) {
      const r = WT.decodeCavway(v);
      if (!r) { this.log('← ' + WT.hex(v)); return; }
      if (this.lastCw && this.lastCw.length === v.length && this.lastCw.every((b, k) => b === v[k])) { this.log('← Cavway (opakovanie)'); return; }
      this.lastCw = Uint8Array.from(v);
      this.log('← Cavway ' + r.kind + ' ' + WT.fmt(r.d, 3) + ' m ' + WT.fmt(r.a, 2) + '° ' + WT.fmt(r.i, 2) + '°' + (r.scan ? ' sken' : '') + (r.error ? ' chyba senzora' : ''));
      this.write(this.wr, WT.distoxBleFrame([r.ack]));
      if (r.kind === 'shot') { this.emit(r); if (r.error) toast('Cavway hlási chybu senzorov pri tomto zámere', 'bad'); }
      else if (r.kind === 'calib') toast('Kalibrácia Cavway sa robí v prístroji alebo v TopoDroide', 'bad');
    }
    // kalibrácia cez DistoX BLE: pamäť príkazmi 0x3d / 0x3e (ako TopoDroid), koeficienty naraz 52 bajtov
    canCal() { return this.proto === 'distoxble'; }
    onReply(rep) { const p = this.pend; if (p && rep.cmd === p.cmd && rep.addr === p.addr) { this.pend = null; clearTimeout(p.t); p.res(rep.data); } }
    memReq(cmd, addr, wait) {
      const once = () => new Promise((res, rej) => {
        if (this.state !== 'on' || !this.wr) { rej(new Error('Prístroj nie je pripojený')); return; }
        const p = { cmd: cmd[0], addr, res, t: setTimeout(() => { if (this.pend === p) this.pend = null; rej(new Error('DistoX BLE neodpovedá (0x' + addr.toString(16) + ')')); }, wait) };
        this.pend = p;
        this.log('→ ' + WT.hex(cmd));
        this.write(this.wr, WT.distoxBleFrame(cmd));
      });
      const go = async () => { let err; for (let k = 0; k < 2; k++) { try { return await once(); } catch (e) { err = e; } } throw err; };
      const q = (this.mq || Promise.resolve()).then(go, go);
      this.mq = q.catch(() => {});
      return q;
    }
    async memRead(addr, len) {
      const d = await this.memReq(WT.xbleReadCmd(addr, len || 4), addr, 2000);
      if (d.length !== (len || 4)) throw new Error('DistoX BLE vrátil ' + d.length + ' bajtov namiesto ' + (len || 4));
      return d;
    }
    async memWrite(addr, data) {
      const d = await this.memReq(WT.xbleWriteCmd(addr, data), addr, 5000);
      if (d.length !== data.length || !Array.from(data).every((v, k) => v === d[k])) throw new Error('DistoX BLE zápis nepotvrdil (0x' + addr.toString(16) + ')');
      return d;
    }
    // 52 bajtov naraz ako TopoDroid; ak by sa nezmestili (MTU), po 4 bajtoch
    async readCoeff() {
      try { return Array.from(await this.memRead(WT.CAL.ADDR, WT.CAL.N_COEFF)); }
      catch (e) { this.log('Čítanie 52 B zlyhalo (' + e.message + '), skúšam po 4 B'); const out = []; for (let k = 0; k < WT.CAL.N_COEFF; k += 4) out.push(...await this.memRead(WT.CAL.ADDR + k, 4)); return out; }
    }
    async writeCoeff(bytes) {
      try { await this.memWrite(WT.CAL.ADDR, Uint8Array.from(bytes)); }
      catch (e) { this.log('Zápis 52 B zlyhal (' + e.message + '), skúšam po 4 B'); for (let k = 0; k < WT.CAL.N_COEFF; k += 4) await this.memWrite(WT.CAL.ADDR + k, Uint8Array.from(bytes.slice(k, k + 4))); }
    }
    async readFw() { const d = await this.memRead(WT.XBLE.FW, 4); return [d[0], d[1], d[2]]; }
    async readCalMode() { const d = await this.memRead(WT.XBLE.STATUS, 4); this.cal = !!(d[0] & WT.XBLE.CALIB_BIT); return this.cal; }
    onSap5(v) {
      for (const r of this.stream.push(v)) {
        this.log('← ' + WT.hex(r.p) + ' ' + r.msg.type + (r.dup ? ' (opakovanie)' : ''));
        if (r.ack != null) this.write(this.wr, [r.ack]);
        if (r.msg.type === 'shot' && !r.dup) this.emit(r.msg);
      }
    }
    onSap6(v) {
      const m = WT.decodeSap6(v), dup = this.isDup(v);
      this.log('← ' + WT.hex(v) + (dup ? ' (opakovanie)' : ''));
      if (!m) return;
      this.write(this.wr, [m.ack]);
      if (!dup) this.emit(m);
    }
    // BRIC4/5 ako TopoDroid: meranie → metadáta → chyby; zámer sa zapíše po chybách, pri ďalšom meraní, alebo po 1,5 s
    onBricPrim(v) {
      const k = WT.hex(v);
      this.log('← BRIC ' + k);
      if (k === this.lastPrim) return;            // to isté meranie znova
      this.lastPrim = k;
      const m = WT.decodeBricPrimary(v);
      if (!m) return;
      if (this.pending) this.bricFlush();
      m.key = k; this.pending = m;
      if (!this.bricErr) { this.bricFlush(); return; }
      clearTimeout(this.bricT); this.bricT = setTimeout(() => this.bricFlush(), 1500);
    }
    onBricMeta(v) {
      const r = WT.decodeBricMeta(v);
      this.log('← BRIC meta ' + WT.hex(v));
      if (r && this.pending) { this.pending.idx = r.idx; this.pending.scan = r.scan; }
    }
    onBricErr(v) {
      this.log('← BRIC chyby ' + WT.hex(v));
      if (!this.pending) return;
      this.pending.err = WT.decodeBricErr(v);
      this.bricFlush();
    }
    bricFlush() {
      clearTimeout(this.bricT);
      const m = this.pending; this.pending = null;
      if (!m) return;
      if (!(m.d > 0.01)) { this.log('BRIC: nulová dĺžka, zámer vynechaný'); return; }
      if (this.seen.has(m.key)) { this.log('BRIC: zámer #' + (m.idx != null ? m.idx : '?') + ' už prišiel'); return; }
      this.seen.add(m.key);
      this.emit(m);
      if (m.err && m.err.text) { this.log('BRIC varovanie: ' + m.err.text); toast('BRIC: ' + m.err.text + ' – skontroluj zámer', 'bad'); }
    }
    async command(c) {
      if (this.state !== 'on') return false;
      if (this.proto === 'bric') { const t = WT.BRIC_CMD[c]; if (!t || !this.wr) return false; await this.write(this.wr, new TextEncoder().encode(t)); return true; }
      const b = (this.proto === 'sap6' ? WT.SAP6_CMD : WT.DISTOX_CMD)[c];
      if (b == null) return false;
      await this.write(this.wr, this.proto === 'distoxble' || this.proto === 'cavway' ? WT.distoxBleFrame([b]) : [b]);
      this.log('→ ' + c);
      if (c === 'calibOn' || c === 'calibOff') this.cal = c === 'calibOn';
      return true;
    }
    onDisc() {
      this.log('Bluetooth odpojený');
      if (this.stopped) { this.setState('off', 'Odpojené'); return; }
      this.retry();
    }
    retry() {
      if (this.stopped) return;
      if (!S.autoRe) { this.setState('off', 'Odpojené'); return; }
      this.setState('wait', 'Čakám na prístroj…');
      clearTimeout(this.rt);
      this.rt = setTimeout(async () => { try { await this.open(); } catch (e) { this.log('Pokus zlyhal: ' + e.message); this.retry(); } }, 4000);
    }
    async disconnect() {
      this.stopped = true; clearTimeout(this.rt);
      for (const s of this.subs || []) s.chr.removeEventListener('characteristicvaluechanged', s.h);
      this.subs = [];
      try { if (this.device && this.device.gatt.connected) this.device.gatt.disconnect(); } catch (e) { /* */ }
      this.setState('off', 'Odpojené');
    }
  }

  class SimDev extends BaseDev {
    async connect() { this.sim = new WT.Simulator((Date.now() & 0xffff) + 1); this.name = 'Simulátor'; this.setState('on', 'Simulátor'); }
    async command(c) {
      if (c === 'calibOn' || c === 'calibOff') { this.cal = c === 'calibOn'; return true; }
      if (c === 'shot') setTimeout(() => { if (this.cal) calReading(this, this.sim.calReading()); else this.emit(this.sim.next()); }, 200);
      return true;
    }
    canCal() { return true; }
    async readFw() { const d = await this.memRead(0xe000); return [d[0], d[1]]; }
    memRead(addr) { return new Promise(r => setTimeout(() => r(Uint8Array.from(this.sim.memRead(addr))), 15)); }
    memWrite(addr, d) { return new Promise(r => setTimeout(() => r(this.sim.memWrite(addr, d)), 15)); }
    auto(on) { clearInterval(this.ti); if (on) this.ti = setInterval(() => this.command('shot'), 1500); }
    async disconnect() { this.auto(false); this.stopped = true; this.setState('off', 'Odpojené'); }
  }

  function makeDev(type) {
    const api = DEV_TYPES[type].api;
    if (api === 'serial') return new SerialDistoX(type);
    if (api === 'ble') return new BleDev(type);
    return new SimDev(type);
  }
  function devLog(t) {
    const d = new Date();
    devLogLines.push(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0') + '  ' + t);
    if (devLogLines.length > 200) devLogLines.splice(0, devLogLines.length - 200);
    const el = document.getElementById('devLog');
    if (el) { el.textContent = devLogLines.slice(-60).join('\n'); el.scrollTop = el.scrollHeight; }
  }

  // ============================== kalibrácia DistoX ==============================
  // Merania (surové G a M) sa ukladajú hneď po príchode; výpočet: WT.calibrate (algoritmus B. Heeba).
  let CALS = [];
  try { CALS = JSON.parse(localStorage.getItem('wt.calib') || '[]'); } catch (e) { CALS = []; }
  const saveCals = () => { try { localStorage.setItem('wt.calib', JSON.stringify(CALS.slice(0, 20))); } catch (e) { toast('Kalibráciu sa nepodarilo uložiť', 'bad'); } };
  const newCal = () => { CALS.unshift({ id: WT.uid(), date: new Date().toISOString(), readings: [] }); saveCals(); return CALS[0]; };
  const curCal = () => (CALS[0] && !CALS[0].done) ? CALS[0] : newCal();   // kam pribúdajú merania
  const viewCal = () => CALS[0] || newCal();                                // čo ukazuje okno (aj zapísaná)
  let calUI = null;
  const CAL_ROLL = ['displej hore', 'displej vpravo', 'displej dole', 'displej vľavo'];
  function calStep(n) {
    const k = Math.floor(n / 4), r = CAL_ROLL[n % 4];
    if (n >= 56) return 'Hotových 56 meraní – môžeš vypočítať (ďalšie merania sa tiež použijú).';
    const what = k < 4 ? 'presný smer ' + (k + 1) + '/4: vodorovne na pevný bod, pri všetkých 4 natočeniach ten istý'
      : k === 4 ? 'zvislo hore' : k === 5 ? 'zvislo dole'
      : k < 10 ? 'roh kocky hore (asi 35° nad vodorovnou), ' + (k - 5) + '/4 – vždy o 90° ďalej'
      : 'roh kocky dole (asi 35° pod vodorovnou), ' + (k - 9) + '/4 – vždy o 90° ďalej';
    return 'Smer ' + (k + 1) + '/14 – ' + what + ' · ' + r;
  }
  function calPacket(d, p) {
    const v = WT.decodeCalPacket(p); if (!v) return;
    d.cal = true;
    if (v.kind === 'G') { d.calG = v; return; }
    if (!d.calG) return;
    const g = d.calG; d.calG = null;
    calReading(d, { gx: g.x, gy: g.y, gz: g.z, mx: v.x, my: v.y, mz: v.z });
  }
  function calReading(d, r) {
    const c = curCal();
    c.readings.push(Object.assign(r, { t: Date.now() })); c.res = null; c.dev = d.name; saveCals();
    beep([660]); vib(30);
    if (calUI) calUI.render(); else toast('Kalibračné meranie ' + c.readings.length + ' / 56');
  }
  const calCan = () => !!(dev && dev.state === 'on' && dev.canCal && dev.canCal());
  async function calReadCoeff() {
    if (dev.readCoeff) return dev.readCoeff();
    const out = [];
    for (let k = 0; k < WT.CAL.N_COEFF; k += 4) out.push(...await dev.memRead(WT.CAL.ADDR + k));
    return out;
  }
  async function calWriteCoeff(bytes) {
    if (dev.writeCoeff) await dev.writeCoeff(bytes);
    else for (let k = 0; k < WT.CAL.N_COEFF; k += 4) await dev.memWrite(WT.CAL.ADDR + k, bytes.slice(k, k + 4));
    const back = await calReadCoeff();
    if (!back.every((v, k) => v === bytes[k])) throw new Error('Kontrolné čítanie koeficientov nesedí – zapíš znova');
  }
  const calCSV = c => 'gx,gy,gz,mx,my,mz,vypnute\n' + c.readings.map(r => [r.gx, r.gy, r.gz, r.mx, r.my, r.mz, r.off ? 1 : 0].join(',')).join('\n') + '\n';
  const calName = c => 'kalibracia_' + c.date.slice(0, 16).replace('T', '_').replace(':', '') + '.csv';
  function calDialog() {
    const c = viewCal();
    const body = '<p id="cState" class="state"></p>' +
      '<div class="row gap"><button class="btn sm" id="cOn">Zapnúť CAL</button><button class="btn sm" id="cOff">Vypnúť CAL</button><button class="btn sm" id="cShot">Meraj</button><button class="btn sm bad" id="cNew">Nová kalibrácia</button></div>' +
      '<details><summary>Ako kalibrovať</summary><div class="help"><p>Mimo budov, áut a kovov (v lese alebo v jaskyni). Po každej výmene batérie znova.</p>' +
      '<p>56 meraní: 14 smerov, každý 4× – displej hore, vpravo, dole, vľavo. Prvé 4 smery sú presné: vodorovne na ten istý bod pri všetkých štyroch natočeniach. Potom zvislo hore, zvislo dole a 8 rohov kocky (4 šikmo hore, 4 šikmo dole, vždy o 90° ďalej). Pri každom meraní chvíľu podrž prístroj v pokoji.</p>' +
      '<p>Kvalita (priemerná chyba) má byť pod 0,5. Po zápise skontroluj: ten istý bod zmeraj 4× (displej hore, vpravo, dole, vľavo) – azimut a sklon sa majú zhodovať na pár desatín stupňa.</p></div></details>' +
      '<p id="cStep" class="note"></p>' +
      '<div id="cTbl" class="caltbl"></div>' +
      '<label class="check"><input type="checkbox" id="cNL"> Nelineárna kalibrácia (DistoX2 s firmvérom 2.3 a novším)</label>' +
      '<div id="cRes"></div>' +
      '<details id="cHist"><summary>Predchádzajúce kalibrácie</summary><div id="cHistL"></div></details>';
    const m = modal('Kalibrácia DistoX', body, [
      { label: 'Export CSV', onClick: () => { download(calName(viewCal()), calCSV(viewCal()), 'text/csv'); return false; } },
      { label: 'Vypočítať', onClick: () => { compute(); return false; } },
      { label: 'Zapísať do DistoX', cls: 'pri', onClick: () => writeIt() }
    ], { wide: true, onClose: () => { calUI = null; } });
    const el = m.el, q = s => el.querySelector(s);
    if (S.calNL != null) q('#cNL').checked = !!S.calNL;
    q('#cNL').onchange = () => { S.calNL = q('#cNL').checked; saveSettings(); const cc = viewCal(); cc.res = null; saveCals(); render(); };
    function compute() {
      const cc = viewCal();
      if (cc.readings.filter(r => !r.off).length < 16) { toast('Treba aspoň 16 meraní (najlepšie 56)', 'bad'); return; }
      const r = WT.calibrate(cc.readings, q('#cNL').checked);
      const idx = cc.readings.map((x, k) => x.off ? -1 : k).filter(k => k >= 0), errs = new Array(cc.readings.length).fill(null), sets = new Array(cc.readings.length).fill(null);
      r.errs.forEach((e, k) => { errs[idx[k]] = e; });
      r.sets.forEach((s, j) => s.forEach(k => { sets[idx[k]] = j + 1; }));
      cc.res = { delta: r.delta, it: r.it, maxErr: r.maxErr, nl: r.nonLinear, grouped: r.grouped, coverage: r.coverage, coeff: Array.from(r.coeff), errs, sets, n: r.n };
      saveCals(); render();
    }
    async function writeIt() {
      const cc = viewCal(), r = cc.res;
      if (!r) { toast('Najprv Vypočítať'); return false; }
      if (!calCan()) { toast('Pripoj DistoX (klasický Bluetooth) alebo simulátor', 'bad'); return false; }
      const warn = [];
      if (r.delta >= 0.5) warn.push('kvalita ' + WT.fmt(r.delta, 2) + ' je nad 0,5');
      if (!r.coverage.ok) warn.push('chýbajú niektoré smery');
      if (!r.grouped) warn.push('prvé 4 smery nemajú po 4 meraniach');
      if (!await confirmBox((warn.length ? 'Pozor: ' + warn.join(', ') + '. ' : '') + 'Zapísať nové koeficienty do DistoX? Pôvodné sa najprv uložia, dajú sa vrátiť.', 'Zapísať')) return false;
      try {
        state('Zapisujem…');
        if (dev.cal) await dev.command('calibOff');
        if (!cc.backup) { cc.backup = await calReadCoeff(); saveCals(); }
        await calWriteCoeff(r.coeff);
        cc.written = new Date().toISOString(); cc.done = true; saveCals();
        toast('Koeficienty zapísané a overené', 'ok');
      } catch (e) { toast('Zápis zlyhal: ' + (e.message || e), 'bad'); }
      render(); return false;
    }
    function state(txt) {
      const s = q('#cState');
      if (txt) { s.textContent = txt; return; }
      if (!dev || dev.state !== 'on') s.textContent = 'Prístroj nie je pripojený – merania prídu po pripojení.';
      else if (!calCan()) s.textContent = dev.name + ': kalibrácia funguje s DistoX2 / DistoX, DistoX BLE a simulátorom, s týmto prístrojom nie.';
      else s.textContent = dev.name + (dev.fw ? ' · firmvér ' + dev.fw.join('.') : '') + ' · kalibračný režim ' + (dev.cal ? 'ZAP (na displeji CAL)' : 'VYP');
    }
    function render() {
      const cc = viewCal(), r = cc.res, n = cc.readings.length;
      state();
      q('#cStep').textContent = 'Meraní: ' + n + ' · ďalej: ' + calStep(n);
      const rows = cc.readings.map((x, k) => {
        const d = WT.calRawDir(x), e = r && r.errs[k], bad = e != null && e > 1.5;
        return '<tr data-k="' + k + '" class="' + (x.off ? 'off' : '') + '"><td>' + (k + 1) + '</td><td>' + WT.fmt(d.a, 1) + '</td><td>' + WT.fmt(d.i, 1) + '</td><td>' + WT.fmt(d.roll, 0) + '</td>' +
          '<td>' + (r && r.sets[k] ? r.sets[k] : '') + '</td><td class="' + (bad ? 'bad' : '') + '">' + (e != null ? WT.fmt(e, 2) : '') + '</td><td>' + (x.off ? '✕' : '✓') + '</td></tr>';
      }).join('');
      q('#cTbl').innerHTML = n ? '<table><thead><tr><th>#</th><th>Azimut</th><th>Sklon</th><th>Natoč.</th><th>Sada</th><th>Odch. °</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>'
        : '<p class="muted">Zapni kalibračný režim a meraj. Smery v tabuľke sú nekalibrované.</p>';
      q('#cTbl').querySelectorAll('tr[data-k]').forEach(tr => tr.onclick = () => { const x = cc.readings[+tr.dataset.k]; x.off = !x.off; cc.res = null; saveCals(); render(); });
      if (r) {
        const cv = r.coverage.count, tg = r.coverage.target, cvt = (k, l) => '<span class="' + (cv[k] >= tg[k] ? 'y' : 'n') + '">' + l + ' ' + cv[k] + '/' + tg[k] + '</span>';
        q('#cRes').innerHTML = '<div class="calres"><p><b class="' + (r.delta < 0.5 ? 'y' : 'n') + '">Kvalita ' + WT.fmt(r.delta, 3) + '</b> <small>(má byť pod 0,5)</small> · ' + r.n + ' meraní · ' + r.it + ' iterácií · ' + (r.nl ? 'nelineárna' : 'lineárna') + '</p>' +
          '<p>Najväčšia odchýlka v sade ' + WT.fmt(r.maxErr, 2) + '°</p><p class="caps">' + cvt('horizontal', 'vodorovne') + cvt('cornerUp', 'šikmo hore') + cvt('cornerDown', 'šikmo dole') + cvt('up', 'hore') + cvt('down', 'dole') + '</p>' +
          (r.grouped ? '' : '<p class="note">Prvé 4 smery nemajú po 4 meraniach – výsledok nemusí byť dobrý.</p>') +
          (cc.written ? '<p class="y">Zapísané do DistoX ' + esc(cc.written.slice(0, 16).replace('T', ' ')) + '</p>' : '') +
          (cc.backup ? '<button class="btn sm" id="cUndo">Vrátiť pôvodné koeficienty</button>' : '') + '</div>';
        const u = q('#cUndo'); if (u) u.onclick = () => undoTo(cc);
      } else q('#cRes').innerHTML = '';
      const hist = CALS.filter(x => x !== cc);
      q('#cHistL').innerHTML = hist.length ? hist.map(x => '<div class="exrow" data-id="' + x.id + '"><div class="t"><b>' + esc(x.date.slice(0, 16).replace('T', ' ')) + '</b><small>' + x.readings.length + ' meraní' +
        (x.res ? ' · kvalita ' + WT.fmt(x.res.delta, 3) : '') + (x.written ? ' · zapísaná' : '') + '</small></div><button class="btn sm" data-a="csv">CSV</button>' +
        (x.backup ? '<button class="btn sm" data-a="undo">Vrátiť pôvodné</button>' : '') + '</div>').join('') : '<p class="muted">Žiadne.</p>';
      q('#cHistL').querySelectorAll('button[data-a]').forEach(b => b.onclick = () => {
        const x = CALS.find(k => k.id === b.closest('[data-id]').dataset.id);
        if (b.dataset.a === 'csv') download(calName(x), calCSV(x), 'text/csv'); else undoTo(x);
      });
    }
    async function undoTo(x) {
      if (!calCan()) { toast('Pripoj DistoX', 'bad'); return; }
      if (!await confirmBox('Zapísať do DistoX koeficienty, ktoré v ňom boli pred kalibráciou ' + x.date.slice(0, 16).replace('T', ' ') + '?', 'Vrátiť')) return;
      try { state('Zapisujem…'); await calWriteCoeff(x.backup); x.restored = new Date().toISOString(); saveCals(); toast('Pôvodné koeficienty vrátené', 'ok'); }
      catch (e) { toast('Zápis zlyhal: ' + (e.message || e), 'bad'); }
      render();
    }
    // DistoX BLE vie povedať skutočný stav (0xC044); TopoDroid po príkaze čaká 0,7 s
    const calState = () => { if (calCan() && dev.readCalMode) setTimeout(() => dev.readCalMode().then(render, () => {}), 700); };
    q('#cOn').onclick = async () => { if (!dev || !(await dev.command('calibOn'))) toast('Prístroj nie je pripojený'); render(); calState(); };
    q('#cOff').onclick = async () => { if (!dev || !(await dev.command('calibOff'))) toast('Prístroj nie je pripojený'); render(); calState(); };
    q('#cShot').onclick = () => doShot();
    q('#cNew').onclick = async () => {
      const cc = viewCal();
      if (cc.readings.length && !await confirmBox('Začať novú kalibráciu? Doterajšie merania (' + cc.readings.length + ') ostanú v zozname predchádzajúcich.', 'Nová')) return;
      if (cc.readings.length) { cc.done = true; newCal(); }
      render();
    };
    calUI = { render };
    render();
    if (calCan() && !dev.fw) dev.readFw().then(fw => { dev.fw = fw; if (S.calNL == null && dev.proto !== 'distoxble') q('#cNL').checked = WT.fwNonLinear(fw); render(); }).catch(() => {}).then(() => { if (calCan() && dev.readCalMode) return dev.readCalMode().then(render); }).catch(() => {});
  }

  // ============================== merania ==============================
  function onMeasurement(m) {
    if (!sv) return;
    snap();
    const r = WT.addMeasurement(sv, m, { tolD: S.tolD, tolA: S.tolA, legShots: S.legShots, autoExt: S.autoExt });
    flashId = r.shot.id;
    if (r.kind === 'leg') {
      beep([880, 1320]); vib([70, 60, 70]);
      toast('Ťah ' + r.shot.from + ' → ' + r.shot.to + ' · ' + WT.fmt(r.shot.d, 2) + ' m', 'ok');
    } else if (r.kind === 'legplus') {
      beep([1320]); vib(40);
      toast('Ťah ' + r.shot.from + ' → ' + r.shot.to + ' spresnený (' + r.shot.raw.length + ' zámery)', 'ok');
    } else {
      beep([880]); vib(35);
      toast('Zámer z ' + r.shot.from + ' · ' + WT.fmt(r.shot.d, 2) + ' m');
    }
    changed(true);
    if (r.kind === 'leg') for (const v of [planView, elevView]) v.follow();
    scrollTableEnd();
    if (navigator.storage && navigator.storage.persist && !persistAsked) { persistAsked = true; navigator.storage.persist().catch(() => {}); }
  }
  async function doShot() {
    if (dev && dev.state === 'on') {
      const ok = await dev.command('shot').catch(() => false);
      if (!ok) toast('Prístroj nepodporuje meranie na diaľku – stlač tlačidlo na prístroji');
    } else toast('Prístroj nie je pripojený');
  }

  // ============================== vykreslenie ==============================
  function renderAll() { renderHeader(); renderTable(); planView.requestRender(); elevView.requestRender(); if (view3d) view3d.requestRender(); }
  function renderHeader() {
    $('#svName').textContent = sv.name;
  }
  function renderDev() {
    applyWake();
    const p = $('#devPill');
    const st = dev ? dev.state : 'off';
    p.className = 'pill ' + st;
    $('#devName').textContent = !dev || st === 'off' ? 'Pripojiť' : (st === 'on' ? dev.name : dev.text);
    const ds = document.getElementById('devState');
    if (ds) ds.textContent = !dev ? 'Nepripojené' : (dev.name + ' – ' + ({ on: 'pripojené', off: 'odpojené', wait: 'čakám na prístroj', connecting: 'pripájam' }[st] || st));
  }
  function rowHTML(sh) {
    const leg = !!sh.to;
    const cls = (leg ? 'leg' : 'splay') + (sh.id === flashId ? ' new' : '') + ((sh.to || sh.from) === sv.cur && leg ? ' cur' : '') + (rowSel(sh) ? ' sel' : '') + (multi && multi.has(sh.id) ? ' msel' : '');
    return '<tr class="' + cls + '" data-id="' + sh.id + '"><td class="mn">' + ICON.chev + '</td><td class="st" data-f="from">' + esc(sh.from) +
      '</td><td class="st" data-f="to">' + (leg ? esc(sh.to) : '–') + (sh.c ? '<span class="cm">✎</span>' : '') +
      '</td><td data-f="a">' + WT.fmt(+WT.fmtAz(sh.a), 1) + '</td><td data-f="i">' + WT.fmt(sh.i, 1) + '</td><td data-f="d">' + WT.fmt(sh.d, 2) +
      '</td><td class="ex" data-f="ext">' + (leg ? (WT.screenExt(geo, sh) >= 0 ? '›' : '‹') : '') + '</td></tr>';
  }
  function renderTable() {
    if (editing && editing.inp.isConnected) { tablePending = true; return; }
    editing = null; tablePending = false;
    const shots = S.hideSplays ? sv.shots.filter(x => x.to) : sv.shots;
    $('#tbody').innerHTML = shots.map(rowHTML).join('');
    $('#empty').style.display = sv.shots.length ? 'none' : '';
    document.body.dataset.font = S.font;
    renderEntry();
    syncUndo();
    if (tblHold) applyHold();
  }
  function renderEntry() {
    $('#enFrom').textContent = sv.cur;
    $('#enExt').textContent = sv.ext >= 0 ? '›' : '‹';
  }
  // „+ riadok“: prázdny riadok na konci tabuľky na ručný zápis
  function openEntry() {
    $('#tentry').classList.add('open'); renderEntry(); scrollTableEnd();
    setTimeout(() => { $('#enTo').focus({ preventScroll: true }); scrollTableEnd(); }, 0);
  }
  // zobraziť koniec tabuľky (nový riadok); pri ručnom zápise aj po otvorení / zatvorení klávesnice
  let tblStick = true;   // bol vidieť koniec tabuľky → ostane vidieť aj po zmene výšky
  // upravovaný riadok ostane na mieste: počas úpravy aj chvíľu po potvrdení (klávesnica sa zatvára),
  // chýbajúce miesto pod koncom tabuľky doplní medzera, ktorá zmizne pri posune hore
  let tblHold = null;
  function tblRowOff(id) {
    const r = id && document.querySelector('#tbody tr[data-id="' + CSS.escape(id) + '"]');
    return r ? r.getBoundingClientRect().top - $('#tblWrap').getBoundingClientRect().top : null;
  }
  function holdRow(id, live) {
    const off = tblRowOff(id);
    tblHold = off == null ? null : { id, off, live, until: live ? 0 : performance.now() + 900 };
    if (tblHold && !live) { const loop = () => { if (tblHold && !tblHold.live && applyHold()) requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  }
  function applyHold() {
    const h = tblHold, w = $('#tblWrap'); if (!h || !w.clientHeight) return false;
    if (!h.live && performance.now() > h.until && !document.body.classList.contains('kb')) { tblHold = null; return false; }   // drží, kým sa klávesnica nezavrie
    const off = tblRowOff(h.id); if (off == null) { tblHold = null; return false; }
    if (Math.abs(off - h.off) < 0.5) return true;
    const sp = $('#tblSpace'), want = Math.max(0, w.scrollTop + off - h.off), max = w.scrollHeight - w.clientHeight;
    if (want > max) sp.style.height = (sp.offsetHeight + Math.ceil(want - max)) + 'px';
    w.scrollTop = want;
    return true;
  }
  function scrollTableEnd() {
    const w = $('#tblWrap');
    tblHold = null; $('#tblSpace').style.height = '0px';
    tblStick = true; w.scrollTop = w.scrollHeight;
    requestAnimationFrame(() => {
      w.scrollTop = w.scrollHeight;
      if (window.scrollY || document.documentElement.scrollTop) window.scrollTo(0, 0);   // Android posúva celú stránku k poľu
    });
  }
  function stickTable() {
    const w = $('#tblWrap');
    const sp = $('#tblSpace');
    // medzera pod koncom sa pri posune hore (a keď už netreba) zmenšuje
    const trimSpace = () => {
      if (tblHold && !tblHold.live && performance.now() > tblHold.until) tblHold = null;
      if (tblHold || !sp.offsetHeight) return;
      const extra = w.scrollTop > 0 ? Math.max(0, w.scrollTop + w.clientHeight - sp.offsetTop) : 0;   // koľko voľného miesta je ešte vidieť
      if (extra < sp.offsetHeight) sp.style.height = Math.floor(extra) + 'px';
    };
    w.addEventListener('scroll', () => {
      if (!w.clientHeight) return;
      if (tblHold && tblHold.live && editing) holdRow(editing.sh.id, true);   // počas úpravy: Chrome ukáže pole, posun prstom
      else trimSpace();
      tblStick = w.scrollTop + w.clientHeight >= w.scrollHeight - 6;
    }, { passive: true });
    // posun prstom ukončí podržanie riadku po potvrdení
    for (const k of ['pointerdown', 'wheel']) w.addEventListener(k, () => { if (tblHold && !tblHold.live) tblHold = null; }, { passive: true });
    if (!window.ResizeObserver) return;
    // klávesnica sa otvorí / zavrie, ukáže sa panel, pribudne riadok: ešte pred vykreslením späť na koniec
    // (pri úprave bunky: keď sa plocha zväčší alebo po potvrdení, riadok ostane na mieste)
    let lastH = w.clientHeight;
    const ro = new ResizeObserver(() => {
      const h = w.clientHeight, shrank = h < lastH; lastH = h;
      if (!h) return;
      // počas úpravy riadok ostane na mieste pri každej zmene výšky (klávesnica sa otvorí, zmení, zavrie)
      // a tabuľka sa neposúva na koniec; keď by pole bolo pod klávesnicou, posunie sa len o toľko, aby bolo vidieť
      if (tblHold && tblHold.live && editing) {
        applyHold();
        if (shrank) editVisible(editing.inp);
        holdRow(editing.sh.id, true);
        return;
      }
      if (tblHold && !tblHold.live && applyHold()) return;
      if (tblStick) w.scrollTop = w.scrollHeight;
      trimSpace();
    });
    ro.observe(w); ro.observe(w.querySelector('table'));
  }

  // ---------------- priama úprava hodnoty v riadku (dvojklik / dlhé podržanie) ----------------
  let editing = null, tablePending = false;
  function applyShotEdit(sh, v) {
    const wasLeg = !!sh.to, old = { from: sh.from, to: sh.to };
    Object.assign(sh, v);
    const used = n => sv.shots.some(x => x.from === n || x.to === n);
    if (!wasLeg && sh.to && sh.from === sv.cur) WT.setCurrent(sv, sh.to);
    else if (old.to && sv.cur === old.to && !used(old.to)) WT.setCurrent(sv, sh.to || sh.from);
    else if (sv.cur === old.from && !used(old.from)) WT.setCurrent(sv, sh.from);
    else if (sv.next === sv.cur || (used(sv.next) && sv.next === old.to)) sv.next = WT.suggestNext(sv, sv.cur);
  }
  function startEdit(td) {
    const tr0 = td.closest('tr'), id0 = tr0 && tr0.dataset.id, f0 = td.dataset.f;
    // presun úpravy do inej bunky: fokus prejde rovno z poľa do poľa (klávesnica sa nezatvorí a neotvorí znova),
    // predchádzajúca hodnota sa zapíše až potom
    let prev = editing;
    if (prev && (f0 === 'ext' || !td.isConnected || !prev.inp.isConnected || prev.inp.closest('td') === td)) { finishEdit(true); prev = null; }
    // ukončená úprava prekreslila tabuľku: tá istá bunka v novej tabuľke (inak by sa upravovala odpojená a úprava by sa zasekla)
    if (!td.isConnected) td = id0 && f0 ? document.querySelector('#tbody tr[data-id="' + CSS.escape(id0) + '"] td[data-f="' + CSS.escape(f0) + '"]') : null;
    if (!td) return;
    const tr = td.closest('tr'), f = td.dataset.f;
    const sh = tr && sv.shots.find(x => x.id === tr.dataset.id);
    if (!sh || !f) { if (prev) finishEdit(true); return; }
    if (f === 'ext') { if (sh.to) { snap('ds'); WT.setScreenExt(sv, sh.id, -WT.screenExt(geo, sh)); changed(); } return; }
    const val = f === 'from' ? sh.from : f === 'to' ? sh.to : f === 'd' ? WT.fmt(sh.d, 3) : f === 'a' ? WT.fmtAz(sh.a) : WT.fmt(sh.i, 2);
    const inp = document.createElement('input');
    inp.className = 'cell'; inp.value = val; inp.autocomplete = 'off';
    inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('enterkeyhint', 'done');
    if (f === 'd' || f === 'a' || f === 'i') inp.inputMode = 'decimal';
    // obsah bunky ostane (skrytý) a drží šírku stĺpca; pole leží nad ním
    td.append(inp); td.classList.add('editing'); placeCellInput(td, inp);
    editing = { sh, f, inp, orig: val };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finishEdit(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); }
    });
    // odchod z bunky ukončí len jej vlastnú úpravu (odstránená bunka môže dostať blur až pri zameraní novej)
    inp.addEventListener('blur', () => { if (editing && editing.inp === inp) finishEdit(true); });
    clearTimeout(editEndT);
    // bez posunu od prehliadača (posúval aj celú stránku); pole sa ukáže len posunom tabuľky
    inp.focus({ preventScroll: true }); inp.select();
    if (prev) closePrev(prev);
    holdRow(sh.id, true);
    setTimeout(() => editVisible(inp), 350);
  }
  // pole aspoň tak široké ako bunka; čísla zarovnané vpravo ako v bunke (presah doľava), názvy vľavo (presah doprava),
  // v rámci šírky tabuľky (bez vodorovného posunu)
  function placeCellInput(td, inp) {
    const w = $('#tblWrap'), W = Math.max(td.clientWidth, inp.offsetWidth), st = td.classList.contains('st');
    const x = td.getBoundingClientRect().left - w.getBoundingClientRect().left + w.scrollLeft;
    let left = st ? 0 : td.clientWidth - W;
    left = Math.max(2 - x, Math.min(left, w.clientWidth - 2 - x - W));
    inp.style.width = W + 'px'; inp.style.left = Math.round(left) + 'px';
  }
  // upravované pole nad klávesnicou a pod hlavičkou: posunie sa len tabuľka, nie stránka
  let editEndT = 0;
  function editVisible(inp) {
    if (!inp || !inp.isConnected || !editing || editing.inp !== inp) return;
    const w = $('#tblWrap'), wr = w.getBoundingClientRect(), r = inp.getBoundingClientRect(), vv = window.visualViewport;
    const head = w.querySelector('thead'), top = Math.max(wr.top + (head ? head.offsetHeight : 0), vv ? vv.offsetTop : 0);
    const bottom = Math.min(wr.bottom, vv ? vv.offsetTop + vv.height : window.innerHeight);
    if (r.bottom > bottom - 4) w.scrollTop += r.bottom - bottom + 8;
    else if (r.top < top + 2) w.scrollTop -= top - r.top + 8;
  }
  // predchádzajúca úprava po presune do inej bunky: zapísať hodnotu a obnoviť jej riadok
  // (celá tabuľka sa prekreslí až po skončení novej úpravy, aby nové pole nezmizlo)
  function closePrev(e) {
    const td = e.inp.closest('td'), tr = td && td.closest('tr');
    applyEdit(e, true);
    if (!tr || !tr.isConnected) return;
    const tmp = document.createElement('tbody'); tmp.innerHTML = rowHTML(e.sh);
    const ntr = tmp.firstElementChild; if (!ntr) return;
    if (editing && tr.contains(editing.inp)) {
      [...tr.children].forEach((c, k) => { if (!c.contains(editing.inp) && ntr.children[k]) c.replaceWith(ntr.children[k].cloneNode(true)); });
      tr.className = ntr.className;
    } else tr.replaceWith(ntr);
  }
  function finishEdit(commit) {
    const e = editing; if (!e) return;
    holdRow(e.sh.id, false);
    editing = null;
    if (!applyEdit(e, commit)) renderTable();
  }
  // hodnotu z poľa zapísať do zámeru; true = zmena (prekreslí sa cez changed)
  function applyEdit(e, commit) {
    const raw = e.inp.value.trim();
    if (commit && raw !== e.orig) {
      try {
        const v = {};
        if (e.f === 'from' || e.f === 'to') {
          if (e.f === 'from' && !raw) throw new Error('Od nesmie byť prázdne');
          if (raw && !validName(raw)) throw new Error('Názov stanice: len písmená bez diakritiky, číslice, bodka, - a _');
          if (raw && raw === (e.f === 'from' ? e.sh.to : e.sh.from)) throw new Error('Od a Do musia byť rôzne');
          v[e.f] = raw;
        } else {
          const x = num(raw);
          if (e.f === 'd' && !(x >= 0)) throw new Error('Dĺžka musí byť číslo ≥ 0');
          if (e.f === 'a' && !(x >= 0 && x <= 360)) throw new Error('Azimut musí byť 0–360°');
          if (e.f === 'i' && !(x >= -90 && x <= 90)) throw new Error('Sklon musí byť −90 až 90°');
          v[e.f] = e.f === 'a' ? WT.norm360(x) : x;
        }
        snap(); applyShotEdit(e.sh, v); changed(true);
        return true;
      } catch (err) { toast(err.message, 'bad'); }
    }
    return false;
  }

  // ---------------- posledný riadok = nové meranie ručne ----------------
  // vyplnený riadok (dĺžka, azimut, sklon) sa pridá sám: Enter / Ďalej / Hotovo, odchod z riadku
  // alebo chvíľa bez písania v číselnom poli; + ostáva na pridanie hneď
  const ENTRY_WAIT = 2000;
  let entryT = 0;
  const entryReady = () => ['#enD', '#enA', '#enI'].every(id => { const v = $(id).value.trim(); return v !== '' && isFinite(num(v)); });
  const entryState = () => $('#enAdd').classList.toggle('ready', entryReady());
  function commitEntry(fromEnter) {
    clearTimeout(entryT);
    const g = id => $(id).value.trim();
    if (!g('#enD') || !g('#enA') || !g('#enI')) { if (fromEnter) toast('Vyplň dĺžku, azimut a sklon'); return false; }
    const to = g('#enTo'), d = num(g('#enD')), a = num(g('#enA')), i = num(g('#enI'));
    try {
      if (to && !validName(to)) throw new Error('Názov stanice: len písmená bez diakritiky, číslice, bodka, - a _');
      if (to && to === sv.cur) throw new Error('Od a Do musia byť rôzne');
      if (!(d >= 0) || !(a >= 0 && a <= 360) || !(i >= -90 && i <= 90)) throw new Error('Skontroluj hodnoty: dĺžka ≥ 0, azimut 0–360°, sklon −90 až 90°');
    } catch (err) { toast(err.message, 'bad'); return false; }
    snap();
    if (to) sv.ext = WT.autoExt(a, sv.ext, S.autoExt);
    const shot = { id: WT.uid(), from: sv.cur, to, d, a: WT.norm360(a), i, ext: sv.ext, t: Date.now(), c: '', manual: true, sp: sv.act.plan, se: sv.act.elev };
    sv.shots.push(shot);
    if (to) WT.setCurrent(sv, to); else sv.next = WT.suggestNext(sv, sv.cur);
    flashId = shot.id;
    for (const id of ['#enTo', '#enD', '#enA', '#enI']) $(id).value = '';
    entryState();
    changed(true); scrollTableEnd();
    toast(to ? 'Ťah ' + shot.from + ' → ' + to : 'Zámer z ' + shot.from, 'ok');
    return true;
  }

  // ---------------- náčrt ----------------
  class SketchView {
    constructor(canvas, proj) {
      this.cv = canvas; this.ctx = canvas.getContext('2d'); this.proj = proj;
      this.v = null; this.ptrs = new Map(); this.tool = 'pan'; this.col = 'black';
      this.stroke = null; this.undo = []; this.redo = []; this.raf = 0; this.W = 1; this.H = 1;
      canvas.addEventListener('pointerdown', e => this.down(e));
      canvas.addEventListener('pointermove', e => this.move(e));
      canvas.addEventListener('pointerup', e => this.up(e));
      canvas.addEventListener('pointercancel', e => this.up(e, true));
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    }
    visible() { return curView === (this.proj === 'plan' ? 'vPlan' : 'vElev'); }
    resize() {
      const r = this.cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      if (r.width < 2 || r.height < 2) return;
      this.W = r.width; this.H = r.height; this.dpr = dpr;
      this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
      this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px';
      if (!this.v) this.fit();
      this.render();
    }
    xy(P) { return WT.projXY(P, this.proj); }
    sx(x) { return this.W / 2 + (x - this.v.cx) * this.v.s; }
    sy(y) { return this.H / 2 - (y - this.v.cy) * this.v.s; }
    toModel(px, py) { return [this.v.cx + (px - this.W / 2) / this.v.s, this.v.cy - (py - this.H / 2) / this.v.s]; }
    fit() {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const see = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
      if (geo) {
        for (const [, P] of geo.pos) { const q = this.xy(P); see(q[0], q[1]); }
        for (const sg of geo.segs) { const c = sg[this.proj === 'plan' ? 'p' : 'e']; see(c[2], c[3]); }
        for (const st of sv.sketch[this.proj]) { const a = WT.strokeAbs(st, geo, this.proj); for (let k = 0; k < a.length; k += 2) see(a[k], a[k + 1]); }
      }
      if (!isFinite(x0)) { x0 = y0 = -5; x1 = y1 = 5; }
      const w = Math.max(x1 - x0, 4), h = Math.max(y1 - y0, 4);
      const s = Math.min((this.W - 40) / w, (this.H - 40) / h);
      this.v = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.max(2, Math.min(400, s)) };
      this.requestRender();
    }
    // na aktuálnu stanicu, priblíženie ostane
    center() {
      const P = geo && geo.pos.get(sv.cur);
      if (!P || !this.v) return this.fit();
      const q = this.xy(P);
      this.v.cx = q[0]; this.v.cy = q[1];
      this.requestRender();
    }
    follow() {
      if (!this.v || !geo) return;
      const P = geo.pos.get(sv.cur); if (!P) return;
      const q = this.xy(P), x = this.sx(q[0]), y = this.sy(q[1]), m = 50;
      if (x < m || y < m || x > this.W - m || y > this.H - m) { this.v.cx = q[0]; this.v.cy = q[1]; }
      this.requestRender();
    }
    zoomAt(px, py, f) {
      const before = this.toModel(px, py);
      this.v.s = Math.max(0.5, Math.min(800, this.v.s * f));
      const after = this.toModel(px, py);
      this.v.cx += before[0] - after[0]; this.v.cy += before[1] - after[1];
      this.requestRender();
    }
    requestRender() { if (this.raf || !this.visible()) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); }
    render() {
      if (!this.v || !this.visible()) return;
      const c = this.ctx, dpr = this.dpr || 1, W = this.W, H = this.H, s = this.v.s;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, W, H);
      // mriežka: vždy 1 m (pri veľkom oddialení slabne, pod 3 px na meter sa nekreslí)
      const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
      if (s >= 3) {
        const [mx0, my1] = this.toModel(0, 0), [mx1, my0] = this.toModel(W, H);
        c.globalAlpha = s < 10 ? (s - 3) / 7 : 1;
        c.lineWidth = 1; c.strokeStyle = '#e6e1d3'; c.beginPath();
        for (let x = Math.floor(mx0); x <= mx1; x += 1) { const X = Math.round(this.sx(x)) + 0.5; c.moveTo(X, 0); c.lineTo(X, H); }
        for (let y = Math.floor(my0); y <= my1; y += 1) { const Y = Math.round(this.sy(y)) + 0.5; c.moveTo(0, Y); c.lineTo(W, Y); }
        c.stroke(); c.globalAlpha = 1;
      }
      if (!geo) return;
      const key = this.proj === 'plan' ? 'p' : 'e';
      // scrapy: čo nepatrí do aktívneho scrapu, sa výrazne zošedne
      const sc = this.scrapInfo();
      const segOn = sg => !sc.many || sc.shots.has(sg.id);
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const active of [false, true]) {
        if (!active && !sc.many) continue;
        c.globalAlpha = active ? 1 : 0.16;
        if (S.sketchSplays) {   // zámery
          c.strokeStyle = '#9fb0bc'; c.lineWidth = 1; c.beginPath();
          for (const sg of geo.segs) if (sg.kind === 'splay' && segOn(sg) === active) { const q = sg[key]; c.moveTo(this.sx(q[0]), this.sy(q[1])); c.lineTo(this.sx(q[2]), this.sy(q[3])); }
          c.stroke();
        }
        for (const st of sv.sketch[this.proj]) if ((!sc.many || WT.strokeScrap(sv, st, this.proj) === sc.id) === active) this.drawStroke(WT.strokeAbs(st, geo, this.proj), st.col, st.w);
        if (active && sel && sel.t === 'sh') {   // vybraný riadok tabuľky (podklad)
          const sg = geo.segs.find(x => x.id === sel.id);
          if (sg) { const q = sg[key]; c.strokeStyle = 'rgba(2,136,209,.28)'; c.lineWidth = 9; c.beginPath(); c.moveTo(this.sx(q[0]), this.sy(q[1])); c.lineTo(this.sx(q[2]), this.sy(q[3])); c.stroke(); }
        }
        c.strokeStyle = '#b3261e'; c.lineWidth = 2.2; c.beginPath();   // ťahy
        for (const sg of geo.segs) if (sg.kind === 'leg' && segOn(sg) === active) { const q = sg[key]; c.moveTo(this.sx(q[0]), this.sy(q[1])); c.lineTo(this.sx(q[2]), this.sy(q[3])); }
        c.stroke();
      }
      c.globalAlpha = 1;
      if (this.stroke) this.drawStroke(this.stroke.pts, this.col, S.pen);
      // vybraný riadok tabuľky farebne nad ťahmi
      if (sel && sel.t === 'sh') {
        const sg = geo.segs.find(x => x.id === sel.id);
        if (sg) { const q = sg[key]; c.strokeStyle = '#0288d1'; c.lineWidth = sg.kind === 'leg' ? 3.4 : 2.2; c.beginPath(); c.moveTo(this.sx(q[0]), this.sy(q[1])); c.lineTo(this.sx(q[2]), this.sy(q[3])); c.stroke(); }
      }
      // stanice
      const showLabels = S.labels && s >= 6;
      c.font = '600 12px system-ui, sans-serif'; c.textBaseline = 'middle';
      for (const [name, P] of geo.pos) {
        const q = this.xy(P), X = this.sx(q[0]), Y = this.sy(q[1]);
        if (X < -40 || Y < -40 || X > W + 40 || Y > H + 40) continue;
        const isCur = name === sv.cur;
        c.globalAlpha = sc.many && !sc.st.has(name) ? 0.2 : 1;
        if (sel && sel.t === 'st' && sel.name === name) {
          c.fillStyle = 'rgba(2,136,209,.16)'; c.strokeStyle = 'rgba(2,136,209,.55)'; c.lineWidth = 1.5;
          c.beginPath(); c.arc(X, Y, 14, 0, Math.PI * 2); c.fill(); c.stroke();
        }
        c.fillStyle = isCur ? '#0277bd' : '#b3261e';
        // v rozvinutom reze krúžok s malou dierkou (iný ako v pôdoryse)
        const rr = isCur ? 4.5 : 3, el = this.proj !== 'plan';
        c.beginPath(); c.arc(X, Y, el ? rr + 0.7 : rr, 0, Math.PI * 2); c.fill();
        if (el) { c.fillStyle = '#fbfaf5'; c.beginPath(); c.arc(X, Y, (rr + 0.7) * 0.4, 0, Math.PI * 2); c.fill(); }   // dierka farby papiera (aj nad ťahom)
        if (isCur) { c.strokeStyle = '#0277bd'; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, 10, 0, Math.PI * 2); c.stroke(); }
        if (showLabels || isCur) {
          c.lineWidth = 3; c.strokeStyle = 'rgba(251,250,245,.9)'; c.strokeText(name, X + 7, Y - 9);
          c.fillStyle = isCur ? '#01579b' : '#5d4037'; c.fillText(name, X + 7, Y - 9);
        }
      }
      c.globalAlpha = 1;
      this.drawSections(c);
      this.drawNotes(c, W, H, sc);
      // popis scrapu vpravo hore (vľavo sú tlačidlá späť, tam, rez a foto): v reze nad nápisom rozvinutý rez, v pôdoryse vedľa severky
      if (sc.many) {
        const list = sv.scraps[this.proj], k = list.findIndex(x => x.id === sc.id);
        c.font = '600 11px system-ui, sans-serif'; c.fillStyle = '#455a64'; c.textAlign = 'right';
        c.fillText('scrap ' + list[k].name + ' · ' + (k + 1) + '. zhora z ' + list.length, this.proj === 'plan' ? W - 44 : W - 10, this.proj === 'plan' ? 18 : 14);
        c.textAlign = 'left';
      }
      if (!geo.pos.size) {
        c.fillStyle = '#7b8a97'; c.font = '14px system-ui, sans-serif'; c.textAlign = 'center';
        c.fillText('Zatiaľ žiadne zámery', W / 2, H / 2); c.textAlign = 'left';
      }
      // mierka a sever
      const bar = steps.find(x => x * s >= 60) || 1000, bw = bar * s;
      c.fillStyle = '#37474f'; c.fillRect(12, H - 18, bw, 4);
      c.font = '12px system-ui, sans-serif'; c.fillText(bar + ' m', 12, H - 28);
      if (this.proj === 'plan') {
        c.save(); c.translate(W - 22, 28); c.fillStyle = '#37474f';
        c.beginPath(); c.moveTo(0, -12); c.lineTo(5.5, 6); c.lineTo(0, 2.5); c.lineTo(-5.5, 6); c.closePath(); c.fill();
        c.font = '700 10px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('S', 0, 16); c.restore(); c.textAlign = 'left';
      } else {
        c.fillStyle = '#607d8b'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'right';
        c.fillText('rozvinutý rez', W - 10, sc.many ? 30 : 18); c.textAlign = 'left';
      }
    }
    scrapInfo() {
      const list = sv.scraps[this.proj], id = sv.act[this.proj];
      if (list.length < 2) return { many: false, id };
      return { many: true, id, shots: new Set(sv.shots.filter(x => WT.shotScrap(sv, x, this.proj) === id).map(x => x.id)), st: WT.scrapStations(sv, this.proj, id) };
    }
    drawStroke(a, col, w) {
      const c = this.ctx;
      c.strokeStyle = c.fillStyle = PEN[col] || '#141414';
      c.lineWidth = (w || 2) * PEN_K * penZoom(this.v.s);
      if (a.length === 2) { c.beginPath(); c.arc(this.sx(a[0]), this.sy(a[1]), c.lineWidth * 0.9, 0, Math.PI * 2); c.fill(); return; }
      c.beginPath(); c.moveTo(this.sx(a[0]), this.sy(a[1]));
      for (let k = 2; k < a.length; k += 2) c.lineTo(this.sx(a[k]), this.sy(a[k + 1]));
      c.stroke();
    }
    pt(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    // ikonka foto+ (fotoaparát s plusom) bez rámika, pod ňou prvých 10 znakov popisu;
    // veľkosť najviac 22 px, no nikdy nie väčšia ako 1 m v náčrte (pri bode 15 px a 0,7 m)
    noteSize(n) { return n.proj === this.proj ? Math.min(22, 1.0 * this.v.s) : Math.min(15, 0.7 * this.v.s); }
    noteIcon(c, X, Y, size, hasPh) {
      const k = size / 22;
      c.save(); c.translate(X, Y); c.scale(k, k); c.translate(-12.4, -11.8);
      c.lineJoin = 'round'; c.lineCap = 'round';
      const glyph = () => {
        c.beginPath(); c.moveTo(14.5, 6.5); c.lineTo(13.2, 6.5); c.lineTo(11.8, 4.5); c.lineTo(7.2, 4.5); c.lineTo(5.8, 6.5); c.lineTo(4, 6.5);
        c.quadraticCurveTo(2.5, 6.5, 2.5, 8); c.lineTo(2.5, 17.5); c.quadraticCurveTo(2.5, 19, 4, 19); c.lineTo(17, 19); c.quadraticCurveTo(18.5, 19, 18.5, 17.5); c.lineTo(18.5, 13);
        c.moveTo(13.8, 12.5); c.arc(10.5, 12.5, 3.3, 0, Math.PI * 2);
        c.moveTo(19, 3); c.lineTo(19, 9.5); c.moveTo(15.75, 6.25); c.lineTo(22.25, 6.25);
      };
      glyph(); c.strokeStyle = 'rgba(251,250,245,.92)'; c.lineWidth = 4.4; c.stroke();   // svetlý okraj kvôli čiaram pod ikonkou
      glyph(); c.strokeStyle = hasPh ? '#1565c0' : '#455a64'; c.lineWidth = 1.8; c.stroke();
      c.restore();
    }
    drawNotes(c, W, H, sc) {
      if (!sv.notes || !sv.notes.length) return;
      c.textBaseline = 'top'; c.textAlign = 'center';
      for (const n of sv.notes) {
        let X, Y;
        const size = this.noteSize(n);
        if (n.proj === this.proj) [X, Y] = this.noteXY(n);
        else if (n.st && geo.pos.has(n.st)) { const q = this.xy(geo.pos.get(n.st)); X = this.sx(q[0]) - size * 0.75; Y = this.sy(q[1]) - size * 0.75; }
        else continue;
        if (X < -60 || Y < -40 || X > W + 60 || Y > H + 40 || size < 2) continue;
        c.globalAlpha = n.proj && sc.many && n.sc && n.sc !== sc.id ? 0.35 : 1;
        this.noteIcon(c, X, Y, size, n.photos.length > 0);
        if (n.photos.length > 1 && size >= 14) {
          const br = size * 0.27;
          c.fillStyle = '#1565c0'; c.beginPath(); c.arc(X + size * 0.5, Y - size * 0.45, br, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#fff'; c.font = '700 ' + Math.round(br * 1.35) + 'px system-ui, sans-serif'; c.textBaseline = 'middle';
          c.fillText(String(n.photos.length), X + size * 0.5, Y - size * 0.45 + 0.5); c.textBaseline = 'top';
        }
        const txt = n.text.trim().replace(/\s+/g, ' '), fs = Math.min(11, size * 0.5);
        if (n.proj === this.proj && txt && fs >= 5) {
          const ln = txt.length > 10 ? txt.slice(0, 10) + '…' : txt;
          c.font = '600 ' + fs.toFixed(1) + 'px system-ui, sans-serif';
          c.lineWidth = Math.max(2, fs * 0.28); c.strokeStyle = 'rgba(251,250,245,.92)'; c.strokeText(ln, X, Y + size / 2 + 2);
          c.fillStyle = '#0d47a1'; c.fillText(ln, X, Y + size / 2 + 2);
        }
      }
      c.globalAlpha = 1; c.textAlign = 'left'; c.textBaseline = 'middle';
    }
    down(e) {
      e.preventDefault();
      this.cv.setPointerCapture(e.pointerId);
      const p = this.pt(e);
      this.ptrs.set(e.pointerId, p);
      if (this.ptrs.size === 1) {
        this.tap = { x: p.x, y: p.y, t: performance.now(), moved: false };
        this.blocked = false;
        clearTimeout(this.lpT);
        if (this.tool !== 'erase' && this.tool !== 'xsec') this.lpT = setTimeout(() => this.longPress(), 550);
        if (this.tool === 'pen') this.stroke = { pts: this.toModel(p.x, p.y), last: p, t: performance.now(), len: 0 };
        else if (this.tool === 'erase') { this.eraseSnap = sv.sketch[this.proj].slice(); this.eraseAt(p); }
        this.panLast = p;
      } else if (this.ptrs.size === 2) {
        clearTimeout(this.lpT);
        if (this.stroke) { if (this.stroke.len > 60 && performance.now() - this.stroke.t > 400) this.commitStroke(); this.stroke = null; }
        const [a, b] = [...this.ptrs.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        this.blocked = true;
        this.requestRender();
      }
    }
    move(e) {
      if (!this.ptrs.has(e.pointerId)) return;
      const p = this.pt(e), prev = this.ptrs.get(e.pointerId);
      this.ptrs.set(e.pointerId, p);
      if (this.tap && Math.hypot(p.x - this.tap.x, p.y - this.tap.y) > 8) { this.tap.moved = true; clearTimeout(this.lpT); }
      if (this.ptrs.size >= 2 && this.pinch) {
        const [a, b] = [...this.ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.v.cx -= (m.x - this.pinch.m.x) / this.v.s; this.v.cy += (m.y - this.pinch.m.y) / this.v.s;
        this.zoomAt(m.x, m.y, d / this.pinch.d);
        this.pinch = { d, m };
        return;
      }
      if (this.blocked) return;
      if (this.tool === 'pen' && this.stroke) {
        const st = this.stroke, dd = Math.hypot(p.x - st.last.x, p.y - st.last.y);
        if (dd < 2.5) return;
        const q = this.toModel(p.x, p.y);
        st.pts.push(q[0], q[1]); st.len += dd;
        const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        c.strokeStyle = PEN[this.col]; c.lineCap = 'round';
        c.lineWidth = S.pen * PEN_K * penZoom(this.v.s);
        c.beginPath(); c.moveTo(st.last.x, st.last.y); c.lineTo(p.x, p.y); c.stroke();
        st.last = p;
      } else if (this.tool === 'erase') this.eraseAt(p);
      else { this.v.cx -= (p.x - prev.x) / this.v.s; this.v.cy += (p.y - prev.y) / this.v.s; this.requestRender(); }
    }
    up(e, cancel) {
      if (!this.ptrs.has(e.pointerId)) return;
      this.ptrs.delete(e.pointerId);
      if (this.ptrs.size < 2) this.pinch = null;
      if (this.ptrs.size) return;
      clearTimeout(this.lpT);
      const tap = !cancel && this.tap && !this.tap.moved && !this.blocked && performance.now() - this.tap.t < 350;
      if (this.tool === 'xsec' && tap && this.xs) {   // priečny rez: 2 ťuky cez chodbu + miesto (pri bode len miesto)
        const xs = this.xs; xs.taps.push(this.toModel(this.tap.x, this.tap.y)); this.tap = null;
        if (!xs.st && xs.taps.length === 2) toast('Ťukni, kam umiestniť rez');
        if (xs.taps.length >= (xs.st ? 1 : 3)) {
          const q = xs.taps, o = xs.st ? { st: xs.st, at: q[0] } : { cut: [q[0][0], q[0][1], q[1][0], q[1][1]], at: q[2] };
          o.sc = sv.act && sv.act[this.proj];
          const sec = WT.makeSection(geo, this.proj, o, sv);
          (sv.sections || (sv.sections = [])).push(sec);
          this.xs = null; this.tool = this.prevTool || 'pan'; syncTools(); changed(true);
          toast('Rez ' + WT.sectionName(sec) + ' – obrys dokresli perom', 'ok');
        } else this.requestRender();
        return;
      }
      const note = tap && this.tool !== 'erase' ? this.noteAt(this.tap) : null;
      if (note) { this.stroke = null; this.tap = null; this.requestRender(); noteDialog(note, false); return; }
      const xsHit = tap && this.tool !== 'erase' ? this.sectionAt(this.tap) : null;
      if (xsHit) { this.stroke = null; this.tap = null; this.requestRender(); sectionMenu(xsHit, this); return; }
      if (this.tool === 'note' && tap) {   // nástroj foto+: ťuk na bod alebo na miesto
        const st = this.stationAt(this.tap), q = this.toModel(this.tap.x, this.tap.y);
        this.tool = this.prevTool || 'pan'; syncTools(); this.tap = null; this.requestRender();
        if (st) { select({ t: 'st', name: st }); stationNote(st); } else mapNote(this.proj, q);
        return;
      }
      let hit = tap && this.tool !== 'erase' ? this.stationAt(this.tap) : null, faded = false;
      if (hit) {
        this.stroke = null;
        const sc = this.scrapInfo();
        if (sc.many && !sc.st.has(hit)) { toast('Bod ' + hit + ' je v inom scrape – podrž ho dlhšie a scrap sa prepne'); hit = null; faded = true; }
      }
      else if (this.stroke && !cancel && !this.blocked) this.commitStroke();
      this.stroke = null;
      if (this.tool === 'erase' && this.eraseSnap) {
        if (this.eraseSnap.length !== sv.sketch[this.proj].length) { this.pushUndo(this.eraseSnap); changed(); }
        this.eraseSnap = null;
      }
      this.tap = null; this.blocked = false;
      this.requestRender();
      if (hit) { select({ t: 'st', name: hit }); stationMenu(hit, null, this.proj); }
      else if (tap && sel && !faded) select(null);
    }
    // dlhé podržanie na bode: prepne na jeho scrap a otvorí menu bodu
    longPress() {
      if (!this.tap || this.tap.moved || this.ptrs.size !== 1 || this.blocked) return;
      const hit = this.stationAt(this.tap);
      if (!hit) {   // plocha: nová poznámka / foto na mieste (natívne podržanie telefónu je vypnuté)
        if (this.noteAt(this.tap)) return;
        this.stroke = null; this.blocked = true; vib(30);
        const q = this.toModel(this.tap.x, this.tap.y);
        if (this.tool === 'note') { this.tool = this.prevTool || 'pan'; syncTools(); }
        this.requestRender();
        mapNote(this.proj, q);
        return;
      }
      this.stroke = null; this.blocked = true; vib(30);
      const sw = WT.activateFor(sv, hit, [this.proj]);
      sel = { t: 'st', name: hit };
      if (sw) { changed(); const a = sv.scraps[this.proj].find(x => x.id === sv.act[this.proj]); toast('Aktívny scrap ' + a.name); }
      else { applySel(); this.requestRender(); }
      stationMenu(hit, null, this.proj);
    }
    commitStroke() {
      const st = this.stroke; if (!st || st.pts.length < 2) return;
      if (st.pts.length === 2 && performance.now() - st.t < 120) return; // náhodný dotyk
      this.pushUndo(sv.sketch[this.proj].slice());
      sv.sketch[this.proj].push(WT.makeStroke(st.pts.map(v => +v.toFixed(3)), this.col, geo, this.proj, S.pen !== 2 ? S.pen : undefined, sv.act[this.proj]));
      this.stroke = null;
      changed();
    }
    pushUndo(snap) { this.undo.push(snap); if (this.undo.length > 60) this.undo.shift(); histPush({ k: this.proj }); }
    doUndo() {
      if (!this.undo.length) return false;
      this.redo.push(sv.sketch[this.proj]); sv.sketch[this.proj] = this.undo.pop(); changed(); return true;
    }
    doRedo() {
      if (!this.redo.length) return false;
      this.undo.push(sv.sketch[this.proj]); sv.sketch[this.proj] = this.redo.pop(); changed(); return true;
    }
    eraseAt(p) {
      const list = sv.sketch[this.proj], r = 14;
      const keep = list.filter(st => {
        const a = WT.strokeAbs(st, geo, this.proj);
        for (let k = 0; k < a.length; k += 2) {
          const x1 = this.sx(a[k]), y1 = this.sy(a[k + 1]);
          if (k + 2 >= a.length) { if (Math.hypot(p.x - x1, p.y - y1) < r) return false; continue; }
          const x2 = this.sx(a[k + 2]), y2 = this.sy(a[k + 3]);
          const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
          const t = L ? Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / L)) : 0;
          if (Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy)) < r) return false;
        }
        return true;
      });
      if (keep.length !== list.length) { sv.sketch[this.proj] = keep; this.requestRender(); }
    }
    noteXY(n) { const a = WT.strokeAbs(n, geo, this.proj); return [this.sx(a[0]), this.sy(a[1])]; }
    sectionLetter(sec) { return WT.sectionName(sec); }
    sectionAt(p) {
      let best = null, bd = 18;
      for (const sec of sv.sections || []) {
        if (sec.proj !== this.proj) continue;
        const a = WT.strokeAbs(sec.at, geo, this.proj), d = Math.hypot(this.sx(a[0]) - p.x, this.sy(a[1]) - p.y);
        if (d < bd) { bd = d; best = sec; }
      }
      return best;
    }
    // priečne rezy: prerušovaná čiara rezu s písmenom na koncoch; na mieste rezu rozsah (čiarky), bod a zámery
    drawSections(c) {
      const halo = (txt, x, y, col) => { c.lineWidth = 3; c.strokeStyle = 'rgba(251,250,245,.92)'; c.strokeText(txt, x, y); c.fillStyle = col; c.fillText(txt, x, y); };
      c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 12px system-ui, sans-serif';
      for (const sec of sv.sections || []) {
        if (sec.proj !== this.proj) continue;
        const g = WT.sectionGuide(sv, geo, sec); if (!g) continue;
        const Lt = this.sectionLetter(sec), P = WT.strokeAbs(sec.at, geo, this.proj), k = this.v.s;
        const x1 = this.sx(g.line[0]), y1 = this.sy(g.line[1]), x2 = this.sx(g.line[2]), y2 = this.sy(g.line[3]);
        const ul = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / ul, uy = (y2 - y1) / ul;
        c.strokeStyle = '#6d4c41'; c.lineWidth = 1.6; c.setLineDash([6, 4]);
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.setLineDash([]);
        c.textAlign = ux < -0.3 ? 'left' : ux > 0.3 ? 'right' : 'center';
        halo(Lt, x1 - ux * 8, y1 - uy * 10, '#6d4c41'); c.textAlign = 'center';   // len na strane prvého ťuku
        const X = this.sx(P[0]), Y = this.sy(P[1]), tk = Math.max(5, 0.35 * k);
        c.strokeStyle = '#90a4ae'; c.lineWidth = 1.2;
        for (const [h, v] of g.splays) { c.beginPath(); c.moveTo(X, Y); c.lineTo(X + h * k, Y - v * k); c.stroke(); }
        if (g.marks.length === 2) {
          c.strokeStyle = '#78909c'; c.lineWidth = 1; c.setLineDash([3, 3]);
          c.beginPath(); c.moveTo(X + g.marks[0][0] * k, Y - g.marks[0][1] * k); c.lineTo(X + g.marks[1][0] * k, Y - g.marks[1][1] * k); c.stroke(); c.setLineDash([]);
        }
        c.strokeStyle = '#263238'; c.lineWidth = 2.4; c.lineCap = 'round';
        for (const [h, v] of g.marks) {
          const mx = X + h * k, my = Y - v * k; c.beginPath();
          if (this.proj === 'plan') { c.moveTo(mx, my - tk); c.lineTo(mx, my + tk); } else { c.moveTo(mx - tk, my); c.lineTo(mx + tk, my); }
          c.stroke();
        }
        if (g.stn) {
          c.fillStyle = '#b3261e'; c.beginPath(); c.arc(X, Y, 3, 0, Math.PI * 2); c.fill();
          c.textAlign = 'left'; c.font = '600 11px system-ui, sans-serif'; halo(g.stn, X + 6, Y + 9, '#5d4037'); c.textAlign = 'center';
        } else { c.strokeStyle = '#6d4c41'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(X - 4, Y); c.lineTo(X + 4, Y); c.moveTo(X, Y - 4); c.lineTo(X, Y + 4); c.stroke(); }
        // meno v schéme na strane prvého ťuku: za krajnou značkou rozsahu (v pôdoryse vľavo, v reze hore/dole)
        c.font = '700 12px system-ui, sans-serif';
        const sd = g.side, ext = g.marks.concat(g.splays).concat([[0, 0]]);
        if (sd[0]) { const h = Math.min(...ext.map(m => m[0])); c.textAlign = 'right'; halo(Lt, X + h * k - 8, Y, '#6d4c41'); }
        else { const vv = sd[1] > 0 ? Math.max(...ext.map(m => m[1])) : Math.min(...ext.map(m => m[1])); halo(Lt, X, Y - vv * k - sd[1] * 12, '#6d4c41'); }
        c.textAlign = 'center';
      }
      // rozpracovaný rez: ťuky a čiara medzi prvými dvoma
      if (this.tool === 'xsec' && this.xs && this.xs.taps.length) {
        const q = this.xs.taps.map(p => [this.sx(p[0]), this.sy(p[1])]);
        c.strokeStyle = '#ef6c00'; c.fillStyle = '#ef6c00'; c.lineWidth = 2;
        if (q.length >= 2 && !this.xs.st) { c.setLineDash([6, 4]); c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(q[1][0], q[1][1]); c.stroke(); c.setLineDash([]); }
        for (const p of q) { c.beginPath(); c.arc(p[0], p[1], 4, 0, Math.PI * 2); c.fill(); }
      }
      c.restore();
    }
    noteAt(p) {
      if (!geo || !sv.notes) return null;
      let best = null, bd = Infinity;
      for (const n of sv.notes) {
        if (n.proj !== this.proj) continue;
        const [X, Y] = this.noteXY(n), d = Math.hypot(X - p.x, Y - p.y);
        if (d < Math.max(12, this.noteSize(n) / 2 + 6) && d < bd) { bd = d; best = n; }
      }
      return best;
    }
    stationAt(p) {
      if (!geo) return null;
      let best = null, bd = 26;
      for (const [name, P] of geo.pos) { const q = this.xy(P), d = Math.hypot(this.sx(q[0]) - p.x, this.sy(q[1]) - p.y); if (d < bd) { bd = d; best = name; } }
      return best;
    }
  }

  // ============================== dialógy ==============================
  const mbtn = (id, main, sub, o) => '<button class="mbtn' + (o && o.on ? ' on' : '') + (o && o.bad ? ' bad' : '') + '" data-a="' + id + '"' + (o && o.dis ? ' disabled' : '') +
    '><b>' + esc(main) + '</b><small>' + esc(sub) + '</small></button>';
  const extToast = (dir, all, n, leg) => {
    const w = dir > 0 ? 'vpravo ›' : '‹ vľavo';
    if (!all) toast('Ťah ' + leg.from + ' – ' + leg.to + ' rozvinutý ' + w);
    else toast('Odtiaľ ' + n + (n === 1 ? ' ťah rozvinutý ' : n < 5 ? ' ťahy rozvinuté ' : ' ťahov rozvinutých ') + w);
  };
  // ---------------- priečne rezy ----------------
  function sectionMenu(sec, v) {
    const g = WT.sectionGuide(sv, geo, sec), Lt = v.sectionLetter(sec);
    const w = g && g.marks.length === 2 ? Math.hypot(g.marks[1][0] - g.marks[0][0], g.marks[1][1] - g.marks[0][1]) : null;
    const info = (sec.st ? 'Rez bodu ' + sec.st + ' kolmo na chodbu.' : 'Rez cez mapu' + (g && g.stn ? ' pri bode ' + g.stn : '') + '.') +
      (w != null ? ' ' + (sec.proj === 'plan' ? 'Šírka' : 'Výška') + ' podľa náčrtu ' + WT.fmt(w, 2) + ' m.' : ' Čiara rezu nepretína čiary náčrtu.') +
      (g && g.stn ? ' Zámery do 1,5 m od roviny rezu: ' + g.splays.length + '.' : '');
    modal('Rez ' + Lt, '<p>' + esc(info) + '</p><p class="muted">Obrys rezu dokresli perom okolo značiek na mieste rezu.</p>', [
      { label: 'Vymazať', cls: 'bad', onClick: () => { sv.sections = sv.sections.filter(x => x !== sec); changed(true); } },
      { label: 'Zavrieť', cls: 'pri' }
    ], { sub: sec.proj === 'plan' ? 'pôdorys' : 'rozvinutý rez' });
  }
  function stationSection(name, proj) {
    proj = proj || 'plan';
    const id = proj === 'plan' ? 'vPlan' : 'vElev', v = proj === 'plan' ? planView : elevView;
    if (curView !== id) showView(id);
    if (v.tool !== 'xsec' && v.tool !== 'note') v.prevTool = v.tool;
    v.tool = 'xsec'; v.xs = { taps: [], st: name }; syncTools(); v.requestRender();
    toast('Ťukni, kam umiestniť rez bodu ' + name);
  }

  // ---------------- poznámky a fotky ----------------
  // k bodu (popis do .th) alebo na miesto v náčrte (do .th2 ako remark a photo); fotka v plnej veľkosti v úložisku appky
  const phUrls = new Map();
  async function photoUrl(id) {
    if (phUrls.has(id)) return phUrls.get(id);
    const r = await DB.getPhoto(id).catch(() => null);
    const u = r && r.blob ? URL.createObjectURL(r.blob) : '';
    if (u) phUrls.set(id, u);
    return u;
  }
  function showPhoto(url) {
    if (!url) return;
    const v = document.createElement('div');
    v.className = 'phview'; v.innerHTML = '<img alt=""><button class="x" aria-label="Zavrieť">✕</button>';
    v.querySelector('img').src = url;
    v.onclick = () => v.remove();
    document.body.append(v);
  }
  function pickImages(camera) {
    return new Promise(res => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*';
      if (camera) inp.setAttribute('capture', 'environment'); else inp.multiple = true;
      inp.onchange = () => res([...inp.files]);
      inp.click();
    });
  }
  function stationNote(name) {
    const n = (sv.notes || []).find(x => x.st === name);
    noteDialog(n || { id: WT.uid(), st: name, text: '', photos: [] }, !n);
  }
  function mapNote(proj, q) {
    noteDialog(WT.makeNote(q, proj, geo, sv.act && sv.act[proj]), true);
  }
  function noteDialog(n, isNew) {
    const photos = (n.photos || []).map(x => Object.assign({}, x)), audio = (n.audio || []).map(x => Object.assign({}, x)), added = new Map();
    let rec = null;   // prebiehajúce nahrávanie { mr, chunks, t0, timer, stream }
    const where = n.st ? 'k bodu ' + n.st : 'pri bode ' + (WT.noteStation(n, geo) || '–') + (n.proj === 'plan' ? ' · pôdorys' : ' · rez');
    const body = '<label>Popis<textarea id="nText" rows="3" placeholder="napr. sintre, pokračovanie, prievan…"></textarea></label>' +
      '<div class="phs" id="nPh"></div><div class="aus" id="nAu"></div>' +
      '<div class="grid3"><button class="btn" id="nCam">' + ICON.photo + ' Odfotiť</button><button class="btn" id="nGal">Galéria</button><button class="btn" id="nRec">' + ICON.mic + ' Nahrať</button></div>';
    const btns = [];
    if (!isNew) btns.push({ label: 'Vymazať', cls: 'bad', onClick: async () => {
      const nm = photos.length + audio.length;
      if (!(await confirmBox('Vymazať poznámku' + (nm ? ' aj s ' + (photos.length ? photos.length + (photos.length === 1 ? ' fotkou' : ' fotkami') : '') + (photos.length && audio.length ? ' a ' : '') + (audio.length ? audio.length + (audio.length === 1 ? ' nahrávkou' : ' nahrávkami') : '') : '') + '?', 'Vymazať'))) return false;
      sv.notes = sv.notes.filter(x => x !== n);
      for (const ph of (n.photos || []).concat(n.audio || [])) DB.delPhoto(ph.id).catch(() => {});
      changed(true);
    } });
    btns.push({ label: 'Zrušiť' }, { label: 'Uložiť', cls: 'pri', onClick: async el => {
      if (rec) await stopRec();
      const text = el.querySelector('#nText').value.replace(/\s+$/, '');
      for (const ph of photos.concat(audio)) if (added.has(ph.id)) await DB.putPhoto({ id: ph.id, sid: sv.id, blob: added.get(ph.id), type: ph.type, t: Date.now() });
      const gone = (n.photos || []).concat(n.audio || []).filter(x => !photos.some(y => y.id === x.id) && !audio.some(y => y.id === x.id));
      if (!text.trim() && !photos.length && !audio.length) { if (!isNew) sv.notes = sv.notes.filter(x => x !== n); }
      else {
        n.text = text; n.photos = photos; n.audio = audio; n.t = n.t || Date.now();
        if (isNew) sv.notes.push(n);
      }
      for (const ph of gone) DB.delPhoto(ph.id).catch(() => {});
      if (photos.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      changed(true);
    } });
    const m = modal('Poznámka a foto', body, btns, { sub: where, onClose: () => { if (rec) { const r = rec; rec = null; clearInterval(r.timer); try { r.mr.onstop = null; r.mr.stop(); } catch (e) { /* */ } r.stream.getTracks().forEach(x => x.stop()); } } });
    const el = m.el, ta = el.querySelector('#nText');
    ta.value = n.text || '';
    const draw = async () => {
      const box = el.querySelector('#nPh');
      box.innerHTML = photos.map((ph, i) => '<div class="ph" data-i="' + i + '"><img alt=""><button class="rm" data-rm="' + i + '" aria-label="Odobrať">✕</button></div>').join('');
      for (const [i, ph] of photos.entries()) {
        const u = added.has(ph.id) ? (ph.url || (ph.url = URL.createObjectURL(added.get(ph.id)))) : await photoUrl(ph.id);
        const im = box.querySelector('[data-i="' + i + '"] img'); if (im) im.src = u;
      }
    };
    el.querySelector('#nPh').addEventListener('click', e => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { photos.splice(+rm.dataset.rm, 1); draw(); return; }
      const im = e.target.closest('.ph img'); if (im) showPhoto(im.src);
    });
    const add = async camera => {
      for (const f of await pickImages(camera)) {
        const id = WT.uid(); added.set(id, f);
        photos.push({ id, type: f.type || 'image/jpeg' });
      }
      draw();
    };
    el.querySelector('#nCam').onclick = () => add(true);
    el.querySelector('#nGal').onclick = () => add(false);
    // diktafón: nahrávka sa uloží spolu s poznámkou (do Therionu ide súbor do _data a komentár)
    const recBtn = el.querySelector('#nRec'), fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    const drawAu = async () => {
      const box = el.querySelector('#nAu');
      box.innerHTML = audio.map((a, i) => '<div class="au" data-i="' + i + '">' + ICON.mic + '<audio controls preload="metadata"></audio><button class="rm" data-arm="' + i + '" aria-label="Odobrať">✕</button></div>').join('');
      for (const [i, a] of audio.entries()) {
        const u = added.has(a.id) ? (a.url || (a.url = URL.createObjectURL(added.get(a.id)))) : await photoUrl(a.id);
        const au = box.querySelector('[data-i="' + i + '"] audio'); if (au && u) au.src = u;
      }
    };
    el.querySelector('#nAu').addEventListener('click', e => { const rm = e.target.closest('[data-arm]'); if (rm) { audio.splice(+rm.dataset.arm, 1); drawAu(); } });
    const stopRec = () => new Promise(res => {
      const r = rec; if (!r) return res();
      rec = null; clearInterval(r.timer);
      r.mr.onstop = () => {
        r.stream.getTracks().forEach(x => x.stop());
        const type = r.mr.mimeType || 'audio/webm', blob = new Blob(r.chunks, { type });
        if (blob.size) { const id = WT.uid(); added.set(id, blob); audio.push({ id, type, dur: Math.round((performance.now() - r.t0) / 100) / 10 }); }
        recBtn.classList.remove('rec'); recBtn.innerHTML = ICON.mic + ' Nahrať';
        drawAu(); res();
      };
      r.mr.stop();
    });
    recBtn.onclick = async () => {
      if (rec) { await stopRec(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Prehliadač nevie nahrávať zvuk', 'bad'); return; }
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { toast('Mikrofón nie je povolený: ' + e.message, 'bad'); return; }
      const mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(x => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x));
      const mr = new MediaRecorder(stream, mt ? { mimeType: mt } : undefined), chunks = [];
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      rec = { mr, chunks, stream, t0: performance.now() };
      mr.start(250);
      recBtn.classList.add('rec');
      const tick = () => { recBtn.textContent = '■ Stop ' + fmtT((performance.now() - rec.t0) / 1000); };
      tick(); rec.timer = setInterval(() => rec && tick(), 500);
    };
    draw(); drawAu();
    if (isNew && !n.st) setTimeout(() => ta.focus(), 50);
    return m;
  }

  // Menu bodu: ťuknutie na bod v náčrte alebo šípka pri riadku ťahu (rowLeg = ťah z riadku).
  // Menu bodu: ťuknutie na bod v náčrte (proj = pôdorys/rez) alebo šípka pri riadku ťahu (rowLeg).
  // Rozvinutie ‹ › sa riadi smerom polygónu na obrazovke (od predošlého bodu k tomuto), nie zápisom riadku.
  function stationMenu(name, rowLeg, proj) {
    let leg, from;
    if (rowLeg) { leg = rowLeg; name = rowLeg.from; }   // riadok tabuľky: bod zo stĺpca Od, Do sa dá prepnúť
    else {
      const inc = WT.incoming(sv, name, geo);
      leg = inc && inc.leg; from = inc && inc.from;
    }
    const ext = leg ? WT.screenExt(geo, leg) : 0;
    let body = (rowLeg ? '<div class="mgrid r2">' + mbtn('pF', 'Od', rowLeg.from, { on: true }) + mbtn('pT', 'Do', rowLeg.to) + '</div>' : '') +
      '<div class="mgrid ' + (proj ? 'r4' : 'r3') + '">' +
      mbtn('rev', 'Otočiť ťah', leg ? leg.from + ' – ' + leg.to : 'bez ťahu', { dis: !leg }) +
      mbtn('cont', 'Pokračovať', 'z ' + name, { on: sv.cur === name }) +
      mbtn('ren', 'Premenovať', name) +
      (proj ? mbtn('scrap', '+ Scrap', 'od ' + name) : '') + '</div>' +
      '<div class="mgrid r4">' +
      mbtn('l1', '‹ Rozvinúť', 'vľavo', { dis: !leg, on: ext < 0 }) +
      mbtn('r1', 'Rozvinúť ›', 'vpravo', { dis: !leg, on: ext > 0 }) +
      mbtn('la', '‹ Všetko', 'odtiaľ vľavo') +
      mbtn('ra', 'Všetko ›', 'odtiaľ vpravo') + '</div>';
    if (rowLeg) {
      const nr = rowLeg.raw ? rowLeg.raw.length : 0;
      body += '<div class="mgrid r4">' +
        mbtn('edit', 'Upraviť', rowLeg.c ? '✎ poznámka' : 'aj poznámku') +
        mbtn('split', 'Rozdeliť', nr > 1 ? 'na ' + nr + ' zámery' : 'jeden zámer', { dis: nr < 2 }) +
        mbtn('multi', 'Označiť', 'viac riadkov') +
        mbtn('del', 'Vymazať', 'riadok', { bad: true }) + '</div>';
    }
    const m = modal(rowLeg ? 'Ťah ' + rowLeg.from + ' → ' + rowLeg.to : 'Bod ' + name, body, [],
      { sub: rowLeg ? 'Pokračovať, Premenovať a Všetko odtiaľ platia pre vybraný bod' : from ? 'z bodu ' + from : (name === sv.start ? 'bod napojenia' : '') });
    m.el.classList.add('compact');
    const nb = document.createElement('button');
    nb.className = 'nb' + ((sv.notes || []).some(x => x.st === name) ? ' has' : ''); nb.title = 'Poznámka a foto k bodu'; nb.setAttribute('aria-label', 'Poznámka a foto k bodu'); nb.innerHTML = ICON.photo;
    nb.onclick = () => { close(m); stationNote(name); };
    const xb = document.createElement('button');
    xb.className = 'nb xs'; xb.title = 'Priečny rez bodu'; xb.setAttribute('aria-label', 'Priečny rez bodu'); xb.innerHTML = ICON.xsec;
    xb.onclick = () => { close(m); stationSection(name, proj); };
    m.el.querySelector('.sh-h .x').before(xb, nb);
    const q = k => m.el.querySelector('[data-a=' + k + ']');
    m.el.querySelector('.sh-b').addEventListener('click', async e => {
      const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
      const a = b.dataset.a;
      if (a === 'pF' || a === 'pT') {
        name = a === 'pF' ? rowLeg.from : rowLeg.to;
        q('pF').classList.toggle('on', a === 'pF'); q('pT').classList.toggle('on', a === 'pT');
        for (const [k, t] of [['cont', 'z ' + name], ['ren', name], ['scrap', 'od ' + name]]) if (q(k)) q(k).querySelector('small').textContent = t;
        q('cont').classList.toggle('on', sv.cur === name);
        return;
      }
      close(m);
      if (a === 'rev') { snap('ds'); WT.reverseShot(sv, leg.id); changed(); toast('Ťah teraz ' + leg.from + ' → ' + leg.to); }
      else if (a === 'cont') continueFrom(name);
      else if (a === 'ren') renameDialog(name);
      else if (a === 'scrap') scrapDialog(name, proj);
      else if (a === 'edit') editDialog(rowLeg);
      else if (a === 'split') { snap(); WT.splitLeg(sv, rowLeg.id); changed(); }
      else if (a === 'multi') enterMulti(rowLeg.id);
      else if (a === 'del') { if (await confirmBox('Vymazať riadok ' + rowLeg.from + ' → ' + rowLeg.to + '?', 'Vymazať')) { snap(); WT.deleteShot(sv, rowLeg.id); changed(); } }
      else {
        const dir = a[0] === 'r' ? 1 : -1, all = a[1] === 'a';
        snap('ds');
        let n = 1;
        if (all) n = WT.setExtend(sv, name, dir, true);
        if (leg && (!all || rowLeg)) WT.setScreenExt(sv, leg.id, dir);
        changed();
        extToast(dir, all, n, leg);
      }
    });
  }
  function continueFrom(name) {
    snap('ds'); WT.setCurrent(sv, name);
    const sw = WT.activateFor(sv, name);
    changed();
    toast('Pokračuješ z ' + name + (sw ? ' (iný scrap)' : ''));
  }
  // nový scrap od bodu: nad alebo pod aktívnym scrapom; merania potom pokračujú z tohto bodu
  function scrapDialog(name, proj) {
    const act = sv.scraps[proj].find(x => x.id === sv.act[proj]);
    const make = where => {
      snap('ds');
      const sc = WT.addScrap(sv, proj, name, where);
      if (sv.cur !== name) WT.setCurrent(sv, name);
      changed();
      toast('Scrap ' + sc.name + ' ' + (where === 'above' ? 'nad' : 'pod') + ' scrapom ' + act.name + ' · od bodu ' + name, 'ok');
    };
    modal('Nový scrap od bodu ' + name, '<p class="muted">' + (proj === 'plan' ? 'Pôdorys' : 'Rozvinutý rez') + ': nový scrap bude nad alebo pod scrapom ' + esc(act.name) +
      '. Doterajšie body a kresba sa zošednú, zámery pokračujú z bodu ' + esc(name) + '. Export ich zoradí v mape cez break.</p>', [
      { label: 'Zrušiť' },
      { label: 'Pod', onClick: () => make('below') },
      { label: 'Nad', cls: 'pri', onClick: () => make('above') }
    ]);
  }
  function splayMenu(sh) {
    const to = sh.from === sv.cur ? sv.next : WT.suggestNext(sv, sh.from);
    const body = '<div class="mgrid r3">' +
      mbtn('leg', 'Na ťah', sh.from + ' → ' + to) +
      mbtn('cont', 'Pokračovať', 'z ' + sh.from, { on: sv.cur === sh.from }) +
      mbtn('edit', 'Upraviť', sh.c ? '✎ poznámka' : 'aj poznámku') + '</div><div class="mgrid r3">' +
      mbtn('multi', 'Označiť', 'viac riadkov') +
      mbtn('del', 'Vymazať', 'riadok', { bad: true }) + '</div>';
    const m = modal('Zámer z ' + sh.from, body, [], { sub: WT.fmt(+WT.fmtAz(sh.a), 1) + '° · ' + WT.fmt(sh.i, 1) + '° · ' + WT.fmt(sh.d, 2) + ' m' });
    m.el.classList.add('compact');
    m.el.querySelector('.sh-b').addEventListener('click', async e => {
      const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
      const a = b.dataset.a;
      close(m);
      if (a === 'leg') { snap(); WT.makeLeg(sv, sh.id, to, S.autoExt); changed(); toast('Ťah ' + sh.from + ' → ' + to); }
      else if (a === 'cont') continueFrom(sh.from);
      else if (a === 'edit') editDialog(sh);
      else if (a === 'multi') enterMulti(sh.id);
      else if (a === 'del') { if (await confirmBox('Vymazať zámer z ' + sh.from + '?', 'Vymazať')) { snap(); WT.deleteShot(sv, sh.id); changed(); } }
    });
  }

  // ---------------- označenie viacerých riadkov ----------------
  let multi = null;
  function enterMulti(id) { multi = new Set([id]); sel = null; renderTable(); syncMulti(); }
  function exitMulti() { if (!multi) return; multi = null; renderTable(); syncMulti(); }
  function syncMulti() {
    const bar = $('#mbar'); bar.hidden = !multi;
    $('#tblWrap').classList.toggle('mpad', !!multi);
    if (multi) $('#mCount').textContent = multi.size + ' ' + (multi.size === 1 ? 'riadok' : multi.size < 5 ? 'riadky' : 'riadkov');
    document.querySelectorAll('#tbody tr[data-id]').forEach(tr => tr.classList.toggle('msel', !!multi && multi.has(tr.dataset.id)));
  }
  async function multiLeg() {
    const ids = sv.shots.filter(x => multi.has(x.id)).map(x => x.id);
    let meas;
    try { meas = WT.checkMerge(sv, ids).meas; } catch (e) { toast(e.message, 'bad'); return; }
    const sp = WT.shotsSpread(meas);
    if (sp.dd > S.tolD || sp.da > S.tolA) {
      const ok = await confirmBox('Zámery sa líšia o ' + WT.fmt(sp.dd, 3) + ' m a ' + WT.fmt(sp.da, 1) + '° (tolerancia ' + S.tolD + ' m a ' + S.tolA + '°). Aj tak z nich spraviť ťah?', 'Spraviť ťah');
      if (!ok) return;
    }
    snap();
    const leg = WT.mergeShots(sv, ids, { autoExt: S.autoExt });
    multi = null; syncMulti();
    sel = { t: 'sh', id: leg.id }; flashId = leg.id;
    changed(true);
    toast('Ťah ' + leg.from + ' → ' + leg.to + ' z ' + meas.length + ' zámerov', 'ok');
  }
  async function multiDel() {
    const ids = [...multi];
    if (!(await confirmBox('Vymazať ' + ids.length + (ids.length < 5 ? ' riadky' : ' riadkov') + '?', 'Vymazať'))) return;
    snap();
    for (const id of ids) WT.deleteShot(sv, id);
    multi = null; syncMulti(); changed(true);
    toast('Vymazané: ' + ids.length);
  }
  function renameDialog(name) {
    modal('Premenovať stanicu', '<label>Nový názov pre ' + esc(name) + '<input id="rnTo" autofocus autocapitalize="off" autocomplete="off" value="' + esc(name) + '"></label>', [
      { label: 'Zrušiť' },
      { label: 'Premenovať', cls: 'pri', onClick: el => {
        const to = el.querySelector('#rnTo').value.trim();
        if (!validName(to)) throw new Error('Názov môže mať len písmená bez diakritiky, číslice, bodku, - a _');
        if (WT.stationNames(sv).has(to) && to !== name) throw new Error('Stanica ' + to + ' už existuje');
        snap('ds', { rename: [name, to] }); const n = WT.renameStation(sv, name, to); changed(); renameRefs(name, to); toast('Premenované (' + n + '×)');
      } }
    ]);
  }
  function stationDialog() {
    const names = [...WT.stationNames(sv)];
    const recent = [];
    for (let k = sv.shots.length - 1; k >= 0 && recent.length < 8; k--) for (const n of [sv.shots[k].to, sv.shots[k].from]) if (n && recent.indexOf(n) < 0 && recent.length < 8) recent.push(n);
    const body = '<datalist id="stList">' + names.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<div class="grid2"><label>Od (aktuálna)<input id="sdCur" list="stList" autocapitalize="off" autocomplete="off" value="' + esc(sv.cur) + '"></label>' +
      '<label>Do (ďalšia)<input id="sdNext" autocapitalize="off" autocomplete="off" value="' + esc(sv.next) + '"></label></div>' +
      (recent.length ? '<div class="chips">' + recent.map(n => '<button class="chip" data-n="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>' : '') +
      '<label>Smer nového ťahu v reze<select id="sdExt"><option value="1">› doprava</option><option value="-1">‹ doľava</option></select></label>' +
      '<p class="muted">Ťuknutím na stanicu ju nastavíš ako „Od“. Názov „Do“ sa navrhne sám (z inej ako poslednej stanice začne novú sériu).</p>';
    const m = modal('Stanice', body, [
      { label: 'Zrušiť' },
      { label: 'Uložiť', cls: 'pri', onClick: el => {
        const cur = el.querySelector('#sdCur').value.trim(), nx = el.querySelector('#sdNext').value.trim();
        if (!validName(cur) || !validName(nx)) throw new Error('Názov môže mať len písmená bez diakritiky, číslice, bodku, - a _');
        if (cur === nx) throw new Error('Od a Do musia byť rôzne');
        snap('ds');
        if (cur !== sv.cur) { WT.setCurrent(sv, cur); WT.activateFor(sv, cur); }
        sv.next = nx; sv.ext = +el.querySelector('#sdExt').value;
        changed();
      } }
    ]);
    const el = m.el;
    el.querySelector('#sdExt').value = String(sv.ext >= 0 ? 1 : -1);
    el.querySelectorAll('.chip').forEach(b => b.onclick = () => {
      el.querySelector('#sdCur').value = b.dataset.n;
      el.querySelector('#sdNext').value = WT.suggestNext(sv, b.dataset.n);
    });
    el.querySelector('#sdCur').addEventListener('change', e => { const v = e.target.value.trim(); if (v) el.querySelector('#sdNext').value = WT.suggestNext(sv, v); });
  }

  function shotForm(sh, isNew) {
    const names = [...WT.stationNames(sv)];
    return '<datalist id="stList2">' + names.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<div class="grid2">' +
      '<label>Od<input id="fFrom" list="stList2" autocapitalize="off" autocomplete="off" value="' + esc(sh.from) + '"></label>' +
      '<label>Do <small>(prázdne = zámer)</small><input id="fTo" list="stList2" autocapitalize="off" autocomplete="off" value="' + esc(sh.to) + '"></label>' +
      '<label>Dĺžka [m]<input id="fD" inputmode="decimal" ' + (isNew ? 'autofocus ' : '') + 'value="' + (isNew ? '' : WT.fmt(sh.d, 3)) + '"></label>' +
      '<label>Azimut [°]<input id="fA" inputmode="decimal" value="' + (isNew ? '' : WT.fmtAz(sh.a)) + '"></label>' +
      '<label>Sklon [°]<input id="fI" inputmode="decimal" value="' + (isNew ? '' : WT.fmt(sh.i, 2)) + '"></label>' +
      '<label>Rez<select id="fE"><option value="1">› doprava</option><option value="-1">‹ doľava</option></select></label>' +
      '</div><label>Poznámka<input id="fC" value="' + esc(sh.c || '') + '"></label>' +
      (sh.raw ? '<p class="muted mono">Zámery ťahu:<br>' + sh.raw.map(r => WT.fmt(r[0], 3) + ' m  ' + WT.fmtAz(r[1]) + '°  ' + WT.fmt(r[2], 2) + '°').join('<br>') + '</p>' : '');
  }
  function readForm(el) {
    const v = { from: el.querySelector('#fFrom').value.trim(), to: el.querySelector('#fTo').value.trim(),
      d: num(el.querySelector('#fD').value), a: num(el.querySelector('#fA').value), i: num(el.querySelector('#fI').value),
      ext: +el.querySelector('#fE').value, c: el.querySelector('#fC').value.trim() };
    if (!validName(v.from) || (v.to && !validName(v.to))) throw new Error('Názov stanice: len písmená bez diakritiky, číslice, bodka, - a _');
    if (v.to === v.from) throw new Error('Od a Do musia byť rôzne');
    if (!(v.d >= 0) || !(v.a >= 0 && v.a <= 360) || !(v.i >= -90 && v.i <= 90)) throw new Error('Skontroluj hodnoty: dĺžka ≥ 0, azimut 0–360°, sklon −90 až 90°');
    v.a = WT.norm360(v.a);
    return v;
  }
  function editDialog(sh) {
    const m = modal('Upraviť zámer', shotForm(sh, false), [
      { label: 'Zrušiť' },
      { label: 'Uložiť', cls: 'pri', onClick: el => {
        const v = readForm(el);
        snap(); applyShotEdit(sh, v);
        changed();
      } }
    ]);
    m.el.querySelector('#fE').value = String(sh.ext >= 0 ? 1 : -1);
  }
  function deviceDialog() {
    const caps = '<div class="caps"><span class="' + (hasSerial() ? 'y' : 'n') + '">Web Serial ' + (hasSerial() ? '✓' : '✗') + '</span>' +
      '<span class="' + (hasBle() ? 'y' : 'n') + '">Web Bluetooth ' + (hasBle() ? '✓' : '✗') + '</span></div>';
    const opts = Object.keys(DEV_TYPES).map(k => {
      const t = DEV_TYPES[k], ok = t.api === 'none' || (t.api === 'serial' ? hasSerial() : hasBle());
      return '<label class="radio' + (ok ? '' : ' dis') + '"><input type="radio" name="dt" value="' + k + '"' + (S.devType === k ? ' checked' : '') + '><span><b>' + t.label + '</b><small>' + t.sub + '</small></span></label>';
    }).join('');
    const body = caps + '<p id="devState" class="state"></p>' + '<div class="radios">' + opts + '</div>' +
      '<div class="note" id="dtNote"></div>' +
      '<label class="check" id="dAllL"><input type="checkbox" id="dAll"> Ukázať všetky sériové zariadenia (ak DistoX v zozname chýba)</label>' +
      '<label class="check"><input type="checkbox" id="dAuto"' + (S.autoRe ? ' checked' : '') + '> Automaticky sa znovu pripájať</label>' +
      '<div class="row gap"><button class="btn" id="dLon">Laser zap.</button><button class="btn" id="dLoff">Laser vyp.</button><button class="btn" id="dShot">Meraj</button><button class="btn" id="dSimAuto">Sim. auto</button><button class="btn" id="dCal">Kalibrácia…</button></div>' +
      '<details><summary>Denník komunikácie</summary><pre id="devLog" class="log"></pre></details>';
    const m = modal('Prístroj', body, [
      { label: 'Odpojiť', onClick: async () => { S.devOK = false; saveSettings(); if (dev) await dev.disconnect(); return false; } },
      { label: 'Iný prístroj', onClick: el => connectFrom(el, true) },
      { label: 'Pripojiť', cls: 'pri', onClick: el => connectFrom(el, false) }
    ]);
    async function connectFrom(el, choose) {
        const type = (el.querySelector('input[name=dt]:checked') || {}).value || 'distox2';
        S.devType = type; S.autoRe = el.querySelector('#dAuto').checked; saveSettings();
        if (dev && (choose || dev.type !== type || dev.state === 'off')) { try { await dev.disconnect(); } catch (e) { /* */ } dev = null; }
        if (dev && dev.state !== 'off') { renderDev(); return false; }
        dev = makeDev(type);
        try { await dev.connect(true, { all: el.querySelector('#dAll').checked, choose }); }
        catch (e) {
          if (e && e.name === 'NotFoundError') { toast('Nevybral si žiadne zariadenie'); dev = null; renderDev(); return false; }
          dev = null; renderDev(); throw e;
        }
        renderDev(); return false;
    }
    const el = m.el;
    const note = () => {
      const type = (el.querySelector('input[name=dt]:checked') || {}).value;
      const n = {
        distox2: 'DistoX najprv spáruj v Nastaveniach Androidu → Bluetooth (PIN 0000). Prvýkrát ho vyberieš zo zoznamu, potom sa appka pripája sama, aj po spustení. Chrome sa pripája so zabezpečením (bez zabezpečenia, ako TopoDroid, to web nedovolí), preto Android po vypnutí DistoX alebo výpadku spojenia môže znova pýtať PIN – zadaj 0000. Na pozadí sa appka nepripája. Kým je spojenie, obrazovka nezhasne a DistoX sa nevypne (Nastavenia).',
        distoxble: 'Nepárovať v systéme – stačí zapnúť Bluetooth na DistoX a prvýkrát ho vybrať zo zoznamu, potom sa pripája sám.',
        bric: 'Nepárovať v systéme – zapni Bluetooth na BRIC a prvýkrát ho vyber zo zoznamu (BRIC4_…, BRIC5…). Opakované zámery sa ignorujú; zámer s varovaním prístroja sa zapíše a ohlási. Pri problémoch pošli Denník komunikácie.',
        cavway: 'Nepárovať v systéme – zapni Bluetooth na Cavway a prvýkrát ho vyber zo zoznamu (CavwayX1-…). Sken profilu sa zapíše ako bočné zámery. Kalibrácia sa robí v prístroji alebo v TopoDroide.',
        auto: 'Zobrazí všetky BLE zariadenia v okolí; protokol sa zistí podľa služieb.',
        sim: 'Simulátor generuje zámery ako skutočný prístroj (bočné zámery + 3 zhodné zámery = ťah).'
      }[type] || '';
      el.querySelector('#dtNote').textContent = n;
      el.querySelector('#dSimAuto').style.display = type === 'sim' ? '' : 'none';
      el.querySelector('#dAllL').style.display = type === 'distox2' ? '' : 'none';
    };
    el.querySelectorAll('input[name=dt]').forEach(r => r.onchange = note);
    note();
    el.querySelector('#dLon').onclick = () => dev && dev.command('laserOn');
    el.querySelector('#dLoff').onclick = () => dev && dev.command('laserOff');
    el.querySelector('#dShot').onclick = () => doShot();
    el.querySelector('#dCal').onclick = () => calDialog();
    el.querySelector('#dSimAuto').onclick = () => { if (dev && dev.auto) { dev._auto = !dev._auto; dev.auto(dev._auto); toast(dev._auto ? 'Simulátor meria každé 1,5 s' : 'Simulátor zastavený'); } };
    el.querySelector('#dAuto').onchange = e => { S.autoRe = e.target.checked; saveSettings(); };
    devLog('—');
    renderDev();
  }

  async function surveyProps() {
    await loadOthers();
    const f = sv.fix || {};
    const body = '<label>Názov<input id="pName" value="' + esc(sv.name) + '"></label>' +
      '<div class="grid2"><label>Dátum<input id="pDate" autocomplete="off" spellcheck="false" placeholder="2026-12-01" value="' + esc(sv.date) + '"></label>' +
      '<label>Deklinácia [°]<input id="pDecl" inputmode="decimal" value="' + WT.fmt(+sv.decl || 0, 2) + '"></label></div>' +
      '<label>Tím <small>(oddeľ čiarkou)</small><input id="pTeam" value="' + esc(sv.team) + '"></label>' +
      '<label>Bod napojenia <small>(stanica tohto merania, ktorou sa napája na iné meranie alebo model v Lochu; k nej patrí GPS)</small>' +
      (sv.shots.length ? '<select id="pStart">' + [...geo.pos.keys()].map(n => '<option' + (n === sv.start ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>'
        : '<input id="pStart" autocapitalize="off" value="' + esc(sv.start) + '">') + '</label>' +
      attachHtml() + linksHtml(sv.links.length) +
      gpsBlock(sv.gps) +
      '<details id="fxBox"' + (sv.fix ? ' open' : '') + '><summary>Pevný bod (fix) pre Therion</summary>' +
      '<p class="note">Odčítaná GPS sa sem zapíše sama (WGS 84, cs long-lat). Ak meranie v Therione napájaš na existujúci polygón, fix vymaž – GPS z telefónu má presnosť len niekoľko metrov.</p>' +
      '<label>Súradnicový systém<select id="fxCs"><option value="">bez cs (súradnice ako sú)</option><option value="long-lat">WGS 84 – cs long-lat</option><option value="EPSG:5514">S-JTSK – cs EPSG:5514</option></select></label>' +
      '<div class="grid2"><label>Stanica<input id="fxSt" autocapitalize="off" value="' + esc(f.st || '') + '"></label>' +
      '<label><span id="fxZt">Z</span><input id="fxZ" inputmode="decimal" value="' + esc(f.z == null ? '' : f.z) + '"></label>' +
      '<label><span id="fxXt">X</span><input id="fxX" inputmode="decimal" value="' + esc(f.x == null ? '' : f.x) + '"></label>' +
      '<label><span id="fxYt">Y</span><input id="fxY" inputmode="decimal" value="' + esc(f.y == null ? '' : f.y) + '"></label></div>' +
      '<button type="button" class="btn sm" id="fxDel">Vymazať fix</button></details>' +
      '<label>Poznámka<textarea id="pCom" rows="2">' + esc(sv.comment) + '</textarea></label>';
    let gw = null;
    const pm = modal('Vlastnosti merania', body, [
      { label: 'Zrušiť' },
      { label: 'Uložiť', cls: 'pri', onClick: el => {
        const g = id => el.querySelector(id).value.trim();
        const decl = num(g('#pDecl') || '0');
        if (!isFinite(decl)) throw new Error('Deklinácia musí byť číslo');
        if (g('#pStart') && !validName(g('#pStart'))) throw new Error('Neplatný názov bodu napojenia');
        const date = g('#pDate') ? WT.parseDate(g('#pDate')) : sv.date;
        if (!date) throw new Error('Dátum zadaj ako 2026-12-01 alebo 1. 12. 2026');
        sv.name = g('#pName') || sv.name; sv.date = date; sv.decl = decl;
        sv.team = g('#pTeam'); sv.start = g('#pStart') || sv.start; sv.comment = el.querySelector('#pCom').value;
        sv.attach = getAttach(); sv.links = getLinks();
        sv.gps = gw.get(); gw.stop();
        if (g('#fxSt')) {
          const x = num(g('#fxX')), y = num(g('#fxY')), z = num(g('#fxZ'));
          if (![x, y, z].every(v => isFinite(v) && g('#fxX') !== '' && g('#fxY') !== '' && g('#fxZ') !== '')) throw new Error('Doplň súradnice fixu (čísla), alebo fix vymaž');
          sv.fix = { st: g('#fxSt'), x, y, z };
          if (g('#fxCs')) sv.fix.cs = g('#fxCs');
        } else sv.fix = null;
        changed(true);
      } }
    ], { onClose: () => gw && gw.stop() });
    const getAttach = attachWire(pm.el, others, sv.attach, sv.id), getLinks = linksWire(pm.el, others, sv.links);
    // fix: popisy podľa súradnicového systému; odčítaná GPS sa zapíše do fixu
    const q = k => pm.el.querySelector(k);
    q('#fxCs').value = f.cs || '';
    const syncFx = () => {
      const ll = q('#fxCs').value === 'long-lat';
      q('#fxXt').textContent = ll ? 'Zem. dĺžka [°]' : 'X'; q('#fxYt').textContent = ll ? 'Zem. šírka [°]' : 'Y'; q('#fxZt').textContent = ll ? 'Výška n. m. [m]' : 'Z';
    };
    const fillFix = g => {
      const x = WT.gpsToFix(g);
      q('#fxCs').value = 'long-lat'; q('#fxSt').value = x.st; q('#fxX').value = x.x; q('#fxY').value = x.y; q('#fxZ').value = x.z == null ? '' : x.z;
      q('#fxBox').open = true; syncFx();
    };
    q('#fxCs').onchange = syncFx;
    q('#fxDel').onclick = () => { for (const k of ['#fxSt', '#fxX', '#fxY', '#fxZ']) q(k).value = ''; q('#fxCs').value = ''; syncFx(); };
    syncFx();
    gw = gpsWidget(pm.el, sv.gps, () => q('#pStart').value.trim() || sv.start, g => {
      if (g) fillFix(g);
      else if (q('#fxCs').value === 'long-lat') q('#fxDel').onclick();
    });
    // staršie meranie s GPS a bez fixu (a bez napojenia na bod): fix z uloženej GPS
    if (sv.gps && !sv.fix && !sv.attach) fillFix(Object.assign({}, sv.gps, { st: sv.gps.st || sv.start }));
  }

  async function surveysDialog() {
    await save(true);
    const list = (await DB.all()).sort((a, b) => b.modified - a.modified);
    const rows = list.map(s => {
      const st = WT.stats(s);
      const rl = WT.relief(WT.normalizeSurvey(s));
      return '<div class="svrow' + (s.id === sv.id ? ' on' : '') + '" data-id="' + s.id + '"><div class="t"><b>' + esc(s.name) + '</b><small>' + esc(s.date) + ' · ' + st.legs + ' ťahov · ' + WT.fmt(st.len, 1) + ' m · ' + UPDN + WT.fmt(rl.range, 1) + ' m' + (s.gps ? ' · GPS' : '') + '</small></div>' +
        '<button class="btn sm" data-a="open">Otvoriť</button><button class="btn sm bad" data-a="del">✕</button></div>';
    }).join('');
    const m = modal('Merania', '<div class="svlist">' + rows + '</div>', [
      { label: 'Nové meranie', cls: 'pri', onClick: () => { newSurveyDialog(); } }
    ]);
    m.el.querySelectorAll('.svrow').forEach(r => r.onclick = async e => {
      const a = e.target.dataset.a, id = r.dataset.id;
      if (a === 'del') {
        const s = list.find(x => x.id === id);
        if (!(await confirmBox('Natrvalo vymazať meranie „' + s.name + '“? (Najprv si urob export.)', 'Vymazať'))) return;
        const cur = id === sv.id;
        // otvorené meranie: najprv dokončiť rozbehnuté ukladanie, potom ho už neukladať (inak by sa po vymazaní znova zapísalo)
        if (cur) { clearTimeout(saveT); await saving.catch(() => {}); }
        for (const n of s.notes || []) for (const ph of (n.photos || []).concat(n.audio || [])) await DB.delPhoto(ph.id).catch(() => {});
        await DB.del(id); liveAll.delete(id);
        if (cur) {
          const rest = list.filter(x => x.id !== id);
          sv = null;
          await openSurvey(rest[0] || WT.newSurvey('Meranie ' + WT.isoDate(Date.now())), !rest[0]);
        }
        writeLive(); close(m); surveysDialog();
      } else {
        const s = await DB.get(id); close(m); await openSurvey(s);
      }
    });
  }
  async function newSurveyDialog() {
    let gw = null;
    await loadOthers();
    const cands = [sv].concat(others);
    const nm = modal('Nové meranie', '<label>Názov<input id="nName" autofocus value="Meranie ' + WT.isoDate(Date.now()) + '"></label>' +
      '<label>Prvá stanica <small>(je aj bodom napojenia, vo Vlastnostiach merania ho zmeníš na inú stanicu)</small><input id="nSt" autocapitalize="off" value="1"></label>' +
      attachHtml() + gpsBlock(null), [
      { label: 'Zrušiť' },
      { label: 'Vytvoriť', cls: 'pri', onClick: async el => {
        const st = el.querySelector('#nSt').value.trim() || '1';
        if (!validName(st)) throw new Error('Neplatný názov stanice');
        const s = WT.newSurvey(el.querySelector('#nName').value.trim() || 'Meranie');
        WT.setCurrent(s, st); s.start = st; s.attach = getAttach();
        s.gps = gw.get(); gw.stop();
        // GPS ide aj do fixu pre Therion, ak meranie nie je napojené na bod modelu ani na iné meranie
        if (s.gps && !s.attach) { const fx = WT.gpsToFix(s.gps); if (fx.z != null) s.fix = fx; }
        await openSurvey(s, true);
      } }
    ], { onClose: () => gw && gw.stop() });
    gw = gpsWidget(nm.el, null, () => nm.el.querySelector('#nSt').value.trim() || '1');
    const getAttach = attachWire(nm.el, cands, '', null);
  }

  // ---------------- GPS bodu napojenia ----------------
  // Poloha telefónu (WGS 84) sa číta opakovane, ostane najpresnejšia; patrí k bodu napojenia (stanica sa uloží s ňou).
  // Loch z nej vypočíta S-JTSK a výšku a meranie napojí na model, ak nie je napojené na bod.
  function gpsText(g) {
    if (!g) return 'Bez GPS. Na povrchu (vchod, závrt) ho odčítaj – Loch potom meranie napojí na model podľa polohy.';
    const h = WT.gpsSeaLevel(g);
    return 'Stanica ' + g.st + ': ' + WT.fmtLatLon(g) + (h == null ? ' · bez výšky' : ' · ' + WT.fmt(h, 0) + ' m n. m.') + ' · presnosť ±' + WT.fmt(g.acc, 0) + ' m';
  }
  const gpsBlock = g => '<div class="gpsbox"><b>GPS bodu napojenia</b><p id="gpsTxt" class="note">' + esc(gpsText(g)) + '</p>' +
    '<div class="row gap"><button type="button" class="btn sm" id="gpsGo">' + (g ? 'Odčítať znova' : 'Odčítať GPS') + '</button>' +
    '<button type="button" class="btn sm" id="gpsDel"' + (g ? '' : ' hidden') + '>Zmazať GPS</button></div></div>';
  function gpsWidget(el, initial, stName, onChange) {
    let best = initial || null, prev = null, watch = null, n = 0, t0 = 0, timer = null;
    const txt = el.querySelector('#gpsTxt'), go = el.querySelector('#gpsGo'), del = el.querySelector('#gpsDel');
    const show = () => {
      txt.textContent = (watch != null ? 'Hľadám polohu… ' + Math.round((Date.now() - t0) / 1000) + ' s, ' + n + '× · ' + (best ? '' : 'zatiaľ nič') : '') + (best || watch == null ? gpsText(best) : '');
      del.hidden = !best;
    };
    const stop = () => {
      if (watch != null) navigator.geolocation.clearWatch(watch);
      watch = null; clearInterval(timer);
      if (!best) best = prev;
      go.textContent = best ? 'Odčítať znova' : 'Odčítať GPS'; show();
    };
    go.onclick = () => {
      if (watch != null) { stop(); return; }
      if (!navigator.geolocation) { toast('Tento prehliadač nevie zistiť polohu', 'bad'); return; }
      prev = best; best = null; n = 0; t0 = Date.now();
      watch = navigator.geolocation.watchPosition(pos => {
        n++; const f = WT.gpsFix(pos, navigator.userAgent, stName());
        if (!best || f.acc <= best.acc) { best = f; if (onChange) onChange(best); }
        show();
      }, err => { stop(); toast('GPS: ' + (err.code === 1 ? 'prístup k polohe nie je povolený' : err.message || 'poloha nie je k dispozícii'), 'bad'); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 });
      go.textContent = 'Hotovo'; timer = setInterval(show, 1000); show();
    };
    del.onclick = () => { stop(); best = null; prev = null; go.textContent = 'Odčítať GPS'; show(); if (onChange) onChange(null); };
    show();
    return { get: () => { if (watch != null && !best) best = prev; if (best) best.st = stName(); return best; }, stop };
  }
  async function openSurvey(s, isNew) {
    if (sv && !isNew) await save(true);
    sv = WT.normalizeSurvey(s);
    geo = WT.compute(sv);
    for (const x of sv.sections) if (!x.nst) WT.nameSection(sv, geo, x);   // rezy zo staršej verzie bez mena
    try { localStorage.setItem('wt.last', sv.id); } catch (e) { /* */ }
    publishLive();
    if (isNew) await save(true);
    planView.undo = []; elevView.undo = []; planView.redo = []; elevView.redo = []; sel = null; hU = []; hR = []; pend = null; syncUndo(); editing = null;
    planView.v = null; elevView.v = null;
    planView.resize(); elevView.resize();
    renderAll(); scrollTableEnd();
  }

  // ---------------- export / import ----------------
  function download(name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function share(name, data, mime) {
    const file = new File([data], name, { type: mime || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') toast('Zdieľanie zlyhalo: ' + e.message, 'bad'); }
    } else download(name, data, mime);
  }
  async function exportDialog() {
    const b = WT.safeName(sv.name);
    await loadOthers();
    const cn = connection(), nl = cn.members.length;
    const items = [
      { id: 'zip', label: 'Balík pre Therion (.zip)', sub: '.th, .th2 + .xvi pre xtherion, PocketTopo .txt, fotky v _data, záloha (dá sa načítať cez Import)' },
      { id: 'th', label: 'Therion centreline (.th)', sub: 'ťahy, zámery, extend, dátum' },
      { id: 'txt', label: 'PocketTopo export (.txt)', sub: 'rovnaký formát ako „Export Therion“ z PocketTopo' },
      { id: 'json', label: 'Záloha WebTopo (.json)', sub: 'všetko vrátane náčrtu a denníka zámerov' }
    ];
    if (nl > 1) {
      const warn = cn.problems.length ? ' · pozor: ' + cn.problems[0] : '';
      items.splice(2, 0, { id: 'zipL', label: 'Balík spojených meraní (.zip)', sub: nl + ' meraní, každé vo vlastnom priečinku, equate, hlavný súbor a thconfig celku' + esc(warn) },
        { id: 'thL', label: 'Therion – spojené merania (.th)', sub: 'centreline ' + nl + ' meraní v jednom súbore, spojenia ako equate' + esc(warn) });
    }
    const canShareFiles = !!(navigator.canShare && window.File && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] }));
    const body = '<div class="exlist">' + items.map(x => '<div class="exrow"><div class="t"><b>' + x.label + '</b><small>' + x.sub + '</small></div>' +
      '<button class="btn sm" data-x="' + x.id + '" data-m="dl">Stiahnuť</button>' + (canShareFiles ? '<button class="btn sm pri" data-x="' + x.id + '" data-m="sh">Zdieľať</button>' : '') + '</div>').join('') + '</div>';
    const m = modal('Export', body, []);
    m.el.querySelectorAll('button[data-x]').forEach(bt => bt.onclick = async () => {
      await save(true);
      const x = bt.dataset.x; let name, data, mime = 'text/plain';
      if (x === 'zip') { name = (b.indexOf(sv.date) >= 0 ? b : b + '_' + sv.date) + '.zip'; data = WT.zip(WT.therionBundle(sv).concat(await photoEntries(sv, ''))); mime = 'application/zip'; }
      else if (x === 'zipL') {
        const c = connection(), z = WT.linkedBundle(c), ph = [];
        for (const [k, mm] of c.members.entries()) ph.push(...await photoEntries(mm.s, z.dirs[k] + '/'));
        name = z.name + '.zip'; data = WT.zip(z.files.concat(ph)); mime = 'application/zip';
      }
      else if (x === 'thL') { const z = WT.linkedTherion(connection()); name = z.name + '.th'; data = z.text; }
      else if (x === 'th') { name = b + '.th'; data = WT.toTherion(sv); }
      else if (x === 'txt') { name = b + '_pockettopo.txt'; data = WT.toPocketTopo(sv); }
      else { name = b + '.webtopo.json'; data = JSON.stringify(sv); mime = 'application/json'; }
      if (bt.dataset.m === 'sh') await share(name, data, mime); else download(name, data, mime);
    });
  }
  // fotky merania do balíka: _data/<bod>_<poradie>.jpg (ako v .th a .th2)
  async function photoEntries(s, prefix) {
    const out = [];
    for (const [id, path] of WT.photoFiles(s)) {
      const r = await DB.getPhoto(id).catch(() => null);
      if (r && r.blob) out.push({ name: prefix + path, data: new Uint8Array(await r.blob.arrayBuffer()) });
    }
    return out;
  }
  // fotky importovaného merania dostanú nové id (meranie je kópia; zmazanie jedného nezmaže fotky druhého)
  async function rekeyPhotos(s, getData) {
    let n = 0, miss = 0;
    const files = WT.photoFiles(s);
    for (const note of s.notes || []) for (const key of ['photos', 'audio']) {
      const keep = [];
      for (const ph of note[key] || []) {
        const blob = await getData(ph, files.get(ph.id));
        if (!blob) { miss++; continue; }
        const id = WT.uid();
        await DB.putPhoto({ id, sid: s.id, blob, type: ph.type, t: Date.now() });
        keep.push(Object.assign({}, ph, { id })); n++;
      }
      note[key] = keep;
    }
    return { n, miss };
  }
  // balík pre Therion z WebTopo (záloha .webtopo.json + fotky v _data) – nové meranie aj s fotkami
  async function importBundle(files) {
    const jn = [...files.keys()].filter(k => /\.webtopo\.json$/i.test(k)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
    const dir = jn.slice(0, jn.lastIndexOf('/') + 1);
    const s = WT.fromJSON(new TextDecoder().decode(files.get(jn)));
    s.id = WT.uid();
    const r = await rekeyPhotos(s, async (ph, path) => { const d = path && files.get(dir + path); return d ? new Blob([d], { type: ph.type }) : null; });
    await openSurvey(s, true);
    closeAll();
    toast('Načítané z balíka: ' + WT.stats(s).legs + ' ťahov' + (r.n ? ', ' + r.n + (r.n === 1 ? ' fotka/nahrávka' : ' fotky a nahrávky') : '') + (r.miss ? ' · chýba ' + r.miss : ''), 'ok');
  }
  function importFile() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,.txt,.top,.zip,.tdr,application/json,text/plain,application/zip,application/octet-stream';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        if (/\.top$/i.test(f.name)) throw new Error('Binárny .top zatiaľ neviem – v PocketTopo použi Export → Therion (.txt)');
        const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
        if (head[0] === 0x50 && head[1] === 0x4b) {
          const files = await WT.unzip(await f.arrayBuffer());
          if (files.has('survey.sql')) await importTopoDroidZip(files);
          else if ([...files.keys()].some(k => /\.webtopo\.json$/i.test(k))) await importBundle(files);
          else throw new Error('V zipe nie je meranie (ani archív TopoDroidu, ani balík WebTopo)');
          return;
        }
        if (/\.tdr(\.bck\d*)?$/i.test(f.name) || head[0] === 0x56) { importTdr(new Uint8Array(await f.arrayBuffer())); return; }
        const text = await f.text();
        const s = text.trim()[0] === '{' ? WT.fromJSON(text) : WT.fromPocketTopo(text, f.name.replace(/\.[^.]+$/, ''));
        if (!s.shots.length) throw new Error('V súbore som nenašiel žiadne zámery');
        if (text.trim()[0] === '{') {   // záloha .json: fotky z tohto telefónu sa skopírujú, ak ešte sú
          s.id = WT.uid();
          await rekeyPhotos(s, async ph => { const r = await DB.getPhoto(ph.id).catch(() => null); return r && r.blob; });
        }
        await openSurvey(s, true);
        closeAll();
        toast('Načítané: ' + WT.stats(s).legs + ' ťahov, ' + (s.sketch.plan.length + s.sketch.elev.length) + ' čiar náčrtu', 'ok');
      } catch (e) { toast('Import zlyhal: ' + e.message, 'bad'); }
    };
    inp.click();
  }

  // TopoDroid → Export → Archív (zip): údaje, pôdorys a rozvinutý rez ako nové meranie
  async function importTopoDroidZip(files) {
    const { s, cnt, sum } = await WT.fromTopoDroid(files);
    await openSurvey(s, true);
    closeAll();
    const st = WT.stats(s), skip = [];
    if (cnt.deleted) skip.push(cnt.deleted + ' zmazané/kontrolné'); if (cnt.blank) skip.push(cnt.blank + ' nepriradené'); if (cnt.back) skip.push(cnt.back + ' spätné');
    if (sum.other) skip.push(sum.other + ' rezy');
    toast('TopoDroid: ' + st.legs + ' ťahov, ' + (s.shots.length - st.legs) + ' zámerov, náčrt ' + (sum.lines + sum.areas) + ' čiar a ' + sum.points + ' značiek' +
      (skip.length ? ' · vynechané: ' + skip.join(', ') : ''), 'ok');
  }
  // samostatný náčrt .tdr do otvoreného merania: čiary sa ukotvia k staniciam s rovnakým názvom
  function importTdr(bytes) {
    if (!sv) throw new Error('Najprv otvor meranie');
    const t = WT.parseTdr(bytes), r = WT.tdrStrokes(t, sv, WT.compute(sv));
    if (!r.proj) throw new Error('Náčrt je rez – načítať sa dá pôdorys a rozvinutý rez');
    if (!r.strokes.length) throw new Error(t.stations.size ? 'Stanice náčrtu (' + [...t.stations.keys()].slice(0, 4).join(', ') + '…) nie sú v otvorenom meraní – načítaj celý archív zip z TopoDroidu' : 'V náčrte nie je nič na načítanie');
    const v = r.proj === 'plan' ? planView : elevView;
    v.pushUndo(sv.sketch[r.proj].slice());
    const sc = sv.act && sv.act[r.proj];
    sv.sketch[r.proj] = sv.sketch[r.proj].concat(r.strokes.map(x => (sc ? Object.assign(x, { sc }) : x)));
    changed(true); closeAll();
    showView(r.proj === 'plan' ? 'vPlan' : 'vElev'); v.fit && v.fit();
    toast('Náčrt z TopoDroidu do ' + (r.proj === 'plan' ? 'pôdorysu' : 'rezu') + ': ' + (r.lines + r.areas) + ' čiar, ' + r.points + ' značiek' +
      (r.matched ? '' : ' (podľa počiatočnej stanice)'), 'ok');
  }

  function settingsDialog() {
    const body = '<div class="grid2"><label>Tolerancia dĺžky [m]<input id="sTolD" inputmode="decimal" value="' + S.tolD + '"></label>' +
      '<label>Tolerancia uhla [°]<input id="sTolA" inputmode="decimal" value="' + S.tolA + '"></label></div>' +
      '<label>Ťah = koľko zhodných zámerov za sebou<select id="sLeg"><option value="3">3 (ako PocketTopo)</option><option value="2">2</option><option value="0">vypnuté (ťahy ručne)</option></select></label>' +
      '<label>Automatické rozvinutie nového ťahu<select id="sAutoExt"><option value="azimuth">podľa azimutu: 15–165° doprava, 195–345° doľava (pri S a J ±15° ako predošlý)</option><option value="prev">ako predošlý ťah</option></select></label>' +
      '<label>Odbočka zo staršej stanice<select id="sBr"><option value="series">nová séria (1.3 → 2.1)</option><option value="continue">pokračovať číslovanie</option></select></label>' +
      '<label>Písmo tabuľky<select id="sFont"><option value="s">malé</option><option value="m">stredné</option><option value="l">veľké</option></select></label>' +
      '<label>Hrúbka pera<select id="sPen"><option value="1">tenké</option><option value="2">stredné</option><option value="3">hrubé</option></select></label>' +
      '<label class="check"><input type="checkbox" id="sWakeDev"' + (S.wakeDev ? ' checked' : '') + '> Kým je prístroj pripojený, nezhasínať obrazovku (spojenie nevypadne, DistoX sa nevypne a netreba znova zadávať PIN)</label>' +
      '<label class="check"><input type="checkbox" id="sSound"' + (S.sound ? ' checked' : '') + '> Zvuk pri meraní</label>' +
      '<label class="check"><input type="checkbox" id="sVib"' + (S.vib ? ' checked' : '') + '> Vibrácia pri meraní</label>' +
      '<label class="check"><input type="checkbox" id="sSpl"' + (S.sketchSplays ? ' checked' : '') + '> Zámery v náčrte</label>' +
      '<label class="check"><input type="checkbox" id="sLbl"' + (S.labels ? ' checked' : '') + '> Názvy staníc v náčrte</label>' +
      '<label class="check"><input type="checkbox" id="sHide"' + (S.hideSplays ? ' checked' : '') + '> Skryť zámery v tabuľke</label>';
    const m = modal('Nastavenia', body, [
      { label: 'Zrušiť' },
      { label: 'Uložiť', cls: 'pri', onClick: el => {
        const tolD = num(el.querySelector('#sTolD').value), tolA = num(el.querySelector('#sTolA').value);
        if (!(tolD > 0 && tolD < 1) || !(tolA > 0 && tolA < 10)) throw new Error('Tolerancie: dĺžka 0–1 m, uhol 0–10°');
        Object.assign(S, { tolD, tolA, legShots: +el.querySelector('#sLeg').value, branch: el.querySelector('#sBr').value, autoExt: el.querySelector('#sAutoExt').value,
          font: el.querySelector('#sFont').value, pen: +el.querySelector('#sPen').value,
          wakeDev: el.querySelector('#sWakeDev').checked, sound: el.querySelector('#sSound').checked, vib: el.querySelector('#sVib').checked, sketchSplays: el.querySelector('#sSpl').checked,
          labels: el.querySelector('#sLbl').checked, hideSplays: el.querySelector('#sHide').checked });
        saveSettings(); applyWake(); sv.branch = S.branch; sv.next = WT.suggestNext(sv, sv.cur); renderAll();
      } }
    ]);
    const el = m.el;
    el.querySelector('#sLeg').value = String(S.legShots); el.querySelector('#sBr').value = S.branch; el.querySelector('#sAutoExt').value = S.autoExt;
    el.querySelector('#sFont').value = S.font; el.querySelector('#sPen').value = String(S.pen);
  }

  function helpDialog() {
    modal('O programe', '<div class="help">' +
      '<p class="copy">© 2026 Pavel Herich<br>Slovak Caves Administration / Slovak Speleological Society<br><span class="muted">WebTopo ' + APP_VERSION + ' · licencia GPL-3.0</span></p>' +
      '<p><b>Pripojenie.</b> Ťukni na <i>Pripojiť</i> vpravo hore. DistoX2 najprv spáruj v systéme (PIN 0000), BLE prístroje nie. Prístroj vyberieš len prvýkrát; po výpadku aj po spustení appky sa pripája sám. Funguje v Chrome na Androide; iPhone nemá Web Serial ani Web Bluetooth.</p>' +
      '<p><b>Zámery.</b> Každý zámer ide z aktuálnej stanice (Od). Tri zhodné zámery za sebou (±5 cm, ±1,7°) sa spoja do ťahu Od → Do a aktuálnou stanicou sa stane Do. Štvrtý zhodný zámer ťah len spresní.</p>' +
      '<p><b>Stanice.</b> Nové meranie začína bodom 1, ďalej 2, 3… Ťukni na číslo stanice v poslednom riadku tabuľky (alebo na bod v náčrte): nastavíš, odkiaľ pokračuješ, a názov ďalšej stanice. Odbočka zo staršej stanice dostane ďalšie voľné číslo; pri názvoch so sériou (1.3) začne novú sériu (2.1).</p>' +
      '<p><b>Tabuľka.</b> Ťuknutie na riadok ho označí (aj v náčrte). Šípka ▸ otvorí menu bodu; jej dlhé podržanie (alebo Označiť v menu) zapne označovanie viacerých riadkov – z 2 a viac zámerov spravíš ťah (upozorní na veľké rozdiely) alebo ich vymažeš. Šípka na konci riadku ťahu otvorí jeho menu: vybraný je bod zo stĺpca Od, na bod Do sa dá prepnúť; Pokračovať, Premenovať a Všetko odtiaľ platia pre vybraný bod. Dvojklik alebo dlhé podržanie na hodnote ju priamo upraví. Stĺpce: Od, Do, Azimut, Sklon, Dĺžka. Dole: + riadok pridá prázdny riadok na ručný zápis – keď má azimut, sklon a dĺžku, pridá sa sám (Ďalej alebo Hotovo na klávesnici, odchod z riadku alebo 2 s bez písania), + v riadku ho pridá hneď; Meranie otvorí Vlastnosti merania; vpravo krok späť a tam. Šípka ›/‹ na jeho konci je smer nového ťahu v reze. </p>' +
      '<p><b>Náčrt.</b> Predvolene posun, + a − priblížia a oddialia, pero kreslí. Ťuknutím na bod otvoríš jeho menu: + Scrap založí od bodu nový scrap nad alebo pod aktívnym (ostatné sa zošednú). Dlhé podržanie bodu iného scrapu ho prepne; prepne ho aj Pokračovať z bodu. Rozvinúť ‹ › sa riadi smerom polygónu na obrazovke. Terčík dá aktívny bod do stredu (priblíženie ostane), tlačidlo vedľa neho ukáže celé.</p>' +
      '<p><b>Priečny rez.</b> Ikonka rezu hore na ploche (vedľa späť a tam): dva ťuky cez chodbu a tretí, kam rez umiestniť; meno = najbližší bod + a, b, c…; ukáže sa rozsah z čiar náčrtu a pri bode (do 1 m) aj bod so zámermi do 1,5 m od roviny rezu. Rez bodu: ikonka v hlavičke menu bodu a jeden ťuk. Obrys dokresli perom. Do Therionu ide každý rez ako samostatný scrap.</p>' +
      '<p><b>Poznámky a foto.</b> Dlhé podržanie na ploche náčrtu alebo ikonka foto+ hore na ploche a ťuk pridá na miesto ikonku s popisom, fotkami a nahrávkami (diktafón); ťuk na bod a ikonka v hlavičke menu bodu pridá poznámku k bodu. Fotky sa ukladajú v plnej veľkosti v telefóne. Do Therionu: fotky v _data podľa najbližšieho bodu, popis bodu v .th (station), miesto v .th2 ako remark a photo.</p>' +
      '<p><b>Therion.</b> Export → Balík pre Therion: .th, .th2 s vloženým .xvi podkladom pre xtherion a PocketTopo .txt (xtherion ho importuje ako doteraz). Import vie načítať PocketTopo .txt, zálohu .json a TopoDroid: archív .zip (Export → Archív) ako nové meranie s pôdorysom a rozvinutým rezom, samostatný náčrt .tdr do otvoreného merania s rovnakými stanicami.</p>' +
      '<p><b>Kalibrácia DistoX.</b> Menu → Kalibrácia DistoX: Zapnúť CAL, 56 meraní (14 smerov × displej hore, vpravo, dole, vľavo), Vypočítať (kvalita pod 0,5), Zapísať do DistoX. Pôvodné koeficienty sa uložia a dajú sa vrátiť.</p>' +
      '<p><b>GPS.</b> Pri Novom meraní alebo vo Vlastnostiach merania: Odčítať GPS (WGS 84) bodu napojenia. Loch podľa neho napojí meranie na model, ak nie je napojené na bod.</p>' +
      '<p><b>Spojené merania.</b> Vo Vlastnostiach merania: Bod napojenia (ktorákoľvek stanica merania), Napojené na (meranie → stanica alebo bod modelu v Lochu) a Ďalšie spojenia pre slučky. 3D ukáže spojené merania fialovo a uzáver slučky červeno; polohy sa nevyrovnávajú. Export → Balík spojených meraní dá Therionu všetky merania s equate – ten slučku vyrovná aj s kresbou.</p>' +
      '<p><b>3D.</b> Štvrtá záložka: ťahanie otáča, dva prsty približujú, dvojité ťuknutie ukáže celé. Dole Pôdorys, Bokom a tie isté tlačidlá ako v náčrte. Hore je dĺžka a denivelácia (' + UPDN + '), pod ňou výška nad a pod bodom napojenia.</p>' +
      '<p><b>Loch.</b> Menu → Zobraz v 3D v Lochu: všetky merania sa po každom zámere ukážu v 3D modeli, každé napojené na bod modelu, na stanicu iného merania (pri založení, vo Vlastnostiach merania alebo ťuknutím v Lochu) alebo podľa GPS bodu napojenia.</p>' +
      '<p><b>Offline.</b> Po prvom otvorení funguje bez signálu. Dáta sa ukladajú v telefóne po každom zámere; pravidelne si rob export.</p>' +
      '</div>', [{ label: 'Rozumiem', cls: 'pri' }]);
  }

  async function applyWake() {
    try {
      const want = S.wake || (S.wakeDev && dev && dev.state === 'on');
      if (want && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        if (!window._wl) { window._wl = await navigator.wakeLock.request('screen'); window._wl.addEventListener('release', () => { window._wl = null; }); }
      } else if (window._wl) { await window._wl.release(); window._wl = null; }
    } catch (e) { /* nepodporované */ }
  }
  function menuDialog() {
    const st = WT.stats(sv);
    const rl = WT.relief(sv, geo);
    const m = modal('WebTopo ' + APP_VERSION, '<p class="muted">' + esc(sv.name) + ' · ' + st.legs + ' ťahov · ' + WT.fmt(st.len, 1) + ' m · denivelácia ' + WT.fmt(rl.range, 1) + ' m (+' + WT.fmt(rl.up, 1) + ' / −' + WT.fmt(-rl.down, 1) + ' od ' + esc(sv.start) + ')</p>', [
      { label: 'Merania', onClick: () => { surveysDialog(); } },
      { label: 'Vlastnosti merania', onClick: () => { surveyProps(); } },
      { label: 'Prístroj', onClick: () => { deviceDialog(); } },
      { label: 'Kalibrácia DistoX', onClick: () => { calDialog(); } },
      { label: 'Export', cls: 'pri', onClick: () => { exportDialog(); } },
      { label: 'Zobraz v 3D v Lochu', href: lochUrl(), target: 'loch', onClick: () => { publishLive(); } },
      { label: 'Import (TopoDroid, PocketTopo, .json)', onClick: () => { importFile(); } },
      { label: 'Nastavenia', onClick: () => { settingsDialog(); } },
      { label: (S.wake ? '☑' : '☐') + ' Nezhasínať obrazovku', onClick: () => { S.wake = !S.wake; saveSettings(); applyWake(); toast(S.wake ? 'Obrazovka ostane zapnutá' : 'Obrazovka môže zhasnúť'); } },
      { label: 'O programe', onClick: () => { helpDialog(); } }
    ]);
    m.el.querySelector('.sh-f').classList.add('vert'); m.el.querySelector('.sheet').classList.add('menu');
  }

  // ============================== zapojenie UI ==============================
  function showView(id) {
    curView = id;
    if (id !== 'vData' && multi) exitMulti();
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
    document.querySelectorAll('#tabs [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === id));
    document.body.classList.toggle('sketching', id === 'vPlan' || id === 'vElev');
    document.body.classList.toggle('dataview', id === 'vData');
    document.body.classList.toggle('view3d', id === 'v3D');
    if (id === 'v3D') {
      if (!view3d) view3d = new View3D($('#cv3D')); else { view3d.resize(); if (view3d.svId !== sv.id && view3d.W) view3d.fit(); view3d.requestRender(); }
      loadOthers().then(() => view3d && view3d.linksLoaded());
    }
    const pal = document.getElementById('palette'); if (pal) pal.hidden = true;
    const v = id === 'vPlan' ? planView : id === 'vElev' ? elevView : null;
    if (v) { v.resize(); if (!v.v) v.fit(); v.requestRender(); syncTools(); }
  }
  function activeSketch() { return curView === 'vPlan' ? planView : curView === 'vElev' ? elevView : null; }
  function syncTools() {
    const v = activeSketch(); if (!v) return;
    document.querySelectorAll('#tools [data-col]').forEach(b => b.classList.toggle('on', b.dataset.col === v.col));
    const pen = $('#tPen');
    pen.classList.toggle('on', v.tool === 'pen'); pen.style.setProperty('--c', PEN[v.col]);
    if (v.tool !== 'pen') $('#palette').hidden = true;
    document.querySelectorAll('#tools [data-tool]').forEach(b => b.classList.toggle('on', v.tool === b.dataset.tool));
    for (const w of [planView, elevView]) {
      const h = w.cv.parentElement.querySelector('.skh');
      h.querySelector('.skX').classList.toggle('on', w.tool === 'xsec'); h.querySelector('.skN').classList.toggle('on', w.tool === 'note');
    }
  }

  // ============================== 3D náhľad ==============================
  // Ortografický pohľad na polygón merania: ťahanie otáča, dva prsty približujú a posúvajú, dvojklik = celé.
  class View3D {
    constructor(cv) {
      this.cv = cv; this.c = cv.getContext('2d');
      this.yaw = -25; this.pitch = 35; this.scale = 0; this.ctr = [0, 0, 0]; this.pan = [0, 0];
      this.ptr = new Map(); this.raf = 0; this.lastTap = null; this.down = null; this.anim = 0;
      // dvojité ťuknutie: nový stred otáčania (bod, ťah, zámer alebo miesto v rovine obrazovky)
      cv.addEventListener('pointerdown', e => {
        try { cv.setPointerCapture(e.pointerId); } catch (er) { /* */ }
        this.ptr.set(e.pointerId, [e.offsetX, e.offsetY]); this.gest = null; this.stop();
        const now = Date.now(), L = this.lastTap, x = e.offsetX, y = e.offsetY;
        if (this.ptr.size !== 1) { this.down = null; this.lastTap = null; return; }
        this.down = { t: now, x, y, moved: 0 };
        if (L && now - L.t < 320 && Math.hypot(x - L.x, y - L.y) < 30) { this.lastTap = null; this.down = null; this.dbl = true; this.goTo(this.pick(x, y)); }
      });
      cv.addEventListener('pointermove', e => this.move(e));
      const up = e => {
        this.ptr.delete(e.pointerId); this.gest = null;
        const D = this.down, now = Date.now();
        if (!this.ptr.size) {
          this.lastTap = D && now - D.t < 300 && D.moved < 10 ? { t: now, x: D.x, y: D.y } : null;
          this.down = null; this.dbl = false;
        }
      };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
      new ResizeObserver(() => this.resize()).observe(cv.parentElement);
    }
    resize() {
      const r = this.cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      if (r.width < 2 || r.height < 2) return;
      this.W = r.width; this.H = r.height;
      this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
      this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px';
      this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!this.scale) this.fit(); else this.requestRender();
    }
    requestRender() { if (!this.raf && curView === 'v3D') this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
    move(e) {
      const prev = this.ptr.get(e.pointerId); if (!prev) return;
      const cur = [e.offsetX, e.offsetY]; this.ptr.set(e.pointerId, cur);
      if (this.down) this.down.moved = Math.max(this.down.moved, Math.hypot(cur[0] - this.down.x, cur[1] - this.down.y));
      if (this.dbl) return;
      if (this.ptr.size === 1) {
        if (cur[0] === prev[0] && cur[1] === prev[1]) return;
        this.yaw += (cur[0] - prev[0]) * 0.45; this.pitch = Math.max(-90, Math.min(90, this.pitch + (cur[1] - prev[1]) * 0.45));
      } else if (this.ptr.size === 2) {
        const [a, b] = [...this.ptr.values()], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (this.gest) { this.pan[0] += mid[0] - this.gest.mid[0]; this.pan[1] += mid[1] - this.gest.mid[1]; if (this.gest.dist > 0) this.zoom(dist / this.gest.dist, mid[0], mid[1]); this.fold(); }
        this.gest = { mid, dist };
      }
      this.requestRender();
    }
    zoom(f, x, y) {
      const cx = this.W / 2 + this.pan[0], cy = this.H / 2 + this.pan[1];
      this.pan[0] += (x - cx) * (1 - f); this.pan[1] += (y - cy) * (1 - f);
      this.scale *= f; this.fold(); this.requestRender();
    }
    // smery obrazovky v priestore: doprava a hore
    axes() {
      const y = this.yaw * Math.PI / 180, q = this.pitch * Math.PI / 180;
      return [[Math.cos(y), -Math.sin(y), 0], [Math.sin(y) * Math.sin(q), Math.cos(y) * Math.sin(q), Math.cos(q)]];
    }
    // miesto obrazovky (x, y) v rovine stredu otáčania
    unproj(x, y) {
      const [R, U] = this.axes(), a = (x - this.W / 2 - this.pan[0]) / this.scale, b = -(y - this.H / 2 - this.pan[1]) / this.scale;
      return this.ctr.map((v, k) => v + R[k] * a + U[k] * b);
    }
    // posun obrazu presunie stred otáčania na stred obrazovky (obraz neposkočí)
    fold() {
      if (!this.pan[0] && !this.pan[1]) return;
      this.ctr = this.unproj(this.W / 2, this.H / 2); this.pan = [0, 0];
    }
    // stanica (24 px), ťah (16 px), bočný zámer (12 px), inak miesto v rovine stredu otáčania
    pick(x, y) {
      const d = this.data(), dist = p => { const P = this.proj(p); return Math.hypot(P[0] - x, P[1] - y); };
      let best = null, bd = 24;
      for (const [, p] of d.st.concat(d.shown ? d.oSt : [])) { const e = dist(p); if (e < bd) { bd = e; best = p; } }
      if (best) return best.slice();
      const seg = (L, lim) => {
        let r = null, rd = lim;
        for (const [a, b] of L) {
          const A = this.proj(a), B = this.proj(b), dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy;
          const k = l2 ? Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / l2)) : 0, e = Math.hypot(A[0] + k * dx - x, A[1] + k * dy - y);
          if (e < rd) { rd = e; r = a.map((v, i) => v + (b[i] - v) * k); }
        }
        return r;
      };
      return seg(d.legs.concat(d.shown ? d.oLegs : []), 16) || (S.hideSplays ? null : seg(d.splays.concat(d.shown ? d.oSplays : []), 12)) || this.unproj(x, y);
    }
    stop() { if (this.anim) { cancelAnimationFrame(this.anim); this.anim = 0; } }
    // plynulý presun bodu p do stredu obrazovky, stane sa stredom otáčania
    goTo(p) {
      this.stop(); this.fold();
      const from = this.ctr.slice(), t0 = performance.now(), T = 260;
      const step = now => {
        const k = Math.min(1, (now - t0) / T), e = k * (2 - k);
        this.ctr = from.map((v, i) => v + (p[i] - v) * e);
        if (k < 1) this.anim = requestAnimationFrame(step);
        else this.anim = 0;
        if (curView === 'v3D') this.draw();
      };
      this.anim = requestAnimationFrame(step);
    }
    preset(yaw, pitch) { this.yaw = yaw; this.pitch = pitch; this.fit(); }
    // na aktuálnu stanicu, priblíženie ostane (ako v náčrte)
    center() {
      const P = geo && geo.pos.get(sv.cur);
      if (!P || !this.W || !this.scale) return this.fit();
      this.stop(); this.ctr = [P.x, P.y, P.z]; this.pan = [0, 0];
      this.requestRender();
    }
    // body hlavnej časti (spojenej s počiatočnou stanicou), pri spojených meraniach aj ich (posunuté k aktuálnemu)
    part(g, start, o, legs, splays, st) {
      const P0 = g.pos.get(start), comp = P0 ? P0.comp : 0, on = n => { const P = g.pos.get(n); return P && P.comp === comp; };
      for (const s of g.segs) {
        if (!on(s.from)) continue;
        const a = [s.p[0] + o[0], s.p[1] + o[1], s.e[1] + o[2]], b = [s.p[2] + o[0], s.p[3] + o[1], s.e[3] + o[2]];
        (s.kind === 'leg' ? legs : splays).push([a, b]);
      }
      for (const [n, P] of g.pos) if (P.comp === comp) st.push([n, [P.x + o[0], P.y + o[1], P.z + o[2]]]);
    }
    data() {
      const d = { legs: [], splays: [], st: [], oLegs: [], oSplays: [], oSt: [], cn: null, shown: false };
      this.part(geo, sv.start, [0, 0, 0], d.legs, d.splays, d.st);
      try { d.cn = connection(); } catch (e) { d.cn = null; }
      d.shown = !!d.cn && d.cn.members.length > 1 && S.v3Links !== false;
      if (d.shown) for (const m of d.cn.members) if (m.s.id !== sv.id) this.part(m.g, m.s.start, m.off, d.oLegs, d.oSplays, d.oSt);
      return d;
    }
    // ostatné merania načítané: pri inej zostave spojených meraní ukázať celé
    linksLoaded() {
      let sig = sv.id;
      try { sig = connection().members.map(m => m.s.id).join(','); } catch (e) { /* */ }
      if (sig !== this.sig) { this.sig = sig; this.fit(); } else this.requestRender();
    }
    fit() {
      this.stop(); this.svId = sv.id;
      const d = this.data(), pts = d.st.map(s => s[1]).concat(...d.splays, d.oSt.map(s => s[1]), ...d.oSplays);
      if (!pts.length || !this.W) { this.scale = this.scale || 20; this.requestRender(); return; }
      const lo = [0, 1, 2].map(k => Math.min(...pts.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])));
      this.ctr = lo.map((v, k) => (v + hi[k]) / 2); this.pan = [0, 0];
      const ext = Math.max(2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
      this.scale = Math.min(this.W, this.H - 90) * 0.85 / ext;
      this.requestRender();
    }
    proj(p) {
      const y = this.yaw * Math.PI / 180, q = this.pitch * Math.PI / 180;
      const x0 = p[0] - this.ctr[0], y0 = p[1] - this.ctr[1], z0 = p[2] - this.ctr[2];
      const sx = x0 * Math.cos(y) - y0 * Math.sin(y), fy = x0 * Math.sin(y) + y0 * Math.cos(y);
      const sy = fy * Math.sin(q) + z0 * Math.cos(q), depth = fy * Math.cos(q) - z0 * Math.sin(q);
      return [this.W / 2 + this.pan[0] + sx * this.scale, this.H / 2 + this.pan[1] - sy * this.scale, depth];
    }
    draw() {
      const c = this.c, W = this.W, H = this.H;
      if (!W) return;
      c.fillStyle = '#0d161d'; c.fillRect(0, 0, W, H);
      const d = this.data();
      if (!d.legs.length && !d.splays.length) {
        c.fillStyle = '#8aa0b0'; c.font = '15px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('Zatiaľ žiadne zámery', W / 2, H / 2); c.textAlign = 'left'; return;
      }
      const zs = d.st.map(s => s[1][2]), zmin = Math.min(...zs), zmax = Math.max(...zs), zr = Math.max(zmax - zmin, 0.01);
      const col = z => 'hsl(' + Math.round((1 - (z - zmin) / zr) * 240) + ',85%,58%)';
      c.lineCap = 'round';
      // spojené merania: pod aktuálnym, jednou tlmenou farbou
      if (d.shown) {
        const line = (L, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); for (const [a, b] of L) { const A = this.proj(a), B = this.proj(b); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); } c.stroke(); };
        if (!S.hideSplays) line(d.oSplays, 'rgba(185,163,227,.28)', 1);
        line(d.oLegs, '#b9a3e3', 2);
        c.fillStyle = '#b9a3e3';
        for (const [, p] of d.oSt) { const P = this.proj(p); c.beginPath(); c.arc(P[0], P[1], 1.8, 0, 7); c.fill(); }
      }
      c.strokeStyle = 'rgba(190,205,215,.33)'; c.lineWidth = 1; c.beginPath();
      if (!S.hideSplays) for (const [a, b] of d.splays) { const A = this.proj(a), B = this.proj(b); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); }
      c.stroke();
      // ťahy od najvzdialenejších, farba podľa výšky
      const legs = d.legs.map(([a, b]) => { const A = this.proj(a), B = this.proj(b); return { A, B, z: (a[2] + b[2]) / 2, dep: (A[2] + B[2]) / 2 }; }).sort((u, v) => v.dep - u.dep);
      c.lineWidth = 2.4;
      for (const l of legs) { c.strokeStyle = col(l.z); c.beginPath(); c.moveTo(l.A[0], l.A[1]); c.lineTo(l.B[0], l.B[1]); c.stroke(); }
      // stanice a názvy (bez prekrývania)
      const boxes = [];
      c.font = '12px system-ui,sans-serif'; c.textBaseline = 'middle';
      for (const [n, p] of d.st) {
        const P = this.proj(p), cur = n === sv.cur;
        c.fillStyle = cur ? '#ffd54a' : '#e8eef2'; c.beginPath(); c.arc(P[0], P[1], cur ? 4.5 : 2.4, 0, 7); c.fill();
        if (cur) { c.strokeStyle = '#ffd54a'; c.lineWidth = 1.5; c.beginPath(); c.arc(P[0], P[1], 9, 0, 7); c.stroke(); }
        if (!S.labels && !cur) continue;
        const w = c.measureText(n).width, bx = [P[0] + 6, P[1] - 8, P[0] + 10 + w, P[1] + 8];
        if (!cur && boxes.some(b => bx[0] < b[2] && bx[2] > b[0] && bx[1] < b[3] && bx[3] > b[1])) continue;
        boxes.push(bx); c.fillStyle = cur ? '#ffd54a' : '#b9c8d2'; c.fillText(n, P[0] + 7, P[1]);
      }
      // spojenia (krúžok) a uzávery slučiek (červená čiara s dĺžkou)
      if (d.shown) {
        c.lineWidth = 1.5; c.strokeStyle = '#4dd0e1';
        for (const l of d.cn.links) { const A = this.proj(l.A); c.beginPath(); c.arc(A[0], A[1], 6.5, 0, 7); c.stroke(); }
        c.font = '12px system-ui,sans-serif'; c.textBaseline = 'middle';
        for (const l of d.cn.closures) {
          const A = this.proj(l.A), B = this.proj(l.B);
          c.strokeStyle = '#ff6b6b'; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); c.setLineDash([]);
          c.fillStyle = '#ff8a80'; c.fillText(WT.fmt(l.len, 2) + ' m', (A[0] + B[0]) / 2 + 6, (A[1] + B[1]) / 2);
        }
      }
      // smerová ružica: S (sever), V (východ), hore
      const gx = W - 40, gy = 48, L = 26, axis = (v, lbl, color) => {
        const o = this.proj(this.ctr), e = this.proj([this.ctr[0] + v[0] / this.scale * L, this.ctr[1] + v[1] / this.scale * L, this.ctr[2] + v[2] / this.scale * L]);
        const x = gx + e[0] - o[0], y = gy + e[1] - o[1];
        c.strokeStyle = color; c.lineWidth = 2; c.beginPath(); c.moveTo(gx, gy); c.lineTo(x, y); c.stroke();
        c.fillStyle = color; c.font = 'bold 12px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText(lbl, gx + (x - gx) * 1.3, gy + (y - gy) * 1.3); c.textAlign = 'left';
      };
      axis([0, 1, 0], 'S', '#ff6b6b'); axis([1, 0, 0], 'V', '#9ecbff'); axis([0, 0, 1], '↑', '#c8d6df');
      // mierka ako v náčrte (vľavo dole, plný pásik), farby obrátené pre tmavé pozadie
      const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
      const bar = steps.find(x => x * this.scale >= 60) || 1000, bw = bar * this.scale;
      c.fillStyle = '#c8d6df'; c.fillRect(12, H - 18, bw, 4);
      c.font = '12px system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText(bar + ' m', 12, H - 28);
      const rl = WT.relief(sv, geo), st = WT.stats(sv);
      c.fillStyle = '#e8eef2'; c.font = '13px system-ui,sans-serif'; c.textBaseline = 'top';
      // dvojšípka kreslená čiarou v hrúbke písma (znak ↕ sa v Androide môže ukázať ako emoji)
      const t1 = sv.name + ' · ' + WT.fmt(st.len, 1) + ' m · ', w1 = c.measureText(t1).width;
      c.fillText(t1, 12, 12);
      const ax = 12 + w1 + 3, ay0 = 14.5, ay1 = 24.5, hw = 2.1;
      c.strokeStyle = '#e8eef2'; c.lineWidth = 1.1; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
      c.moveTo(ax, ay0); c.lineTo(ax, ay1);
      c.moveTo(ax - hw, ay0 + hw); c.lineTo(ax, ay0); c.lineTo(ax + hw, ay0 + hw);
      c.moveTo(ax - hw, ay1 - hw); c.lineTo(ax, ay1); c.lineTo(ax + hw, ay1 - hw);
      c.stroke();
      c.fillText(WT.fmt(rl.range, 1) + ' m', ax + 6.5, 12);
      c.fillStyle = '#8aa0b0'; c.fillText('+' + WT.fmt(rl.up, 1) + ' / −' + WT.fmt(-rl.down, 1) + ' m od ' + sv.start, 12, 30);
      // prepínač spojených meraní, pod ním uzávery a problémy
      const n = d.cn ? d.cn.members.length - 1 : 0, chip = $('#v3Links'), on = S.v3Links !== false;
      const key = n + ':' + on;
      if (chip.dataset.k !== key) { chip.dataset.k = key; chip.hidden = !n; chip.textContent = (on ? '✓ ' : '') + nMerani(n); chip.classList.toggle('off', !on); }
      if (d.shown) {
        let y = 88; c.font = '12px system-ui,sans-serif';
        const nm = id => (d.cn.members.find(m => m.s.id === id) || { s: { name: '?' } }).s.name;
        for (const l of d.cn.closures.slice(0, 3)) { c.fillStyle = '#ff8a80'; c.fillText('uzáver ' + l.as + '@' + nm(l.a) + ' = ' + l.bs + '@' + nm(l.b) + ': ' + WT.fmt(l.len, 2) + ' m', 12, y); y += 17; }
        for (const p of d.cn.problems.slice(0, 2)) { c.fillStyle = '#ffb74d'; c.fillText(p, 12, y); y += 17; }
      }
      c.textBaseline = 'alphabetic';
    }
  }
  let view3d = null;

  let planView, elevView;
  function init() {
    $('#btnMenu').innerHTML = ICON.menu;
    const tools = $('#tools');
    tools.innerHTML = '<div id="palette" class="ts" hidden>' + WT.COLORS.map(c => '<button class="tb col" data-col="' + c + '" title="' + PEN_SK[c] + '" style="--c:' + PEN[c] + '"><i></i></button>').join('') + '</div>' +
      '<button class="tb col pen ts" id="tPen" title="Pero – ťukni znova pre farbu" style="--c:' + PEN.black + '"><i></i><span>▴</span></button>' +
      '<button class="tb ts" data-tool="pan" title="Posun">' + ICON.hand + '</button>' +
      '<button class="tb ts" data-tool="erase" title="Guma">' + ICON.erase + '</button>' +

      '<button class="tb tx t3" id="t3Top" title="Pohľad zhora">Pôdorys</button>' +
      '<button class="tb tx tdv" id="tAddRow" title="Nový zámer zapísaný ručne">+ riadok</button>' +
      '<button class="tb tx tdv" id="tSurvey" title="Vlastnosti merania">Meranie</button>' +
      '<button class="tb tx t3" id="t3Side" title="Pohľad zboku">Bokom</button>' +
      '<button class="tb" id="tZin" title="Priblížiť">' + ICON.zin + '</button>' +
      '<button class="tb" id="tZout" title="Oddialiť">' + ICON.zout + '</button>' +
      '<button class="tb" id="tCenter" title="Na aktuálnu stanicu">' + ICON.target + '</button>' +
      '<button class="tb" id="tFit" title="Celý náčrt">' + ICON.fit + '</button>' +
      '<button class="tb tdv" id="tDUndo" title="Krok späť" aria-label="Krok späť" disabled>' + ICON.undo + '</button>' +
      '<button class="tb tdv" id="tDRedo" title="Krok tam" aria-label="Krok tam" disabled>' + ICON.redo + '</button>';
    planView = new SketchView($('#cvPlan'), 'plan');
    elevView = new SketchView($('#cvElev'), 'elev');
    tools.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (curView === 'vData') {
        if (b.id === 'tAddRow') openEntry();
        else if (b.id === 'tSurvey') surveyProps();
        else if (b.id === 'tDUndo') histStep(-1, T_KINDS);
        else if (b.id === 'tDRedo') histStep(1, T_KINDS);
        return;
      }
      if (curView === 'v3D') {
        const w = view3d; if (!w) return;
        if (b.id === 't3Top') w.preset(0, 90);
        else if (b.id === 't3Side') w.preset(w.yaw, 0);
        else if (b.id === 'tZin') w.zoom(1.5, w.W / 2, w.H / 2);
        else if (b.id === 'tZout') w.zoom(1 / 1.5, w.W / 2, w.H / 2);
        else if (b.id === 'tCenter') w.center();
        else if (b.id === 'tFit') w.fit();
        return;
      }
      const v = activeSketch(); if (!v) return;
      const pal = $('#palette');
      if (b.id === 'tPen') { if (v.tool === 'pen') pal.hidden = !pal.hidden; else v.tool = 'pen'; syncTools(); return; }
      pal.hidden = true;
      if (b.dataset.col) { v.tool = 'pen'; v.col = b.dataset.col; }
      else if (b.dataset.tool) { v.tool = b.dataset.tool; v.xs = null; v.requestRender(); }
      else if (b.id === 'tCenter') v.center();
      else if (b.id === 'tFit') v.fit();
      else if (b.id === 'tZin') v.zoomAt(v.W / 2, v.H / 2, 1.5);
      else if (b.id === 'tZout') v.zoomAt(v.W / 2, v.H / 2, 1 / 1.5);
      syncTools();
    });
    document.querySelectorAll('#tabs [data-v]').forEach(b => { b.innerHTML = ICON[b.dataset.v]; b.onclick = () => showView(b.dataset.v); });
    $('#v3Links').onclick = () => { S.v3Links = S.v3Links === false; saveSettings(); if (view3d) view3d.fit(); };
    // na šírku: horné lišty ostávajú, spodné panely idú na fyzický spodok telefónu (bok obrazovky)
    let baseW = window.innerWidth, baseH = window.innerHeight, kbOn = false;
    const orient = () => {
      const ae = document.activeElement, ed = !!ae && (/^(INPUT|TEXTAREA)$/.test(ae.tagName) || ae.isContentEditable);
      if (window.innerWidth !== baseW) { baseW = window.innerWidth; baseH = window.innerHeight; kbOn = false; }
      // otvorená klávesnica: na výšku ostane na výšku; zmenší stránku, alebo ju len prekryje (vtedy je menší visualViewport)
      const vv = window.visualViewport;
      const small = window.innerHeight < baseH - 120 || (!!vv && vv.height < window.innerHeight - 120);
      // po potvrdení (pole zmizne) ostane stav klávesnice, kým sa naozaj nezavrie: appka sleduje viditeľnú časť a panely neprebliknú
      if (ed && small) kbOn = true; else if (!small) kbOn = false;
      if (!kbOn && !ed) { baseW = window.innerWidth; baseH = window.innerHeight; }
      const kb = kbOn;
      // klávesnica sa práve zavrela: riadok po potvrdení drží ešte chvíľu (posledné zmeny výšky)
      if (!kb && document.body.classList.contains('kb') && tblHold && !tblHold.live) tblHold.until = Math.max(tblHold.until, performance.now() + 600);
      document.body.classList.toggle('kb', kb);
      if (ae && ae.closest && ae.closest('#tentry')) scrollTableEnd();
      if (kb) return;
      // na šírku podľa natočenia telefónu, nie podľa tvaru okna: pri zatváraní klávesnice je okno na chvíľu širšie ako vyššie
      const o = screen.orientation, ang = o && typeof o.angle === 'number' ? o.angle : (typeof window.orientation === 'number' ? window.orientation : 90);
      const turned = o && o.type ? o.type.startsWith('landscape') : (typeof window.orientation === 'number' ? Math.abs(window.orientation) === 90 : true);
      const land = turned && window.innerWidth > window.innerHeight && window.innerHeight < 600;
      document.body.classList.toggle('land', land);
      document.body.classList.toggle('land-l', land && (ang === 270 || ang === -90));
    };
    window.addEventListener('resize', orient);
    stickTable();
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', orient);
    orient();
    $('#btnMenu').onclick = menuDialog;
    $('#devPill').onclick = deviceDialog;
    // tabuľka: klik = označiť, šípka = menu, dvojklik / dlhé podržanie na hodnote = priama úprava
    const tb = $('#tbody');
    let lp = null, downs = [];
    tb.addEventListener('pointerdown', e => {
      // dvojklik podľa stlačení (bunka sa môže medzi ťuknutiami prekresliť a prvý klik sa stratí)
      const dtd = e.target.closest('td[data-f]'), dtr = dtd && dtd.closest('tr');
      downs = downs.slice(-1).concat([{ id: dtr && dtr.dataset.id, f: dtd && dtd.dataset.f, t: performance.now() }]);
      const mn = e.target.closest('td.mn'), mtr = mn && mn.closest('tr');
      if (mn && mtr && mtr.dataset.id && !multi) {   // dlhé podržanie šípky = označovanie viacerých riadkov
        const me = { td: mn, x: e.clientX, y: e.clientY, fired: false };
        me.timer = setTimeout(() => { if (lp === me) { me.fired = true; vib(25); enterMulti(mtr.dataset.id); } }, 550);
        lp = me; return;
      }
      const td = e.target.closest('td[data-f]');
      if (!td || td.classList.contains('editing')) { lp = null; return; }
      const me = { td, x: e.clientX, y: e.clientY, fired: false };
      // po podržaní len zavibruje, úprava sa otvorí až po zdvihnutí prsta: natívne dlhé podržanie tak padne na bunku, nie na nové pole
      me.timer = setTimeout(() => { if (lp === me) { me.fired = true; me.edit = true; vib(25); } }, 550);
      lp = me;
    });
    const lpEdit = () => { if (lp && lp.fired && lp.edit && !lp.started) { lp.started = true; startEdit(lp.td); } };
    tb.addEventListener('pointermove', e => { if (lp && !lp.fired && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) { clearTimeout(lp.timer); lp = null; } });
    tb.addEventListener('pointerup', () => { if (lp && !lp.fired) clearTimeout(lp.timer); else lpEdit(); });
    tb.addEventListener('pointercancel', () => { if (lp && !lp.fired) { clearTimeout(lp.timer); lp = null; } else lpEdit(); });
    tb.addEventListener('contextmenu', e => e.preventDefault());
    // ťuknutie na okraj upravovanej bunky (aj dodatočný mousedown po dotyku) nesmie zobrať pole fokus
    tb.addEventListener('mousedown', e => {
      if (e.target.closest('td.editing') && !e.target.closest('input')) e.preventDefault();
      // počas úpravy ťuknutie na inú hodnotu fokus nezoberie: pri dvojitom ťuknutí sa úprava presunie bez zatvorenia klávesnice
      else if (editing && e.target.closest('td[data-f]')) e.preventDefault();
    });
    // natívne dlhé podržanie (ponuka, výber textu) len v textových poliach
    document.addEventListener('contextmenu', e => { if (!(e.target.closest && e.target.closest('input, textarea, [contenteditable]'))) e.preventDefault(); });
    tb.addEventListener('click', e => {
      if (e.target.closest('td.editing')) return;
      if (lp && lp.fired) { lp = null; return; }
      lp = null;
      const tr = e.target.closest('tr'); if (!tr || !tr.dataset.id) return;
      const sh = sv.shots.find(x => x.id === tr.dataset.id); if (!sh) return;
      if (multi) { if (multi.has(sh.id)) multi.delete(sh.id); else multi.add(sh.id); if (!multi.size) exitMulti(); else syncMulti(); return; }
      if (e.target.closest('td.mn')) { downs = []; select({ t: 'sh', id: sh.id }); if (sh.to) stationMenu(sh.to, sh); else splayMenu(sh); return; }
      const td = e.target.closest('td[data-f]'), [a, b] = downs;
      if (td && a && b && a.id === sh.id && b.id === sh.id && a.f === td.dataset.f && b.f === a.f && b.t - a.t < 450) { downs = []; startEdit(td); return; }
      // jedno ťuknutie na inú hodnotu počas úpravy: úprava sa ukončí, ak nepríde druhé ťuknutie
      if (td && editing) { clearTimeout(editEndT); editEndT = setTimeout(() => { if (editing) editing.inp.blur(); }, 400); }
      select({ t: 'sh', id: sh.id });
    });
    // nový riadok
    const order = ['#enTo', '#enA', '#enI', '#enD'];   // ako v zápisníku: od, do, azimut, sklon, dĺžka
    order.forEach((id, k) => $(id).addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (entryReady() || k === order.length - 1) { if (commitEntry(true)) $('#enA').focus({ preventScroll: true }); }
      else $(order[k + 1]).focus();
    }));
    order.forEach(id => $(id).addEventListener('input', () => {
      entryState(); clearTimeout(entryT);
      if (id !== '#enTo' && entryReady()) entryT = setTimeout(() => {
        const f = document.activeElement && document.activeElement.id;
        if (commitEntry(true) && ['enD', 'enA', 'enI'].includes(f)) $('#enA').focus({ preventScroll: true });
      }, ENTRY_WAIT);
    }));
    $('#enTo').addEventListener('focus', () => clearTimeout(entryT));   // ešte sa dopĺňa názov Do
    let entryTouch = 0;   // ťuknutie do riadku (napr. na Od alebo ›) ho nezatvorí
    $('#tentry').addEventListener('pointerdown', () => { entryTouch = performance.now(); });
    $('#tentry').addEventListener('focusout', e => {
      if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
      if (performance.now() - entryTouch < 600) return;
      if (entryReady()) commitEntry(true);
      // prázdny riadok zmizne, keď si ťukol inam; keď fokus zobral systém (Android zavrie klávesnicu), riadok ostane
      if (performance.now() - outsideTap < 600 && order.every(id => !$(id).value.trim())) $('#tentry').classList.remove('open');
    });
    // prázdny riadok, ktorý ostal otvorený bez fokusu, zmizne po ťuknutí inam
    let outsideTap = 0;
    document.addEventListener('pointerdown', e => {
      const te = $('#tentry');
      if (!te.classList.contains('open') || te.contains(e.target) || e.target.closest('#tAddRow')) return;
      outsideTap = performance.now();
      if (!te.contains(document.activeElement) && order.every(id => !$(id).value.trim())) te.classList.remove('open');
    }, true);
    $('#enAdd').onclick = () => commitEntry(true);
    $('#enFrom').onclick = stationDialog;
    $('#enExt').onclick = () => { sv.ext = sv.ext >= 0 ? -1 : 1; save(); renderHeader(); renderEntry(); };
    $('#mLeg').onclick = multiLeg; $('#mDel').onclick = multiDel; $('#mX').onclick = exitMulti;
    for (const s of document.querySelectorAll('.skh')) {
      s.querySelector('.skU').innerHTML = ICON.undo; s.querySelector('.skR').innerHTML = ICON.redo;
      const v = () => s.parentElement.id === 'vPlan' ? planView : elevView;
      s.querySelector('.skU').onclick = () => histStep(-1, skKinds(v().proj)); s.querySelector('.skR').onclick = () => histStep(1, skKinds(v().proj));
      s.querySelector('.skX').innerHTML = ICON.xsecS; s.querySelector('.skN').innerHTML = ICON.photoS;
      s.querySelector('.skX').onclick = () => {   // priečny rez: dva ťuky cez chodbu a tretí, kam ho umiestniť
        const w = v();
        if (w.tool === 'xsec') { w.tool = w.prevTool || 'pan'; w.xs = null; }
        else { if (w.tool !== 'note') w.prevTool = w.tool; w.tool = 'xsec'; w.xs = { taps: [], st: null }; toast('Priečny rez: ťukni na dva body cez chodbu, potom kam ho umiestniť'); }
        syncTools(); w.requestRender();
      };
      s.querySelector('.skN').onclick = () => {   // poznámka a foto: ťuk na miesto alebo na bod
        const w = v();
        if (w.tool === 'note') w.tool = w.prevTool || 'pan';
        else { if (w.tool !== 'xsec') w.prevTool = w.tool; w.tool = 'note'; w.xs = null; toast('Ťukni do náčrtu na miesto alebo na bod'); }
        syncTools(); w.requestRender();
      };
    }
    $('#emptyDev').onclick = deviceDialog;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { if (sv) save(true); return; }
      applyWake();
      if (dev && dev.waitVis && !dev.stopped) dev.open();
    });
    window.addEventListener('pagehide', () => { if (sv) save(true); });
    document.addEventListener('pointerdown', () => { if (S.sound && !actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* */ } } }, { once: true });
    renderDev();
    applyWake();
    if (window.visualViewport) {
      const vv = window.visualViewport, root = document.documentElement;
      const fitVV = () => { root.style.setProperty('--vvh', vv.height + 'px'); root.style.setProperty('--vvt', vv.offsetTop + 'px'); };
      vv.addEventListener('resize', () => { fitVV(); orient(); if (editing) requestAnimationFrame(() => editing && editVisible(editing.inp)); }); vv.addEventListener('scroll', fitVV); fitVV();
    }
  }

  // spúšťacia obrazovka: aspoň 1 s, potom zmizne (kliky neblokuje)
  const splashT0 = Date.now();
  function hideSplash() {
    const sp = document.getElementById('splash'); if (!sp) return;
    setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 500); }, Math.max(0, 1000 - (Date.now() - splashT0)));
  }
  async function start() {
    init();
    let list = [];
    try { list = await DB.all(); } catch (e) { toast('Úložisko nie je dostupné: ' + e.message, 'bad'); }
    let last = null;
    try { last = localStorage.getItem('wt.last'); } catch (e) { /* */ }
    let s = list.find(x => x.id === last) || list.sort((a, b) => b.modified - a.modified)[0];
    const isNew = !s;
    if (!s) s = WT.newSurvey('Meranie ' + WT.isoDate(Date.now()));
    await openSurvey(s, isNew);
    hideSplash();
    publishAll();
    if (S.devOK && DEV_TYPES[S.devType] && DEV_TYPES[S.devType].api !== 'none') {
      dev = makeDev(S.devType);
      dev.connect(false).then(renderDev).catch(() => { dev = null; renderDev(); });
    }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    window.WTapp = { orient: () => window.dispatchEvent(new Event('resize')), get survey() { return sv; }, get geo() { return geo; }, get sel() { return sel; }, onMeasurement, showView, get dev() { return dev; }, get cals() { return CALS; }, planView: () => planView, elevView: () => elevView, view3d: () => view3d };
  }
  start();
})();

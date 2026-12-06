/* WebTopo – jadro bez UI: protokoly prístrojov, merania, geometria, exporty/importy.
   Beží v prehliadači (window.WT) aj v Node (require) kvôli testom. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const COLORS = ['black', 'gray', 'brown', 'blue', 'red', 'green', 'orange'];
  const XVI_K = 200 / 2.54; // jednotiek XVI/th2 na meter (78,74 – ako PocketTopo podklad v xtherione a PreTherione)
  const SCRAP_SCALE_M = 10;  // dĺžka mierky v hlavičke scrapu: 10 m = 787,402 jednotky

  const norm360 = a => ((a % 360) + 360) % 360;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const pad2 = n => (n < 10 ? '0' : '') + n;
  function isoDate(ms) { const d = new Date(ms); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  // dátum z textu: 2026-12-01, 2026.12.01, 2026/12/01 alebo 1. 12. 2026 → '2026-12-01'; neplatný → null
  function parseDate(v) {
    const t = String(v || '').trim().replace(/\s+/g, '');
    let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(t), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return null;
    const D = new Date(Date.UTC(y, mo - 1, d));
    if (D.getUTCFullYear() !== y || D.getUTCMonth() !== mo - 1 || D.getUTCDate() !== d) return null;
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }
  function fmt(v, n) {
    const f = Math.pow(10, n);
    let r = Math.round(v * f) / f;
    if (r === 0) r = 0; // bez "-0.00"
    return r.toFixed(n);
  }
  function fmtAz(a) { let s = fmt(norm360(a), 2); if (s === '360.00') s = '0.00'; return s; }

  // ============================== Prístroje ==============================
  const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';
  const NUS_SVC = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
  const NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
  const UUID = {
    SPP: SPP_UUID, NUS_SVC, NUS_RX, NUS_TX,
    CC254X_SVC: '0000ffe0-0000-1000-8000-00805f9b34fb', CC254X_CHR: '0000ffe1-0000-1000-8000-00805f9b34fb',
    RN4870_SVC: '49535343-fe7d-4ae5-8fa9-9fafd205e455', RN4870_CHR: '49535343-1e4d-4bd9-ba61-23c647249616',
    SAP6_SVC: '137c4435-8a64-4bcb-93f1-3792c6bdc965', SAP6_CMD: '137c4435-8a64-4bcb-93f1-3792c6bdc967', SAP6_LEG: '137c4435-8a64-4bcb-93f1-3792c6bdc968',
    BRIC_MEAS: '000058d0-0000-1000-8000-00805f9b34fb', BRIC_PRIM: '000058d1-0000-1000-8000-00805f9b34fb',
    BRIC_META: '000058d2-0000-1000-8000-00805f9b34fb', BRIC_ERR: '000058d3-0000-1000-8000-00805f9b34fb', BRIC_TIME: '000058d4-0000-1000-8000-00805f9b34fb',
    BRIC_CTRL: '000058e0-0000-1000-8000-00805f9b34fb', BRIC_CTRL_CHR: '000058e1-0000-1000-8000-00805f9b34fb'
  };
  const DISTOX_CMD = { laserOn: 0x36, laserOff: 0x37, shot: 0x38, off: 0x34, calibOn: 0x31, calibOff: 0x30, silentOn: 0x33, silentOff: 0x32 };
  const SAP6_CMD = { laserOn: 0x36, laserOff: 0x37, shot: 0x38, off: 0x34 };
  const BRIC_CMD = { shot: 'shot', laserOn: 'laser', laserOff: 'laser', off: 'power off' };

  // Potvrdenie paketu DistoX: 0x55 + sekvenčný bit prijatého paketu.
  const distoxAck = b0 => (b0 & 0x80) | 0x55;

  // 8-bajtový paket DistoX (DistoX2/X310, DistoX A3, SAP5, vnútri DistoX BLE).
  function decodeDistoX(p) {
    const t = p[0] & 0x3f;
    if (t === 0x01) {
      const raw = ((p[0] & 0x40) ? 0x10000 : 0) + (p[1] | (p[2] << 8));
      const d = raw <= 100000 ? raw / 1000 : 100 + (raw - 100000) / 100; // nad 100 m rozlíšenie cm (X310)
      const a = (p[3] | (p[4] << 8)) * 180 / 32768;
      const c = p[5] | (p[6] << 8);
      const i = (c >= 32768 ? c - 65536 : c) * 90 / 16384;
      return { type: 'shot', d, a: norm360(a), i, roll: p[7] * 180 / 128 };
    }
    if (t === 0x02 || t === 0x03) return { type: 'calib' };
    if (t === 0x04) return { type: 'vector', back: !!(p[0] & 0x40) };
    if (t === 0x38) return { type: 'reply' };
    return { type: 'unknown' };
  }

  // Prúd bajtov zo sériového spojenia → pakety po 8 bajtov, s potvrdením a odfiltrovaním opakovaní.
  class DistoXStream {
    constructor() { this.buf = []; this.last = null; }
    push(bytes) {
      const out = [];
      for (let k = 0; k < bytes.length; k++) this.buf.push(bytes[k] & 0xff);
      while (this.buf.length >= 8) {
        const t = this.buf[0] & 0x3f;
        if (t !== 1 && t !== 2 && t !== 3 && t !== 4 && t !== 0x38) { this.buf.shift(); continue; } // resynchronizácia
        const p = Uint8Array.from(this.buf.splice(0, 8));
        const dup = !!this.last && this.last.every((v, k) => v === p[k]);
        this.last = p;
        const msg = decodeDistoX(p);
        out.push({ p, msg, dup, ack: msg.type === 'reply' ? null : distoxAck(p[0]) });
      }
      return out;
    }
  }

  // DistoX BLE: zápis je rámcovaný "data:" + dĺžka + obsah + CRLF.
  function distoxBleFrame(bytes) {
    const out = new Uint8Array(8 + bytes.length);
    out.set([0x64, 0x61, 0x74, 0x61, 0x3a, bytes.length], 0);
    out.set(bytes, 6);
    out.set([0x0d, 0x0a], 6 + bytes.length);
    return out;
  }
  // Notifikácia DistoX BLE (17 B): [0x01][8 B meranie][8 B vektor] alebo kalibrácia [0x02][8 B paket G][8 B paket M].
  // Potvrdenie jedno, podľa prvého paketu (TopoDroid DistoXBLEProtocol).
  function decodeDistoXBle(v) {
    if (v.length >= 9 && (v[0] === 0x01 || v[0] === 0x02)) {
      const p = v.slice(1, 9), out = { kind: v[0] === 0x01 ? 'shot' : 'calib', p, msg: decodeDistoX(p), ack: distoxAck(p[0]) };
      if (out.kind === 'calib' && v.length >= 17) {
        const g = decodeCalPacket(p), m = decodeCalPacket(v.slice(9, 17));
        if (g && m && g.kind === 'G' && m.kind === 'M') out.cal = { gx: g.x, gy: g.y, gz: g.z, mx: m.x, my: m.y, mz: m.z };
      }
      return out;
    }
    return { kind: 'other' };
  }
  // Cavway X1 (podľa TopoDroidu: CavwayProtocol, CavwayData, CavwayComm): BLE NUS, jeden 64-bajtový paket v notifikácii.
  // [0] 0x01 zámer, 0x02 kalibrácia (horná štvorica bitov 0 = dátový paket); [1] príznaky;
  // dĺžka = ([2]·65536 + [4][3]) / 1000 m, azimut = [6][5]·360/65536, sklon = so znamienkom [8][7]·360/65536,
  // natočenie = [10][9]·360/65536, čas [20..17] s. Potvrdenie: rámec „data:“ s bajtom [1] | 0x55, len nový paket.
  const CAVWAY_SIZE = 64;
  function decodeCavway(v) {
    if (v.length !== CAVWAY_SIZE || (v[0] & 0xf0) !== 0) return null;
    const u16 = k => v[k] | (v[k + 1] << 8), s16 = k => { const x = u16(k); return x >= 32768 ? x - 65536 : x; };
    return {
      kind: v[0] === 0x01 ? 'shot' : v[0] === 0x02 ? 'calib' : 'other', ack: (v[1] | 0x55) & 0xff,
      d: (v[2] * 65536 + u16(3)) / 1000, a: u16(5) * 360 / 65536, i: s16(7) * 360 / 65536, roll: u16(9) * 360 / 65536,
      t: (v[17] | (v[18] << 8) | (v[19] << 16) | (v[20] << 24)) >>> 0,
      scan: ((v[1] ^ 0x60) >> 5) & 0x03,   // 3 začiatok skenu, 2 pokračovanie, 0 bez skenu
      error: v[45] !== 0xff                 // chybové bajty 45–53 (G, M, sklon magnetického poľa, uhol)
    };
  }
  // Pamäť DistoX BLE (TopoDroid DistoXBLEComm): čítanie 0x3d adresa dĺžka, zápis 0x3e adresa dĺžka bajty (dĺžka 0–124),
  // odpoveď [0x3d|0x3e][adresa][dĺžka][bajty]. Stav na 0xC044, bit 0x20 = kalibračný režim; firmvér na 0xE000.
  const XBLE = { STATUS: 0xc044, CALIB_BIT: 0x20, FW: 0xe000 };
  const xbleReadCmd = (addr, len) => Uint8Array.of(0x3d, addr & 0xff, (addr >> 8) & 0xff, len);
  const xbleWriteCmd = (addr, d) => Uint8Array.from([0x3e, addr & 0xff, (addr >> 8) & 0xff, d.length].concat(Array.from(d)));
  function xbleReply(v) {
    if (v.length < 4 || (v[0] !== 0x3d && v[0] !== 0x3e)) return null;
    return { cmd: v[0], addr: v[1] | (v[2] << 8), data: Uint8Array.from(v.slice(4, 4 + v[3])) };
  }
  // SAP6 / DiscoX (caveble): [seq u8][azimut f32][sklon f32][roll f32][dĺžka f32], little-endian; ACK = 0x55 + seq
  function decodeSap6(v) {
    if (v.length < 17) return null;
    const dv = new DataView(v.buffer, v.byteOffset, v.byteLength);
    const seq = v[0];
    return { seq, a: norm360(dv.getFloat32(1, true)), i: dv.getFloat32(5, true), roll: dv.getFloat32(9, true), d: dv.getFloat32(13, true), ack: 0x55 + (seq & 1) };
  }
  // BRIC4/BRIC5: tri charakteristiky v poradí – primárna (čas, dĺžka, azimut, sklon), metadáta (index), chyby.
  function decodeBricPrimary(v) {
    if (v.length < 20) return null;
    const dv = new DataView(v.buffer, v.byteOffset, v.byteLength);
    return { d: dv.getFloat32(8, true), a: norm360(dv.getFloat32(12, true)), i: dv.getFloat32(16, true),
      time: dv.getUint16(0, true) + '-' + pad2(v[2]) + '-' + pad2(v[3]) + ' ' + pad2(v[4]) + ':' + pad2(v[5]) + ':' + pad2(v[6]) };
  }
  // metadáta: index (u32), dip, roll, počet vzoriek (u16 @16), typ (u8 @18: 0 zámer, 1 sken) – ako TopoDroid
  function decodeBricMeta(v) {
    if (v.length < 4) return null;
    return { idx: new DataView(v.buffer, v.byteOffset, v.byteLength).getUint32(0, true), scan: v.length > 18 && v[18] === 1 };
  }
  // chyby: dva záznamy [kód u8][hodnota f32][hodnota f32] na 0 a 9; zámer sa nezahodí (ako TopoDroid), len sa ohlási
  const BRIC_ERRS = ['', 'akcelerometer 1 mimo rozsahu', 'akcelerometer 2 mimo rozsahu', 'magnetometer 1 mimo rozsahu', 'magnetometer 2 mimo rozsahu',
    'nesúlad akcelerometrov', 'nesúlad magnetometrov', 'cieľ sa pohol', 'slabý odraz lasera', 'príliš silný odraz lasera', 'chyba vzoru lasera',
    'laser neodpovedal včas', 'chyba lasera', 'chybná správa lasera', 'rozdiel sklonu snímačov', 'rozdiel azimutu snímačov'];
  function decodeBricErr(v) {
    const e1 = v.length > 0 ? v[0] : 0, e2 = v.length > 9 ? v[9] : 0;
    const txt = [e1, e2].filter(e => e).map(e => BRIC_ERRS[e] || 'kód ' + e);
    return { e1, e2, text: [...new Set(txt)].join(', ') };
  }
  const hex = u8 => Array.from(u8, b => (b < 16 ? '0' : '') + b.toString(16)).join(' ');

  // ============================== Meranie (prieskum) ==============================
  function newSurvey(name) {
    const now = Date.now();
    return {
      v: 1, id: uid(), name: name || 'Meranie', created: now, modified: now, date: isoDate(now),
      decl: 0, team: '', comment: '', fix: null, attach: '', links: [], gps: null,
      start: '1', cur: '1', next: '2', ext: 1,
      shots: [], sketch: { plan: [], elev: [] }, notes: [], sections: [], log: [],
      scraps: { plan: [{ id: 'p1', name: '1', st: null }], elev: [{ id: 'e1', name: '1', st: null }] }, act: { plan: 'p1', elev: 'e1' }
    };
  }
  function normalizeSurvey(s) {
    const n = newSurvey(s.name);
    const out = Object.assign(n, s);
    out.sketch = Object.assign({ plan: [], elev: [] }, s.sketch || {});
    out.shots = (s.shots || []).map(x => Object.assign({ id: uid(), from: '', to: '', d: 0, a: 0, i: 0, ext: 1, t: out.created, c: '' }, x));
    out.log = s.log || [];
    out.links = Array.isArray(s.links) ? s.links.filter(l => l && l.st && l.ref) : [];
    out.notes = (Array.isArray(s.notes) ? s.notes : []).filter(n => n && n.id && (n.st || (n.proj && n.pts)))
      .map(n => Object.assign({}, n, { text: String(n.text || ''), photos: Array.isArray(n.photos) ? n.photos.filter(x => x && x.id) : [],
        audio: Array.isArray(n.audio) ? n.audio.filter(x => x && x.id) : [] }));
    out.sections = (Array.isArray(s.sections) ? s.sections : []).filter(x => x && x.id && x.proj && x.at && x.at.pts && (x.st || (x.cut && x.cut.pts)));
    if (!out.next) out.next = suggestNext(out, out.cur);
    if (!s.scraps) { out.scraps = null; out.act = null; }
    ensureScraps(out);
    fixStart(out);
    return out;
  }

  function stationNames(s) {
    const set = new Set();
    for (const sh of s.shots) { if (sh.from) set.add(sh.from); if (sh.to) set.add(sh.to); }
    return set;
  }
  function splitName(n) { const m = /^(.*?)(\d+)$/.exec(n); return m ? { pre: m[1], num: parseInt(m[2], 10), w: m[2].length } : null; }
  const padNum = (num, w) => { const t = String(num); return t.length >= w ? t : '0'.repeat(w - t.length) + t; };

  // Návrh názvu ďalšej stanice. Z poslednej stanice série pokračuje (1.3 → 1.4),
  // z inej stanice založí novú sériu (1.1 → 2.1), ak branch === 'series'.
  function suggestNext(s, cur, branch) {
    branch = branch || s.branch || 'series';
    cur = cur || s.cur || '1';
    const names = stationNames(s); names.add(cur);
    const p = splitName(cur);
    if (!p) { let k = 1; while (names.has(cur + k)) k++; return cur + k; }
    let max = -Infinity;
    for (const n of names) { const q = splitName(n); if (q && q.pre === p.pre) max = Math.max(max, q.num); }
    const nextIn = () => { let k = max + 1; while (names.has(p.pre + padNum(k, p.w))) k++; return p.pre + padNum(k, p.w); };
    if (p.num === max || branch !== 'series') return nextIn();
    const ms = /^(.*?)(\d+)\.$/.exec(p.pre);
    if (!ms) return nextIn();
    let maxS = -Infinity;
    for (const n of names) { const m = /^(.*?)(\d+)\.(\d+)$/.exec(n); if (m && m[1] === ms[1]) maxS = Math.max(maxS, +m[2]); }
    let sn = maxS + 1, cand = ms[1] + sn + '.1';
    while (names.has(cand)) { sn++; cand = ms[1] + sn + '.1'; }
    return cand;
  }
  function setCurrent(s, name) {
    s.cur = name;
    if (!s.shots.some(x => x.to)) s.start = name; // kým nie je ťah, aktuálna stanica je aj počiatok
    s.next = suggestNext(s, name);
  }

  function dirVec(a, i) { const ci = Math.cos(i * D2R); return [ci * Math.sin(a * D2R), ci * Math.cos(a * D2R), Math.sin(i * D2R)]; }
  function angleBetween(s1, s2) {
    const u = dirVec(s1.a, s1.i), v = dirVec(s2.a, s2.i);
    const dot = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
    return Math.acos(dot) * R2D;
  }
  const shotsClose = (s1, s2, tolD, tolA) => Math.abs(s1.d - s2.d) <= tolD && angleBetween(s1, s2) <= tolA;
  function averageShots(list) { // priemer smerových vektorov – funguje aj pri zvislých zámeroch a prechode cez sever
    let x = 0, y = 0, z = 0, d = 0;
    for (const s of list) { const u = dirVec(s.a, s.i); x += u[0]; y += u[1]; z += u[2]; d += s.d; }
    const n = Math.hypot(x, y, z) || 1;
    return { d: d / list.length, a: norm360(Math.atan2(x, y) * R2D), i: Math.asin(Math.max(-1, Math.min(1, z / n))) * R2D };
  }

  const DEFAULT_OPT = { tolD: 0.05, tolA: 1.7, legShots: 3 };

  // Nové meranie z prístroja: zapíše sa ako zámer z aktuálnej stanice; 3 zhodné po sebe = ťah.
  function addMeasurement(s, m, opt) {
    opt = Object.assign({}, DEFAULT_OPT, opt || {});
    const t = m.t || Date.now();
    s.log.push({ t, d: +fmt(m.d, 3), a: +fmt(m.a, 2), i: +fmt(m.i, 2), dev: m.dev || '' });
    s.modified = Date.now();
    const last = s.shots[s.shots.length - 1];
    // ďalšie opakovanie ťahu (napr. 4. meranie) sa pridá do priemeru ťahu, nie ako zámer
    if (last && last.to && last.raw && last.to === s.cur && t - last.t < 120000 &&
        shotsClose(last, m, opt.tolD, opt.tolA) && !m.manual && !m.scan) {
      last.raw.push([m.d, m.a, m.i]);
      Object.assign(last, averageShots(last.raw.map(r => ({ d: r[0], a: r[1], i: r[2] }))));
      last.t = t;
      return { kind: 'legplus', shot: last };
    }
    ensureScraps(s);
    const shot = { id: uid(), from: s.cur, to: '', d: m.d, a: norm360(m.a), i: m.i, ext: s.ext, t, c: '', sp: s.act.plan, se: s.act.elev };
    if (m.manual) shot.manual = true;
    if (m.scan) shot.scan = true;   // sken profilu (Cavway): vždy bočný zámer, nespája sa do ťahu
    s.shots.push(shot);
    return detectLeg(s, opt) || { kind: 'splay', shot };
  }
  function detectLeg(s, opt) {
    const k = opt.legShots || 3, n = s.shots.length;
    if (k < 2 || n < k) return null;
    const grp = s.shots.slice(n - k);
    if (!grp.every(x => !x.to && x.from === s.cur && !x.manual && !x.scan)) return null;
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) if (!shotsClose(grp[a], grp[b], opt.tolD, opt.tolA)) return null;
    const av = averageShots(grp);
    const to = s.next && s.next !== s.cur ? s.next : suggestNext(s, s.cur);
    const ext = autoExt(av.a, s.ext, opt.autoExt);
    s.ext = ext;
    const leg = { id: uid(), from: s.cur, to, d: av.d, a: av.a, i: av.i, ext, t: grp[k - 1].t, c: '', raw: grp.map(x => [x.d, x.a, x.i]), sp: grp[k - 1].sp, se: grp[k - 1].se };
    s.shots.splice(n - k, k, leg);
    setCurrent(s, to);
    return { kind: 'leg', shot: leg };
  }

  const findShot = (s, id) => s.shots.findIndex(x => x.id === id);
  const stationUsed = (s, name) => s.shots.some(x => x.from === name || x.to === name);

  function deleteShot(s, id) {
    const k = findShot(s, id); if (k < 0) return null;
    const [sh] = s.shots.splice(k, 1);
    if (sh.to && (s.cur === sh.to || s.cur === sh.from) && !stationUsed(s, s.cur)) setCurrent(s, s.cur === sh.to ? sh.from : sh.to);
    else s.next = suggestNext(s, s.cur);
    s.modified = Date.now();
    return sh;
  }
  function reverseShot(s, id) { // spätný zámer: prehodiť Od/Do, namerané hodnoty ostávajú
    const sh = s.shots[findShot(s, id)]; if (!sh || !sh.to) return;
    [sh.from, sh.to] = [sh.to, sh.from]; s.modified = Date.now();
  }
  function toggleExt(s, id) {
    const sh = s.shots[findShot(s, id)]; if (!sh) return;
    sh.ext = sh.ext >= 0 ? -1 : 1;
    const legs = s.shots.filter(x => x.to);
    if (legs.length && legs[legs.length - 1] === sh) s.ext = sh.ext;
    s.modified = Date.now();
  }
  function setLegExt(s, id, dir) {
    const sh = s.shots[findShot(s, id)]; if (!sh || !sh.to) return;
    sh.ext = dir >= 0 ? 1 : -1;
    const legs = s.shots.filter(x => x.to);
    if (legs.length && legs[legs.length - 1] === sh) s.ext = sh.ext;
    s.modified = Date.now();
  }
  function splitLeg(s, id) { // ťah späť na pôvodné zámery
    const k = findShot(s, id); const sh = s.shots[k];
    if (!sh || !sh.to || !sh.raw) return;
    const parts = sh.raw.map(r => ({ id: uid(), from: sh.from, to: '', d: r[0], a: r[1], i: r[2], ext: sh.ext, t: sh.t, c: '', sp: sh.sp, se: sh.se }));
    s.shots.splice(k, 1, ...parts);
    if (s.cur === sh.to && !stationUsed(s, sh.to)) setCurrent(s, sh.from);
    s.modified = Date.now();
  }
  function makeLeg(s, id, to, mode) { // zámer → ťah
    const sh = s.shots[findShot(s, id)]; if (!sh || sh.to) return;
    to = to || (sh.from === s.cur ? s.next : suggestNext(s, sh.from));
    sh.to = to;
    sh.ext = autoExt(sh.a, s.ext, mode);
    if (sh.from === s.cur) { s.ext = sh.ext; setCurrent(s, to); } else s.next = suggestNext(s, s.cur);
    s.modified = Date.now();
  }
  function renameStation(s, from, to) {
    if (!from || !to || from === to) return 0;
    let n = 0;
    for (const sh of s.shots) { if (sh.from === from) { sh.from = to; n++; } if (sh.to === from) { sh.to = to; n++; } }
    for (const k of ['start', 'cur', 'next']) if (s[k] === from) s[k] = to;
    for (const p of ['plan', 'elev']) for (const st of s.sketch[p]) if (st.anc === from) st.anc = to;
    if (s.fix && s.fix.st === from) s.fix.st = to;
    if (s.gps && s.gps.st === from) s.gps.st = to;
    for (const l of s.links || []) if (l.st === from) l.st = to;
    for (const x of s.notes || []) { if (x.st === from) x.st = to; if (x.anc === from) x.anc = to; }
    for (const x of s.sections || []) { if (x.st === from) x.st = to; if (x.nst === from) x.nst = to; for (const a of [x.cut, x.at]) if (a && a.anc === from) a.anc = to; }
    if (s.scraps) for (const p of ['plan', 'elev']) for (const sc of s.scraps[p]) if (sc.st === from) sc.st = to;
    s.modified = Date.now();
    return n;
  }

  // Ťah, ktorým sa k stanici prišlo od počiatku (strom výpočtu), a stanica, z ktorej.
  function incoming(s, name, geo) {
    geo = geo || compute(s);
    const P = geo.pos.get(name);
    if (!P || !P.via) return null;
    const leg = s.shots.find(x => x.id === P.via);
    return leg ? { leg, from: P.pn } : null;
  }
  // Smer v rozvinutom reze: ťah do stanice, pri all aj všetky ťahy za ňou (smerom od počiatku).
  function setExtend(s, name, dir, all) {
    const geo = compute(s), ids = new Set();
    const P = geo.pos.get(name);
    if (P && P.via) ids.add(P.via);
    if (all) {
      const kids = new Map();
      for (const [n, Q] of geo.pos) if (Q.pn != null) { if (!kids.has(Q.pn)) kids.set(Q.pn, []); kids.get(Q.pn).push(n); }
      const sub = new Set([name]), q = [name];
      while (q.length) { const n = q.shift(); for (const c of kids.get(n) || []) if (!sub.has(c)) { sub.add(c); q.push(c); } }
      for (const L of s.shots) if (L.to && sub.has(L.from) && sub.has(L.to)) ids.add(L.id);
    }
    dir = dir >= 0 ? 1 : -1;
    // smer platí pre postup polygónu od počiatku; pri spätnej zámere (ťah zapísaný opačne) sa extend otočí
    for (const L of s.shots) if (L.to && ids.has(L.id)) L.ext = dir * legSign(geo, L);
    const legs = s.shots.filter(x => x.to);
    if (legs.length && ids.has(legs[legs.length - 1].id)) s.ext = dir;
    s.modified = Date.now();
    return ids.size;
  }
  // +1, ak polygón od počiatku prechádza ťahom v smere zápisu (Od → Do), −1 pri opačne zapísanom ťahu
  function legSign(geo, L) {
    const A = geo.pos.get(L.from), B = geo.pos.get(L.to);
    if (!A || !B) return 1;
    if (B.via === L.id) return 1;
    if (A.via === L.id) return -1;
    return A.depth <= B.depth ? 1 : -1;
  }
  const screenExt = (geo, L) => (L.ext >= 0 ? 1 : -1) * legSign(geo, L);
  function setScreenExt(s, id, dir, geo) {
    geo = geo || compute(s);
    const L = s.shots[findShot(s, id)]; if (!L || !L.to) return;
    dir = dir >= 0 ? 1 : -1;
    L.ext = dir * legSign(geo, L);
    const legs = s.shots.filter(x => x.to);
    if (legs.length && legs[legs.length - 1] === L) s.ext = dir;
    s.modified = Date.now();
  }
  // Automatické rozvinutie nového ťahu: azimut 15–165° doprava, 195–345° doľava,
  // okolo severu a juhu (±15°) ostáva smer predchádzajúceho ťahu (inak by sa rez pri chodbe S–J lámal sem a tam).
  function autoExt(a, prev, mode) {
    const p = prev >= 0 ? 1 : -1;
    if (mode !== 'azimuth') return p;
    a = norm360(a);
    if (a > 15 && a < 165) return 1;
    if (a > 195 && a < 345) return -1;
    return p;
  }

  // ---------- scrapy (zvlášť pre pôdorys a rez; poradie v zozname = zhora nadol) ----------
  const SK = { plan: 'sp', elev: 'se' };
  function ensureScraps(s) {
    if (!s.scraps || !s.scraps.plan || !s.scraps.plan.length) s.scraps = { plan: [{ id: 'p1', name: '1', st: null }], elev: [{ id: 'e1', name: '1', st: null }] };
    if (!s.act || !s.scraps.plan.some(x => x.id === s.act.plan) || !s.scraps.elev.some(x => x.id === s.act.elev)) s.act = { plan: s.scraps.plan[0].id, elev: s.scraps.elev[0].id };
    return s;
  }
  const shotScrap = (s, sh, proj) => sh[SK[proj]] || s.scraps[proj][0].id;
  const strokeScrap = (s, st, proj) => st.sc || s.scraps[proj][0].id;
  function scrapStations(s, proj, id) {
    const set = new Set();
    for (const sh of s.shots) if (shotScrap(s, sh, proj) === id) { set.add(sh.from); if (sh.to) set.add(sh.to); }
    const sc = s.scraps[proj].find(x => x.id === id);
    if (sc) set.add(sc.st || s.start);   // pôvodný scrap začína počiatočným bodom
    return set;
  }
  function addScrap(s, proj, st, where) {
    ensureScraps(s);
    const list = s.scraps[proj];
    let n = 0; for (const x of list) n = Math.max(n, parseInt(x.id.slice(1), 10) || 0);
    const sc = { id: proj[0] + (n + 1), name: String(n + 1), st };
    const i = list.findIndex(x => x.id === s.act[proj]);
    list.splice(where === 'above' ? Math.max(0, i) : i + 1, 0, sc);
    s.act[proj] = sc.id;
    s.modified = Date.now();
    return sc;
  }
  // scrap, do ktorého bod patrí: scrap ťahu, ktorým bod vznikol
  function stationScrap(s, proj, name) {
    for (const sh of s.shots) if (sh.to === name) return shotScrap(s, sh, proj);
    for (const sh of s.shots) if (sh.from === name) return shotScrap(s, sh, proj);
    const sc = s.scraps[proj].find(x => x.st === name);
    return sc ? sc.id : null;
  }
  // aktivuje scrap bodu, ak bod nie je v aktívnom scrape
  function activateFor(s, name, projs) {
    ensureScraps(s);
    let changed = false;
    for (const p of projs || ['plan', 'elev']) {
      if (scrapStations(s, p, s.act[p]).has(name)) continue;
      const id = stationScrap(s, p, name);
      if (id && id !== s.act[p]) { s.act[p] = id; changed = true; }
    }
    return changed;
  }
  function scrapNames(s, proj, base) {
    const list = s.scraps[proj];
    return list.map(sc => ({ sc, name: list.length > 1 ? base + sc.name : base }));
  }

  // ---------- viac riadkov → jeden ťah ----------
  function shotsSpread(list) {
    let dd = 0, da = 0;
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      dd = Math.max(dd, Math.abs(list[a].d - list[b].d)); da = Math.max(da, angleBetween(list[a], list[b]));
    }
    return { dd, da };
  }
  function mergeMeasurements(sel) {
    const meas = [];
    for (const x of sel) { if (x.raw && x.raw.length) for (const r of x.raw) meas.push({ d: r[0], a: r[1], i: r[2] }); else meas.push({ d: x.d, a: x.a, i: x.i }); }
    return meas;
  }
  function checkMerge(s, ids) {
    const set = new Set(ids), sel = s.shots.filter(x => set.has(x.id));
    if (sel.length < 2) throw new Error('Označ aspoň 2 riadky');
    if (sel.some(x => x.from !== sel[0].from)) throw new Error('Označené riadky musia mať rovnaké Od');
    if (sel.filter(x => x.to).length > 1) throw new Error('Medzi označenými môže byť najviac jeden ťah');
    return { sel, meas: mergeMeasurements(sel) };
  }
  function mergeShots(s, ids, opt) {
    opt = opt || {};
    const { sel, meas } = checkMerge(s, ids);
    const from = sel[0].from, leg0 = sel.find(x => x.to), av = averageShots(meas);
    const to = leg0 ? leg0.to : (from === s.cur ? s.next : suggestNext(s, from));
    const ext = leg0 ? leg0.ext : autoExt(av.a, s.ext, opt.autoExt);
    const last = sel[sel.length - 1];
    const leg = { id: uid(), from, to, d: av.d, a: av.a, i: av.i, ext, t: last.t, c: sel.map(x => x.c).filter(Boolean).join('; '),
      raw: meas.map(m => [m.d, m.a, m.i]), sp: sel[0].sp, se: sel[0].se };
    const set = new Set(ids);
    s.shots = s.shots.flatMap(x => x === last ? [leg] : set.has(x.id) ? [] : [x]);
    if (!leg0 && from === s.cur) { s.ext = ext; setCurrent(s, to); } else s.next = suggestNext(s, s.cur);
    s.modified = Date.now();
    return leg;
  }

  // Denivelácia: rozdiel najvyššej a najnižšej stanice v časti spojenej s počiatočnou stanicou;
  // up / down = najvyššie a najnižšie miesto voči počiatočnej stanici.
  function relief(s, g) {
    g = g || compute(s);
    const P0 = g.pos.get(s.start);
    let up = 0, down = 0;
    if (P0) for (const P of g.pos.values()) if (P.comp === P0.comp) { up = Math.max(up, P.z - P0.z); down = Math.min(down, P.z - P0.z); }
    return { range: up - down, up, down };
  }

  // ---------------- GPS počiatočnej stanice (WGS 84) ----------------
  // Výška geoidu EGM96 nad elipsoidom WGS 84 nad Slovenskom, mriežka 0,25° od 47,5° s. š., 16,5° v. d.,
  // 11 riadkov × 27 stĺpcov – tá istá tabuľka ako v loch.js (geoid.ts, egm96-universal). EGM96 sa od
  // kvázigeoidu Bpv líši oveľa menej, než je chyba výšky z GPS telefónu.
  const GEOID = { LAT0: 47.5, LON0: 16.5, STEP: 0.25, ROWS: 11, COLS: 27, N: [
    45.77, 45.24, 44.86, 44.66, 44.6, 44.61, 44.62, 44.56, 44.43, 44.2, 43.91, 43.57, 43.21, 42.87, 42.57, 42.32, 42.1, 41.88, 41.63, 41.37, 41.11, 40.84, 40.57, 40.28, 39.96, 39.64, 39.36,
    45.5, 44.89, 44.43, 44.14, 44.02, 44.01, 44.06, 44.13, 44.17, 44.13, 43.97, 43.69, 43.33, 42.94, 42.59, 42.28, 41.99, 41.68, 41.35, 41.03, 40.74, 40.48, 40.21, 39.9, 39.53, 39.16, 38.87,
    44.98, 44.41, 44, 43.75, 43.61, 43.56, 43.6, 43.7, 43.83, 43.92, 43.89, 43.71, 43.42, 43.07, 42.73, 42.41, 42.08, 41.71, 41.3, 40.9, 40.53, 40.22, 39.93, 39.6, 39.24, 38.89, 38.64,
    44.39, 43.92, 43.64, 43.5, 43.43, 43.4, 43.42, 43.51, 43.65, 43.78, 43.83, 43.74, 43.54, 43.26, 42.97, 42.67, 42.32, 41.89, 41.4, 40.89, 40.43, 40.04, 39.71, 39.4, 39.08, 38.79, 38.56,
    44.09, 43.64, 43.4, 43.32, 43.33, 43.36, 43.41, 43.49, 43.6, 43.71, 43.77, 43.74, 43.62, 43.43, 43.19, 42.9, 42.51, 42.01, 41.42, 40.82, 40.28, 39.84, 39.52, 39.25, 38.99, 38.73, 38.43,
    44.27, 43.68, 43.32, 43.17, 43.18, 43.25, 43.33, 43.39, 43.44, 43.49, 43.52, 43.51, 43.46, 43.35, 43.17, 42.89, 42.46, 41.89, 41.24, 40.58, 40.01, 39.59, 39.28, 39.02, 38.74, 38.38, 37.89,
    44.73, 43.99, 43.45, 43.17, 43.1, 43.13, 43.16, 43.15, 43.11, 43.06, 43.03, 43.01, 42.99, 42.93, 42.77, 42.48, 42.03, 41.44, 40.77, 40.13, 39.58, 39.15, 38.81, 38.47, 38.04, 37.45, 36.71,
    45.06, 44.35, 43.78, 43.44, 43.28, 43.2, 43.12, 42.99, 42.83, 42.67, 42.56, 42.48, 42.4, 42.28, 42.05, 41.69, 41.2, 40.6, 39.96, 39.36, 38.83, 38.37, 37.95, 37.47, 36.85, 36.07, 35.14,
    45.01, 44.54, 44.15, 43.87, 43.66, 43.46, 43.24, 42.98, 42.73, 42.52, 42.34, 42.17, 41.96, 41.66, 41.25, 40.74, 40.14, 39.51, 38.88, 38.28, 37.75, 37.26, 36.77, 36.22, 35.54, 34.72, 33.79,
    44.62, 44.46, 44.3, 44.1, 43.83, 43.52, 43.19, 42.88, 42.63, 42.44, 42.26, 42.02, 41.66, 41.18, 40.57, 39.89, 39.19, 38.5, 37.84, 37.23, 36.68, 36.18, 35.7, 35.19, 34.59, 33.88, 33.08,
    44.13, 44.12, 44.03, 43.79, 43.45, 43.04, 42.67, 42.4, 42.23, 42.12, 41.97, 41.7, 41.28, 40.7, 40.01, 39.28, 38.56, 37.86, 37.21, 36.61, 36.06, 35.59, 35.17, 34.74, 34.26, 33.65, 32.94
  ] };
  function geoidHeight(lat, lon) {
    const G = GEOID;
    const r = Math.min(Math.max((lat - G.LAT0) / G.STEP, 0), G.ROWS - 1), c = Math.min(Math.max((lon - G.LON0) / G.STEP, 0), G.COLS - 1);
    const r0 = Math.min(Math.floor(r), G.ROWS - 2), c0 = Math.min(Math.floor(c), G.COLS - 2), u = c - c0, v = r - r0;
    const at = (i, j) => G.N[(r0 + j) * G.COLS + c0 + i];
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  }
  // Výška nad morom z GPS: Android dáva výšku nad elipsoidom (ako hovorí norma Geolocation), Safari nad morom.
  const altRefOf = ua => /Android/i.test(ua || '') ? 'ellipsoid' : 'msl';
  function gpsSeaLevel(g) {
    if (!g || g.alt == null || !isFinite(g.alt)) return null;
    return g.altRef === 'ellipsoid' ? g.alt - geoidHeight(g.lat, g.lon) : g.alt;
  }
  // poloha z navigator.geolocation → záznam merania
  function gpsFix(pos, ua, st) {
    const c = pos.coords;
    return { lat: c.latitude, lon: c.longitude, alt: c.altitude == null ? null : c.altitude, altRef: altRefOf(ua), acc: c.accuracy,
      altAcc: c.altitudeAccuracy == null ? null : c.altitudeAccuracy, t: pos.timestamp || Date.now(), st };
  }
  const fmtLatLon = g => Math.abs(g.lat).toFixed(6) + '° ' + (g.lat >= 0 ? 's. š.' : 'j. š.') + ', ' + Math.abs(g.lon).toFixed(6) + '° ' + (g.lon >= 0 ? 'v. d.' : 'z. d.');

  function stats(s) {
    let legs = 0, splays = 0, len = 0;
    for (const sh of s.shots) { if (sh.to) { legs++; len += sh.d; } else splays++; }
    return { legs, splays, len };
  }

  // ============================== Geometria ==============================
  // Polohy staníc v pôdoryse (x = východ, y = sever, z) a v rozvinutom reze (ex = rozvinutá vzdialenosť).
  function compute(s) {
    const decl = +s.decl || 0;
    const legs = [], splays = [];
    for (const sh of s.shots) (sh.to ? legs : splays).push(sh);
    const adj = new Map();
    const link = (n, e) => { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(e); };
    for (const L of legs) { link(L.from, { L, fwd: true }); link(L.to, { L, fwd: false }); }
    const vec = sh => {
      const h = sh.d * Math.cos(sh.i * D2R), az = (sh.a + decl) * D2R;
      return { h, dx: h * Math.sin(az), dy: h * Math.cos(az), dz: sh.d * Math.sin(sh.i * D2R) };
    };
    const pos = new Map();
    const starts = [s.start].concat(legs.map(L => L.from), splays.map(S => S.from));
    let comp = 0;
    for (const st of starts) {
      if (!st || pos.has(st)) continue;
      if (!adj.has(st) && !splays.some(S => S.from === st) && st !== s.start) continue;
      pos.set(st, { x: 0, y: 0, z: 0, ex: 0, comp, depth: 0 });
      const q = [st];
      while (q.length) {
        const n = q.shift(), P = pos.get(n);
        for (const { L, fwd } of adj.get(n) || []) {
          const o = fwd ? L.to : L.from;
          if (pos.has(o)) continue;
          const v = vec(L), sg = fwd ? 1 : -1, e = L.ext >= 0 ? 1 : -1;
          pos.set(o, { x: P.x + sg * v.dx, y: P.y + sg * v.dy, z: P.z + sg * v.dz, ex: P.ex + sg * e * v.h, comp, pn: n, via: L.id, depth: P.depth + 1 });
          q.push(o);
        }
      }
      comp++;
    }
    const segs = [];
    for (const L of legs) {
      const A = pos.get(L.from), B = pos.get(L.to);
      if (A && B) segs.push({ kind: 'leg', id: L.id, from: L.from, to: L.to, p: [A.x, A.y, B.x, B.y], e: [A.ex, A.z, B.ex, B.z] });
    }
    for (const S of splays) {
      const A = pos.get(S.from); if (!A) continue;
      const v = vec(S);
      // v reze sa zámer premieta na najrovnobežnejší ťah na stanici (so znamienkom jeho extend)
      let best = null;
      for (const { L } of adj.get(S.from) || []) {
        if (L.d * Math.cos(L.i * D2R) < 0.05) continue;
        const c = Math.cos((S.a - L.a) * D2R);
        if (!best || Math.abs(c) > Math.abs(best.c)) best = { c, e: L.ext >= 0 ? 1 : -1 };
      }
      const dex = best ? best.e * v.h * best.c : (S.ext >= 0 ? 1 : -1) * v.h;
      segs.push({ kind: 'splay', id: S.id, from: S.from, p: [A.x, A.y, A.x + v.dx, A.y + v.dy], e: [A.ex, A.z, A.ex + dex, A.z + v.dz] });
    }
    return { pos, segs };
  }
  const projXY = (P, proj) => (proj === 'plan' ? [P.x, P.y] : [P.ex, P.z]);

  // Všetky prieskumy pre loch.js naraz (v2): current = otvorený vo WebTopo. Loch každý napojí na svoj bod
  // modelu alebo na stanicu iného prieskumu WebTopo.
  const liveBundle = (list, current) => ({ app: 'WebTopo', v: 2, current: current || '', surveys: list });
  // Živý prieskum pre loch.js (rovnaký pôvod pavel-herich.github.io, localStorage 'webtopo.live'):
  // stanice spojené s počiatočnou, súradnice v m od nej (V, S, hore) s magnetickými azimutmi –
  // deklináciu a zbiehavosť meridiánov doplní Loch podľa miesta v modeli; decl = zadaná, inak null.
  const LIVE_KEY = 'webtopo.live';
  function toLive(s) {
    const g = compute(Object.assign({}, s, { decl: 0 })), P0 = g.pos.get(s.start);
    const r3 = v => Math.round(v * 1000) / 1000 + 0; // + 0: bez -0
    const stations = [], idx = new Map();
    if (P0) for (const [name, P] of g.pos) if (P.comp === P0.comp) { idx.set(name, stations.length); stations.push([name, r3(P.x - P0.x), r3(P.y - P0.y), r3(P.z - P0.z)]); }
    const legs = [], splays = [];
    for (const sh of s.shots) {
      if (!idx.has(sh.from)) continue;
      if (sh.to) { if (idx.has(sh.to)) legs.push([idx.get(sh.from), idx.get(sh.to)]); continue; }
      const h = sh.d * Math.cos(sh.i * D2R), az = sh.a * D2R;
      splays.push([idx.get(sh.from), r3(h * Math.sin(az)), r3(h * Math.cos(az)), r3(sh.d * Math.sin(sh.i * D2R))]);
    }
    return { app: 'WebTopo', v: 1, id: s.id, name: s.name, date: s.date, decl: +s.decl ? +s.decl : null, start: s.start, attach: s.attach || '',
      cur: s.cur, modified: s.modified, stations, legs, splays,
      gps: s.gps && idx.has(s.gps.st) ? { lat: s.gps.lat, lon: s.gps.lon, h: gpsSeaLevel(s.gps), acc: s.gps.acc, st: s.gps.st, t: s.gps.t } : null };
  }

  // Ťahy náčrtu sú ukotvené k najbližšej stanici – pri oprave dát sa posúvajú so stanicou.
  function makeStroke(abs, col, geo, proj, width, sc) {
    let bx = 0, by = 0; const n = abs.length / 2;
    for (let k = 0; k < abs.length; k += 2) { bx += abs[k]; by += abs[k + 1]; }
    bx /= n; by /= n;
    let anc = null, best = Infinity, o = [0, 0];
    for (const [name, P] of geo.pos) {
      const q = projXY(P, proj), dd = (q[0] - bx) ** 2 + (q[1] - by) ** 2;
      if (dd < best) { best = dd; anc = name; o = q; }
    }
    const pts = abs.map((v, k) => +(v - o[k & 1]).toFixed(3));
    const st = { id: uid(), col, anc, o: [+o[0].toFixed(3), +o[1].toFixed(3)], pts };
    if (sc) st.sc = sc;
    if (width) st.w = width;
    return st;
  }
  // Bod napojenia (s.start) musí byť stanica merania. Keď meranie začalo inou stanicou (napr. pd22 namiesto
  // predvolenej 1), je ním prvá stanica. Kresba ukotvená k starému bodu ostane na mieste, ukotví sa k novému.
  function fixStart(s) {
    if (!s.shots.length || s.shots.some(x => x.from === s.start || x.to === s.start)) return false;
    const old = s.start, g0 = compute(s);
    s.start = s.shots[0].from;
    const g = compute(s);
    for (const p of ['plan', 'elev']) for (const st of (s.sketch && s.sketch[p]) || []) {
      if (st.anc !== old || !g.pos.has(s.start)) continue;
      const a = strokeAbs(st, g0, p), q = projXY(g.pos.get(s.start), p);
      st.anc = s.start; st.o = [+q[0].toFixed(3), +q[1].toFixed(3)];
      st.pts = a.map((v, k) => +(v - st.o[k & 1]).toFixed(3));
    }
    const reanchor = (x, proj) => {
      if (!x || x.anc !== old || !g.pos.has(s.start)) return;
      const a = strokeAbs(x, g0, proj), q = projXY(g.pos.get(s.start), proj);
      x.anc = s.start; x.o = [+q[0].toFixed(3), +q[1].toFixed(3)]; x.pts = a.map((v, k) => +(v - x.o[k & 1]).toFixed(3));
    };
    for (const n of s.notes || []) if (n.proj) reanchor(n, n.proj);
    for (const x of s.sections || []) { reanchor(x.cut, x.proj); reanchor(x.at, x.proj); }
    for (const k of ['gps', 'fix']) if (s[k] && s[k].st === old) s[k].st = s.start;
    for (const p of ['plan', 'elev']) for (const sc of (s.scraps && s.scraps[p]) || []) if (sc.st === old) sc.st = s.start;
    return true;
  }
  function strokeAbs(st, geo, proj) {
    let o = st.o || [0, 0];
    if (st.anc && geo.pos.has(st.anc)) o = projXY(geo.pos.get(st.anc), proj);
    return st.pts.map((v, k) => v + o[k & 1]);
  }

  // ---------- poznámky a fotky ----------
  // s.notes: { id, st } – k bodu (popis ide do .th ako station), alebo { id, proj, anc, o, pts: [x, y], sc } – miesto
  // v náčrte, ukotvené k najbližšej stanici ako čiary (do .th2 ako remark a photo); text, photos: [{ id, type }], t.
  // Samotné fotky sú v úložisku appky (IndexedDB), v exporte v _data/<najbližší bod>_<poradie>.jpg.
  function makeNote(p, proj, geo, sc) {
    const st = makeStroke([p[0], p[1]], null, geo, proj, undefined, sc);
    const n = { id: st.id, proj, anc: st.anc, o: st.o, pts: st.pts, text: '', photos: [], t: Date.now() };
    if (sc) n.sc = sc;
    return n;
  }
  function nearestStation(geo, proj, q) {
    let best = null, bd = Infinity;
    for (const [name, P] of geo.pos) { const r = projXY(P, proj), d = (r[0] - q[0]) ** 2 + (r[1] - q[1]) ** 2; if (d < bd) { bd = d; best = name; } }
    return best;
  }
  const noteStation = (n, geo) => n.st || nearestStation(geo, n.proj, strokeAbs(n, geo, n.proj));
  const PHOTO_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif' };
  const AUDIO_EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav' };
  const fileSafe = n => String(n).replace(/[\\/:*?"<>|\s]+/g, '_');
  const baseType = x => String(x || '').split(';')[0].trim().toLowerCase();
  // id fotky / nahrávky → _data/<bod>_<poradie>.<prípona>; fotky a nahrávky majú pri bode vlastné poradie podľa času poznámok
  function photoFiles(s, geo) {
    geo = geo || compute(s);
    const cnt = new Map(), out = new Map();
    for (const n of (s.notes || []).slice().sort((a, b) => (a.t || 0) - (b.t || 0))) {
      const st = fileSafe(noteStation(n, geo) || 'foto');
      for (const [list, kind, ext, def] of [[n.photos || [], 'f', PHOTO_EXT, 'jpg'], [n.audio || [], 'a', AUDIO_EXT, 'webm']]) for (const m of list) {
        const key = st + '\u0000' + kind, k = (cnt.get(key) || 0) + 1; cnt.set(key, k);
        out.set(m.id, '_data/' + st + '_' + k + '.' + (ext[baseType(m.type)] || def));
      }
    }
    return out;
  }
  const thQuote = x => '"' + String(x).replace(/\r?\n+/g, ' ').replace(/"/g, '""').trim() + '"';
  // ---------- priečne rezy ----------
  // s.sections: { id, proj, sc, at } + st (rez bodu: kolmo na chodbu cez bod) alebo cut (rez cez mapu dvoma bodmi);
  // at = miesto, kam sa rez nakreslí. Čiary rezu aj miesto sú ukotvené k najbližšej stanici ako čiary náčrtu.
  // Návod rezu sa počíta stále nanovo: rozsah z čiar náčrtu (ľubovoľnej farby) a pri bode do 1 m aj stanica so zámermi
  // do 1,5 m od roviny rezu. Súradnice návodu (h, v): h vodorovne zľava doprava (pri pohľade v smere chodby), v hore.
  function anchoredAt(abs, geo, proj) { const st = makeStroke(abs, null, geo, proj); return { anc: st.anc, o: st.o, pts: st.pts }; }
  function makeSection(geo, proj, o, s) {
    const x = { id: uid(), proj, at: anchoredAt(o.at, geo, proj), t: Date.now() };
    if (o.st) x.st = o.st; else x.cut = anchoredAt(o.cut, geo, proj);
    if (o.sc) x.sc = o.sc;
    if (s) nameSection(s, geo, x);
    return x;
  }
  // meno rezu = najbližší bod + písmeno a, b, c… (jedinečné v meraní; je to aj meno scrapu v Therione)
  function nameSection(s, geo, x) {
    const g = sectionGuide(s, geo, x);
    let base = g && g.stn;
    if (!base && g) {
      const A = g.line, L = Math.hypot(A[2] - A[0], A[3] - A[1]) || 1, u = [(A[2] - A[0]) / L, (A[3] - A[1]) / L];
      let bd = Infinity;
      for (const [name, P] of geo.pos) {
        const q = projXY(P, x.proj), t = Math.max(0, Math.min(L, (q[0] - A[0]) * u[0] + (q[1] - A[1]) * u[1]));
        const d = Math.hypot(q[0] - A[0] - t * u[0], q[1] - A[1] - t * u[1]);
        if (d < bd) { bd = d; base = name; }
      }
    }
    base = base || 'rez';
    const used = new Set((s.sections || []).filter(y => y !== x && y.nst === base).map(y => y.suf));
    let k = 0, suf;
    do { suf = k < 26 ? String.fromCharCode(97 + k) : String.fromCharCode(97 + Math.floor(k / 26) - 1) + String.fromCharCode(97 + k % 26); k++; } while (used.has(suf));
    x.nst = base; x.suf = suf;
    return x;
  }
  const sectionName = x => (x.nst || 'rez') + (x.suf || '');
  // vodorovný smer chodby v bode (os medzi ťahom dnu a von), v pôdorysných súradniciach
  function passageDir(geo, st) {
    const P = geo.pos.get(st); if (!P) return [0, 1];
    const nz = v => { const l = Math.hypot(v[0], v[1]); return l > 1e-6 ? [v[0] / l, v[1] / l] : null; };
    let din = null, dout = null;
    if (P.pn && geo.pos.has(P.pn)) { const Q = geo.pos.get(P.pn); din = nz([P.x - Q.x, P.y - Q.y]); }
    for (const Q of geo.pos.values()) if (Q.pn === st && (dout = nz([Q.x - P.x, Q.y - P.y]))) break;
    return (din && dout && nz([din[0] + dout[0], din[1] + dout[1]])) || din || dout || [0, 1];
  }
  function segT(A, x1, y1, x2, y2) {   // priesečník úsečky A s úsečkou (x1,y1)-(x2,y2): parameter na A v <0, 1>
    const rx = A[2] - A[0], ry = A[3] - A[1], sx = x2 - x1, sy = y2 - y1, den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) return null;
    const qx = x1 - A[0], qy = y1 - A[1], t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
  }
  function sectionGuide(s, geo, sec) {
    const proj = sec.proj, R = 15;
    let stn = sec.st && geo.pos.has(sec.st) ? sec.st : null, A;
    const byStation = !!stn;
    if (byStation) {
      const q = projXY(geo.pos.get(stn), proj);
      if (proj === 'plan') { const d = passageDir(geo, stn), u = [d[1], -d[0]]; A = [q[0] - R * u[0], q[1] - R * u[1], q[0] + R * u[0], q[1] + R * u[1]]; }
      else A = [q[0], q[1] + R, q[0], q[1] - R];
    } else if (sec.cut) A = strokeAbs(sec.cut, geo, proj);
    else return null;
    const L = Math.hypot(A[2] - A[0], A[3] - A[1]) || 1, u = [(A[2] - A[0]) / L, (A[3] - A[1]) / L];
    if (!stn) {   // bod do 1 m od čiary rezu
      let bd = 1.0;
      for (const [name, P] of geo.pos) {
        const q = projXY(P, proj), t = Math.max(0, Math.min(L, (q[0] - A[0]) * u[0] + (q[1] - A[1]) * u[1]));
        const d = Math.hypot(q[0] - A[0] - t * u[0], q[1] - A[1] - t * u[1]);
        if (d <= bd) { bd = d; stn = name; }
      }
    }
    let t0 = null;
    if (stn) { const q = projXY(geo.pos.get(stn), proj); t0 = (q[0] - A[0]) * u[0] + (q[1] - A[1]) * u[1]; }
    const ts = [];
    for (const st of (s.sketch && s.sketch[proj]) || []) {
      const p = strokeAbs(st, geo, proj);
      for (let k = 0; k + 3 < p.length; k += 2) { const t = segT(A, p[k], p[k + 1], p[k + 2], p[k + 3]); if (t != null) ts.push(t * L); }
    }
    ts.sort((a, b) => a - b);
    let lo = null, hi = null;
    if (byStation) { for (const t of ts) { if (t < t0) lo = t; else if (hi == null) hi = t; } }   // najbližšie steny z oboch strán
    else if (ts.length) { lo = ts[0]; hi = ts[ts.length - 1]; }                               // vonkajšie obrysy
    if (t0 == null) t0 = lo != null && hi != null ? (lo + hi) / 2 : L / 2;
    // v pôdoryse rozsah vodorovne (šírka), v reze zvislo (výška)
    const marks = [lo, hi].filter(x => x != null).map(t => proj === 'plan' ? [t - t0, 0] : [0, (t - t0) * u[1]]);
    const splays = [];
    if (stn) {
      const d = passageDir(geo, stn), n = proj === 'plan' ? [-u[1], u[0]] : d, hd = proj === 'plan' ? u : [d[1], -d[0]];
      for (const sg of geo.segs) {
        if (sg.kind !== 'splay' || sg.from !== stn) continue;
        const dx = sg.p[2] - sg.p[0], dy = sg.p[3] - sg.p[1], dz = sg.e[3] - sg.e[1];
        if (Math.abs(dx * n[0] + dy * n[1]) > 1.5) continue;
        splays.push([+(dx * hd[0] + dy * hd[1]).toFixed(3), +dz.toFixed(3)]);
      }
    }
    const a = byStation ? Math.min(lo != null ? lo : t0 - 2, t0 - 0.5) - 0.5 : 0, b = byStation ? Math.max(hi != null ? hi : t0 + 2, t0 + 0.5) + 0.5 : L;
    // strana prvého ťuku (začiatok čiary rezu) v schéme: v pôdoryse vľavo, v reze hore alebo dole
    const side = proj === 'plan' ? [-1, 0] : [0, (-t0 * u[1]) < 0 ? -1 : 1];
    return { stn, marks: marks.map(m => m.map(v => +v.toFixed(3))), splays, line: [A[0] + a * u[0], A[1] + a * u[1], A[0] + b * u[0], A[1] + b * u[1]], u, side };
  }

  // rezy projekcie pre Therion: meno scrapu (len písmená, číslice, _ a -; jedinečné), návod a miesto
  function sectionScraps(s, geo, proj) {
    const used = new Set(), out = [];
    for (const sec of s.sections || []) {
      if (sec.proj !== proj) continue;
      const g = sectionGuide(s, geo, sec); if (!g) continue;
      let name = sectionName(sec).replace(/[^A-Za-z0-9_-]/g, '_').replace(/^-+/, '') || 'rez', k = 2;
      while (used.has(name)) name = name + '_' + k++;
      used.add(name);
      out.push({ sec, g, name, P: strokeAbs(sec.at, geo, proj) });
    }
    return out;
  }

  // popisy bodov do centreline: station <bod> "popis"; fotky bodu ako komentár
  function stationNoteLines(s, files) {
    const names = new Set(); for (const sh of s.shots) { names.add(sh.from); if (sh.to) names.add(sh.to); }
    const by = new Map();
    for (const n of s.notes || []) {
      if (!n.st || !names.has(n.st)) continue;
      const e = by.get(n.st) || { t: [], f: [], a: [] };
      if (n.text.trim()) e.t.push(n.text.trim());
      for (const ph of n.photos) if (files.has(ph.id)) e.f.push(files.get(ph.id));
      for (const au of n.audio || []) if (files.has(au.id)) e.a.push(files.get(au.id));
      by.set(n.st, e);
    }
    const L = [];
    for (const [st, e] of by) {
      if (e.t.length) L.push('  station ' + st + ' ' + thQuote(e.t.join('; ')));
      for (const f of e.f) L.push('  # foto ' + st + ': ' + f);
      for (const f of e.a) L.push('  # zvuk ' + st + ': ' + f);
    }
    return L;
  }

  // ============================== Exporty ==============================
  function dateGroups(s) {
    const groups = [];
    for (const sh of s.shots) {
      const dt = isoDate(sh.t || s.created);
      let g = groups[groups.length - 1];
      if (!g || g.date !== dt) groups.push(g = { date: dt, shots: [] });
      g.shots.push(sh);
    }
    return groups;
  }
  const cleanComment = c => String(c || '').replace(/[\r\n]+/g, ' ').trim();

  // fix pre Therion z GPS telefónu: WGS 84 (cs long-lat), x = zemepisná dĺžka, y = šírka, z = výška nad morom
  function gpsToFix(g) {
    const h = gpsSeaLevel(g);
    return { st: g.st, cs: 'long-lat', x: +g.lon.toFixed(7), y: +g.lat.toFixed(7), z: h == null ? null : +h.toFixed(1) };
  }
  const fixOk = f => !!(f && f.st && [f.x, f.y, f.z].every(v => v !== null && v !== '' && isFinite(+v)));
  function toTherion(s) {
    const L = ['encoding  utf-8', '# ' + s.name + ' – export WebTopo ' + isoDate(Date.now())];
    if (s.comment) L.push('# ' + cleanComment(s.comment));
    const fx = fixOk(s.fix) ? s.fix : null;
    if (s.gps) {
      const h = gpsSeaLevel(s.gps);
      L.push('# GPS stanice ' + s.gps.st + ' (telefón, WGS 84): ' + fmtLatLon(s.gps) + (h == null ? '' : ', ' + fmt(h, 1) + ' m n. m. (EGM96 ≈ Bpv)') +
        ', presnosť ±' + fmt(s.gps.acc, 0) + ' m, ' + new Date(s.gps.t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
      if (!fx) L.push('# Ako fix pre Therion (len ak nie je napojené na existujúci polygón):', '#   cs long-lat', '#   fix ' + s.gps.st + ' ' + s.gps.lon.toFixed(7) + ' ' + s.gps.lat.toFixed(7) + ' ' + (h == null ? '<výška>' : fmt(h, 1)));
    }
    if (fx) {
      L.push('', 'centreline');
      if (fx.cs) L.push('  cs ' + fx.cs);
      L.push('  fix ' + fx.st + ' ' + fx.x + ' ' + fx.y + ' ' + fx.z, 'endcentreline');
    }
    const groups = dateGroups(s), stNotes = stationNoteLines(s, photoFiles(s));
    for (const g of groups) {
      L.push('', 'centreline', '  date ' + g.date.replace(/-/g, '.'));
      for (const p of String(s.team || '').split(/[,;]+/)) if (p.trim()) L.push('  team "' + p.trim().replace(/"/g, '') + '"');
      if (+s.decl) L.push('  declination ' + fmt(+s.decl, 2) + ' degrees');
      L.push('  data normal from to compass clino tape');   // poradie ako v zápisníku a v tabuľke
      let ext = 0;
      for (const sh of g.shots) {
        if (sh.to) {
          const e = sh.ext >= 0 ? 1 : -1;
          if (e !== ext) { L.push('  extend ' + (e > 0 ? 'right' : 'left')); ext = e; }
        }
        const c = cleanComment(sh.c);
        L.push('  ' + sh.from + ' ' + (sh.to || '-') + ' ' + fmtAz(sh.a) + ' ' + fmt(sh.i, 2) + ' ' + fmt(sh.d, 3) + (c ? '  # ' + c : ''));
      }
      if (g === groups[groups.length - 1] && stNotes.length) L.push('', ...stNotes);
      L.push('endcentreline');
    }
    return L.join('\n') + '\n';
  }

  // Rovnaký formát ako "Export Therion" z PocketTopo (xtherion ho vie importovať do .th aj .xvi).
  function toPocketTopo(s) {
    const geo = compute(s), L = [];
    if (fixOk(s.fix) && s.fix.cs !== 'long-lat') L.push('FIX', [s.fix.st, fmt(+s.fix.x, 3), fmt(+s.fix.y, 3), fmt(+s.fix.z, 3)].join('\t'));
    for (const g of dateGroups(s)) {
      L.push('TRIP', 'DATE ' + g.date + ' ', 'DECLINATION     ' + fmt(+s.decl || 0, 2), 'DATA');
      for (const sh of g.shots) L.push([sh.from, sh.to || '', fmtAz(sh.a), fmt(sh.i, 2), fmt(sh.d, 3), sh.ext >= 0 ? '>' : '<'].join('\t'));
      L.push('');
    }
    for (const [title, proj, key] of [['PLAN', 'plan', 'p'], ['ELEVATION', 'elev', 'e']]) {
      L.push(title, 'STATIONS');
      for (const [n, P] of geo.pos) { const q = projXY(P, proj); L.push(fmt(q[0], 3) + '\t' + fmt(q[1], 3) + '\t' + n); }
      L.push('SHOTS');
      for (const sg of geo.segs) L.push(sg[key].map(v => fmt(v, 3)).join('\t'));
      for (const st of s.sketch[proj]) {
        const a = strokeAbs(st, geo, proj);
        L.push('POLYLINE ' + String(st.col || 'black').toUpperCase());
        for (let k = 0; k < a.length; k += 2) L.push(fmt(a[k], 3) + '\t' + fmt(a[k + 1], 3));
      }
    }
    return L.join('\r\n') + '\r\n';
  }

  // obsah projekcie, voliteľne len jedného scrapu (stanice, ťahy+zámery, čiary náčrtu)
  function xviContent(s, geo, proj, scrapId) {
    const key = proj === 'plan' ? 'p' : 'e';
    let sts = null, shots = null;
    if (scrapId) {
      ensureScraps(s);
      sts = scrapStations(s, proj, scrapId);
      shots = new Set(s.shots.filter(x => shotScrap(s, x, proj) === scrapId).map(x => x.id));
    }
    const stations = [];
    for (const [n, P] of geo.pos) if (!sts || sts.has(n)) stations.push([n, projXY(P, proj)]);
    const segs = geo.segs.filter(sg => !shots || shots.has(sg.id)).map(sg => sg[key]);
    const lines = s.sketch[proj].filter(st => !scrapId || strokeScrap(s, st, proj) === scrapId).map(st => ({ col: st.col || 'black', a: strokeAbs(st, geo, proj) }));
    return { stations, segs, lines };
  }
  function gridOf(cn) {
    let minX = 0, minY = 0, maxX = 0, maxY = 0, first = true;
    const see = (x, y) => {
      if (first) { minX = maxX = x; minY = maxY = y; first = false; return; }
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    };
    for (const [, q] of cn.stations) see(q[0], q[1]);
    for (const c of cn.segs) { see(c[0], c[1]); see(c[2], c[3]); }
    for (const l of cn.lines) for (let k = 0; k < l.a.length; k += 2) see(l.a[k], l.a[k + 1]);
    const x0 = Math.floor(minX) - 1, y0 = Math.floor(minY) - 1;
    const nx = Math.ceil(maxX) + 1 - x0, ny = Math.ceil(maxY) + 1 - y0;
    return { x0: x0 * XVI_K, y0: y0 * XVI_K, nx, ny, g: XVI_K };
  }
  const xviGrid = (geo, s, proj) => gridOf(xviContent(s, geo, proj, null));
  // XVI podklad pre xtherion/PreTherion; so scrapId len obsah daného scrapu
  function toXVI(s, proj, scrapId) {
    const geo = compute(s), k = XVI_K, f = v => fmt(v * k, 2);
    const cn = xviContent(s, geo, proj, scrapId);
    const L = ['set XVIgrids {1.0 m}', 'set XVIstations {'];
    for (const [n, q] of cn.stations) L.push('  {' + f(q[0]) + ' ' + f(q[1]) + ' ' + n + '}');
    L.push('}', 'set XVIshots {');
    for (const c of cn.segs) L.push('  {' + c.map(f).join(' ') + '}');
    L.push('}', 'set XVIsketchlines {');
    for (const l of cn.lines) {
      if (l.a.length < 4) continue;
      const pts = []; for (let j = 0; j < l.a.length; j += 2) pts.push(f(l.a[j]) + ' ' + f(l.a[j + 1]));
      L.push('  {' + l.col + '  ' + pts.join('  ') + '}');
    }
    const g = gridOf(cn);
    L.push('}', 'set XVIgrid {' + [fmt(g.x0, 2), fmt(g.y0, 2), fmt(g.g, 4), '0.0', '0.0', fmt(g.g, 4), g.nx, g.ny].join(' ') + '}');
    return L.join('\n') + '\n';
  }
  // podklady projekcie: jeden .xvi na scrap (pri jedinom scrape <base>.xvi ako doteraz)
  function xviParts(s, proj, base) {
    ensureScraps(s);
    const list = s.scraps[proj];
    return list.map(sc => ({ sc, file: (list.length > 1 ? base + sc.name : base) + '.xvi' }));
  }
  // Jeden .th2 na projekciu: každý scrap má vlastný vložený .xvi podklad (všetky zapnuté)
  // a vlastné body staníc; podklady sú umiestnené cez koreňovú stanicu, takže sedia na seba.
  function toTh2(s, proj, base) {
    if (/\.xvi$/i.test(base) && arguments.length > 3) base = arguments[3];   // staršie volanie (s, proj, xvi, scrap)
    const geo = compute(s), k = XVI_K, g = xviGrid(geo, s, proj), files = photoFiles(s, geo);
    const secs = sectionScraps(s, geo, proj);
    const W = g.nx * g.g, H = g.ny * g.g;
    const X = q => fmt(q[0] * k - g.x0, 2), Y = q => fmt(q[1] * k - g.y0, 2);
    const L = ['encoding  utf-8',
      '##XTHERION## xth_me_area_adjust -128 -128 ' + fmt(W + 128, 2) + ' ' + fmt(H + 128, 2),
      '##XTHERION## xth_me_area_zoom_to 100'];
    const parts = xviParts(s, proj, base);
    for (const { sc: scr, file } of parts) {
      const root = xviContent(s, geo, proj, parts.length > 1 ? scr.id : null).stations[0];
      if (root) L.push('##XTHERION## xth_me_image_insert {' + X(root[1]) + ' 1 1.0} {' + Y(root[1]) + ' ' + root[0] + '} ' + file + ' 0 {}');
    }
    // mierka v hlavičke: Therion ju pri scrape so stanicami nepotrebuje, PreTherion z nej berie mierku kresby
    const scale = ' -scale [0 0 ' + fmt(SCRAP_SCALE_M * k, 3) + ' 0 0 0 ' + SCRAP_SCALE_M + ' 0 m]';
    for (const { sc: scr, name } of scrapNames(s, proj, base)) {
      const sts = scrapStations(s, proj, scr.id);
      L.push('', '', 'scrap ' + name + ' -projection ' + (proj === 'plan' ? 'plan' : 'extended') + scale);
      for (const [n, P] of geo.pos) {
        if (!sts.has(n)) continue;
        const q = projXY(P, proj);
        L.push('  point ' + X(q) + ' ' + Y(q) + ' station -name ' + n);
      }
      for (const n of s.notes || []) {
        if (n.proj !== proj || strokeScrap(s, n, proj) !== scr.id) continue;
        // ako ikona v appke: foto navrchu, popis pod ním (Therion text zakrýva symboly pod sebou – preto 0,8 m vyššie)
        const q = strokeAbs(n, geo, proj), txt = n.text.trim(), np = n.photos.length, up = txt ? 0.8 : 0;
        n.photos.forEach((ph, i) => {
          const r = [q[0] + (i - (np - 1) / 2) * 0.8, q[1] + up];
          L.push('  point ' + X(r) + ' ' + Y(r) + ' photo -attr foto "' + (files.get(ph.id) || '') + '"');
        });
        if (txt) L.push('  point ' + X(q) + ' ' + Y(q) + ' remark -align b -text ' + thQuote(txt.replace(/\r?\n/g, '<br>')));
        for (const au of n.audio || []) L.push('  # zvuk: ' + (files.get(au.id) || ''));   // Therion nemá bod pre zvuk
      }
      for (const x of secs) {
        if (strokeScrap(s, x, proj) !== scr.id) continue;
        const a = [x.g.line[0], x.g.line[1]], b = [x.g.line[2], x.g.line[3]];   // od prvého ťuku
        L.push('  line section', '    ' + X(a) + ' ' + Y(a), '    ' + X(b) + ' ' + Y(b), '  endline');
        L.push('  point ' + X(x.P) + ' ' + Y(x.P) + ' section -scrap ' + x.name);
      }
      L.push('endscrap');
    }
    // priečne rezy: samostatné scrapy (projection none), Therion ich nakreslí na mieste bodu section;
    // obsah = čiary náčrtu okolo miesta rezu (obrys dokreslený perom), inak aspoň rozsah z náčrtu ako tušená stena
    for (const x of secs) {
      L.push('', 'scrap ' + x.name + ' -projection none' + scale, '  # priečny rez ' + x.name + (x.sec.st ? ' bodu ' + x.sec.st : '') + ' (WebTopo)');
      const R = Math.max(2, ...x.g.marks.concat(x.g.splays).map(m => Math.hypot(m[0], m[1]) + 1.5));
      let n = 0;
      for (const st of s.sketch[proj] || []) {
        const a = strokeAbs(st, geo, proj), pts = [];
        for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i + 1]]);
        if (pts.length < 2 || pts.filter(q => Math.hypot(q[0] - x.P[0], q[1] - x.P[1]) <= R).length < 0.8 * pts.length) continue;
        const f = pts[0], l = pts[pts.length - 1];
        if (pts.length > 3 && Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.3) pts[pts.length - 1] = f;
        L.push('  line wall', ...pts.map(q => '    ' + X(q) + ' ' + Y(q)), '  endline'); n++;
      }
      if (!n) for (const [h, v] of x.g.marks) {
        const c = [x.P[0] + h, x.P[1] + v], d = proj === 'plan' ? [0, 0.35] : [0.35, 0];
        L.push('  line wall -subtype presumed -outline none', '    ' + X([c[0] - d[0], c[1] - d[1]]) + ' ' + Y([c[0] - d[0], c[1] - d[1]]), '    ' + X([c[0] + d[0], c[1] + d[1]]) + ' ' + Y([c[0] + d[0], c[1] + d[1]]), '  endline');
      }
      L.push('endscrap');
    }
    L.push('');
    return L.join('\n');
  }

  // hlavný súbor: survey s centreline, scrapmi a mapami; scrapy zhora nadol oddelené break
  function toMain(s, b) {
    ensureScraps(s);
    const L = ['encoding  utf-8', '# ' + s.name + ' – hlavný súbor (WebTopo)', 'survey ' + b + ' -title "' + String(s.name).replace(/"/g, '') + '"',
      '  input ' + b + '.th', '  input ' + b + '_p.th2', '  input ' + b + '_e.th2', ''];
    for (const [proj, key, pj] of [['plan', 'p', 'plan'], ['elev', 'e', 'extended']]) {
      L.push('  map ' + b + '_m' + key + ' -projection ' + pj);
      scrapNames(s, proj, b + '_' + key).forEach((x, i) => { if (i) L.push('    break'); L.push('    ' + x.name); });
      L.push('  endmap', '');
    }
    L.push('endsurvey');
    return L.join('\n') + '\n';
  }
  function toThconfig(s, b) {
    return ['encoding  utf-8', 'source ' + b + '_hlavny.th', '',
      'select ' + b + '_mp@' + b, 'select ' + b + '_me@' + b, '',
      'export map -projection plan -o ' + b + '_podorys.pdf', 'export map -projection extended -o ' + b + '_rez.pdf', 'export model -o ' + b + '.lox', ''].join('\n');
  }

  function safeName(n) {
    return String(n || 'meranie').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'meranie';
  }
  function therionBundle(s, name) {
    const b = name || safeName(s.name);
    return [
      { name: b + '.th', text: toTherion(s) },
      ...['plan', 'elev'].flatMap(proj => {
        const base = b + (proj === 'plan' ? '_p' : '_e'), parts = xviParts(s, proj, base);
        return parts.map(x => ({ name: x.file, text: toXVI(s, proj, parts.length > 1 ? x.sc.id : null) })).concat([{ name: base + '.th2', text: toTh2(s, proj, base) }]);
      }),
      { name: b + '_hlavny.th', text: toMain(s, b) },
      { name: b + '.thconfig', text: toThconfig(s, b) },
      { name: b + '_pockettopo.txt', text: toPocketTopo(s) },
      { name: b + '.webtopo.json', text: JSON.stringify(s) }
    ];
  }

  // ============================== Spojenia meraní ==============================
  // Spojenie = tá istá stanica v dvoch meraniach (ako equate v Therione).
  // s.attach: kde je počiatočná stanica – stanica iného merania ('webtopo:<id>:<stanica>', staršie '12@Názov merania'),
  //           inak bod modelu v Lochu (WebTopo ho nepozná); s.links: ďalšie spojenia [{ st, ref }], napr. uzavretie slučky.
  // Polohy sa nevyrovnávajú: meranie sa posunie podľa prvého spojenia, ostatné ukážu uzáver (vyrovná Therion).
  const WEBTOPO_REF = 'webtopo:';
  const linkRef = (id, st) => WEBTOPO_REF + id + ':' + st;
  const plainName = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  // → { s, st } stanica iného merania, { gone: true } meranie zmazané, null bod modelu v Lochu / nič
  function resolveRef(ref, surveys, selfId) {
    ref = String(ref || '').trim();
    if (!ref) return null;
    if (ref.startsWith(WEBTOPO_REF)) {
      const [id, ...rest] = ref.slice(WEBTOPO_REF.length).split(':');
      const t = surveys.find(x => x.id === id && x.id !== selfId);
      return t ? { s: t, st: rest.join(':') } : { gone: true };
    }
    const k = ref.indexOf('@');
    if (k < 1) return null;
    const name = plainName(ref.slice(k + 1)), t = surveys.filter(x => x.id !== selfId && plainName(x.name) === name);
    return t.length === 1 ? { s: t[0], st: ref.slice(0, k) } : null;
  }
  function surveyLinks(s) {
    const L = [];
    if (s.attach) L.push({ st: s.start, ref: s.attach, primary: true });
    for (const l of s.links || []) if (l && l.st && l.ref) L.push({ st: l.st, ref: l.ref, primary: false });
    return L;
  }
  // Merania spojené s aktuálnym (aj cez ďalšie): posun každého do súradníc aktuálneho, spojenia, uzávery, problémy.
  function connectSurveys(surveys, curId, geoOf) {
    const byId = new Map(surveys.map(s => [s.id, s])), G = new Map();
    const geoFor = id => { if (!G.has(id)) G.set(id, geoOf(byId.get(id))); return G.get(id); };
    const edges = [], gone = [];
    for (const s of surveys) for (const l of surveyLinks(s)) {
      const r = resolveRef(l.ref, surveys, s.id);
      if (!r) continue;
      if (r.gone) { gone.push({ id: s.id, st: l.st }); continue; }
      edges.push({ a: s.id, as: l.st, b: r.s.id, bs: r.st, primary: l.primary });
    }
    edges.sort((x, y) => y.primary - x.primary);
    const off = new Map([[curId, [0, 0, 0]]]), used = new Set(), at = (id, st) => geoFor(id).pos.get(st);
    for (let progress = true; progress;) {
      progress = false;
      edges.forEach((e, k) => {
        if (used.has(k) || off.has(e.a) === off.has(e.b)) return;
        const [f, fs, t, ts] = off.has(e.a) ? [e.a, e.as, e.b, e.bs] : [e.b, e.bs, e.a, e.as];
        const P = at(f, fs), Q = at(t, ts);
        if (!P || !Q) return;
        const o = off.get(f);
        off.set(t, [P.x + o[0] - Q.x, P.y + o[1] - Q.y, P.z + o[2] - Q.z]);
        used.add(k); progress = true;
      });
    }
    const name = id => byId.get(id).name, links = [], closures = [], problems = [];
    edges.forEach((e, k) => {
      if (!off.has(e.a) && !off.has(e.b)) return;
      const P = at(e.a, e.as), Q = at(e.b, e.bs);
      if (!P || !Q) { problems.push('Stanica ' + (P ? e.bs : e.as) + ' nie je v meraní ' + name(P ? e.b : e.a)); return; }
      if (!off.has(e.a) || !off.has(e.b)) return;
      const oa = off.get(e.a), ob = off.get(e.b), A = [P.x + oa[0], P.y + oa[1], P.z + oa[2]], B = [Q.x + ob[0], Q.y + ob[1], Q.z + ob[2]];
      const link = Object.assign({}, e, { A, B });
      links.push(link);
      if (!used.has(k)) closures.push(Object.assign(link, { len: Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) }));
    });
    for (const x of gone) if (off.has(x.id)) problems.push('Meranie, na ktoré je napojená stanica ' + x.st + ' (' + name(x.id) + '), už nie je');
    const members = [...off.keys()].map(id => ({ s: byId.get(id), g: geoFor(id), off: off.get(id) }));
    return { members, links, closures, problems };
  }
  // názvy pre Therion bez opakovania (dve merania s rovnakým názvom)
  function uniqueNames(list) {
    const seen = new Set();
    return list.map(s => { const b = safeName(s.name); let n = b; for (let k = 2; seen.has(n); k++) n = b + '_' + k; seen.add(n); return n; });
  }
  function linkedEquates(cn, names) {
    const idx = new Map(cn.members.map((m, k) => [m.s.id, names[k]])), seen = new Set(), L = [];
    for (const e of cn.links) {
      const x = 'equate ' + e.as + '@' + idx.get(e.a) + ' ' + e.bs + '@' + idx.get(e.b);
      if (!seen.has(x)) { seen.add(x); L.push(x); }
    }
    return L;
  }
  const linkedTitle = cn => 'Spojené merania: ' + cn.members.map(m => String(m.s.name).replace(/"/g, '')).join(', ');
  // jeden .th: každé meranie ako survey, spojenia ako equate
  function linkedTherion(cn) {
    const names = uniqueNames(cn.members.map(m => m.s)), root = names[0] + '_spojene';
    const L = ['encoding  utf-8', '# Spojené merania – export WebTopo ' + isoDate(Date.now()), 'survey ' + root + ' -title "' + linkedTitle(cn) + '"'];
    cn.members.forEach((m, k) => {
      const body = toTherion(m.s).split('\n').slice(1);
      while (body.length && !body[body.length - 1].trim()) body.pop();
      L.push('', '  survey ' + names[k] + ' -title "' + String(m.s.name).replace(/"/g, '') + '"', ...body.map(l => l ? '    ' + l : ''), '  endsurvey');
    });
    const eq = linkedEquates(cn, names);
    if (eq.length) L.push('', '  centreline', ...eq.map(x => '    ' + x), '  endcentreline');
    L.push('endsurvey');
    return { name: root, text: L.join('\n') + '\n' };
  }
  // balík: každé meranie vo vlastnom priečinku (ako samostatný balík) + hlavný súbor celku a thconfig
  function linkedBundle(cn) {
    const names = uniqueNames(cn.members.map(m => m.s)), root = names[0] + '_spojene', files = [];
    cn.members.forEach((m, k) => therionBundle(m.s, names[k]).forEach(f => files.push({ name: names[k] + '/' + f.name, text: f.text })));
    const eq = linkedEquates(cn, names);
    const M = ['encoding  utf-8', '# Spojené merania – hlavný súbor (WebTopo)', 'survey ' + root + ' -title "' + linkedTitle(cn) + '"'];
    names.forEach(b => M.push('  input ' + b + '/' + b + '_hlavny.th'));
    if (eq.length) M.push('', '  centreline', ...eq.map(x => '    ' + x), '  endcentreline');
    for (const [key, pj] of [['p', 'plan'], ['e', 'extended']]) M.push('', '  map ' + root + '_m' + key + ' -projection ' + pj, ...names.map(b => '    ' + b + '_m' + key + '@' + b), '  endmap');
    M.push('endsurvey');
    files.push({ name: root + '_hlavny.th', text: M.join('\n') + '\n' });
    files.push({ name: root + '.thconfig', text: ['encoding  utf-8', 'source ' + root + '_hlavny.th', '',
      'select ' + root + '_mp@' + root, 'select ' + root + '_me@' + root, '',
      'export map -projection plan -o ' + root + '_podorys.pdf', 'export map -projection extended -o ' + root + '_rez.pdf', 'export model -o ' + root + '.lox', ''].join('\n') });
    return { name: root, files, dirs: names };
  }

  // ============================== Importy ==============================
  function fromPocketTopo(text, name) {
    const s = newSurvey(name || 'Import PocketTopo');
    const lines = String(text).split(/\r?\n/);
    let sec = null, sub = null, inData = false, stroke = null, date = s.date, first = true;
    const raw = { plan: [], elev: [] };
    for (const line of lines) {
      const ln = line.trim();
      if (ln === 'FIX' || ln === 'TRIP' || ln === 'PLAN' || ln === 'ELEVATION') { sec = ln; sub = null; inData = false; stroke = null; continue; }
      if (!ln) continue;
      if (sec === 'FIX') {
        const f = ln.split(/\s+/);
        if (f.length >= 4) s.fix = { st: f[0], x: +f[1], y: +f[2], z: +f[3] };
      } else if (sec === 'TRIP') {
        if (inData) {
          let f = line.split('\t').map(x => x.trim());
          if (f.length < 5) { const w = ln.split(/\s+/); f = w.length === 5 ? [w[0], ''].concat(w.slice(1)) : w; }
          if (f.length < 5) continue;
          const t = Date.parse(date + 'T12:00:00');
          const sh = { id: uid(), from: f[0], to: f[1], a: norm360(+f[2]), i: +f[3], d: +f[4], ext: f[5] === '<' ? -1 : 1, t: isNaN(t) ? s.created : t, c: '' };
          if (first) { s.start = sh.from; first = false; }
          s.shots.push(sh);
        } else if (/^DATE/.test(ln)) { date = ln.slice(4).trim(); if (s.shots.length === 0) s.date = date; }
        else if (/^DECLINATION/.test(ln)) s.decl = parseFloat(ln.slice(11)) || 0;
        else if (ln === 'DATA') inData = true;
      } else if (sec === 'PLAN' || sec === 'ELEVATION') {
        const proj = sec === 'PLAN' ? 'plan' : 'elev';
        if (ln === 'STATIONS' || ln === 'SHOTS') { sub = ln; stroke = null; continue; }
        if (/^POLYLINE/.test(ln)) {
          sub = 'POLY';
          let col = (ln.split(/\s+/)[1] || 'black').toLowerCase();
          if (col === 'grey') col = 'gray';
          if (COLORS.indexOf(col) < 0) col = 'black';
          stroke = { col, abs: [] }; raw[proj].push(stroke); continue;
        }
        if (sub === 'POLY' && stroke) { const w = ln.split(/\s+/); if (w.length >= 2) stroke.abs.push(+w[0], +w[1]); }
      }
    }
    const legs = s.shots.filter(x => x.to);
    if (legs.length) { s.cur = legs[legs.length - 1].to; s.ext = legs[legs.length - 1].ext; } else if (s.shots.length) s.cur = s.shots[s.shots.length - 1].from;
    s.next = suggestNext(s, s.cur);
    const geo = compute(s);
    for (const proj of ['plan', 'elev']) for (const st of raw[proj]) if (st.abs.length >= 2) s.sketch[proj].push(makeStroke(st.abs, st.col, geo, proj));
    return s;
  }
  // ============================== Import z TopoDroidu ==============================
  // Archív (TopoDroid → Export → zip): manifest, survey.sql (riadky INSERT ako DataHelper.dumpToFile) a náčrty
  // <meranie>-<náčrt>.tdr. Formát .tdr podľa DrawingIO.java: DataOutputStream (big-endian), 20 jednotiek na meter,
  // počiatočná stanica náčrtu na (100, 120), os y dole; za 'F' ide 'D' (info náčrtu) a 'X' (stanice s polohou).
  async function inflateRaw(data) {
    const ds = new DecompressionStream('deflate-raw');
    return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
  }
  async function unzip(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Súbor nie je zip');
    const n = dv.getUint16(e + 10, true), out = new Map(), td = new TextDecoder();
    let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Poškodený zip');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
        xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (name.endsWith('/')) continue;
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), data = u8.subarray(ds, ds + csize);
      if (method === 0) out.set(name, data.slice());
      else if (method === 8) out.set(name, await inflateRaw(data));
    }
    return out;
  }
  // jeden riadok survey.sql: INSERT into <tabuľka> values( 1, "a", 2.5, ... ); úvodzovky v texte sú ako ESC (0x1b)
  function tdSqlRow(line) {
    const m = /^INSERT\s+into\s+(\w+)\s+values\s*\((.*)\)\s*;?\s*$/i.exec(line.trim());
    if (!m) return null;
    const s = m[2], v = [];
    for (let k = 0; k < s.length;) {
      const c = s[k];
      if (c === ',' || c === ' ' || c === '\t') { k++; continue; }
      if (c === '"') { let j = s.indexOf('"', k + 1); if (j < 0) j = s.length; v.push(s.slice(k + 1, j).replace(/\u001b/g, '"')); k = j + 1; continue; }
      let j = k; while (j < s.length && s[j] !== ',' && s[j] !== ' ') j++;
      v.push(s.slice(k, j)); k = j;
    }
    return { table: m[1].toLowerCase(), v };
  }
  function parseTdr(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), td = new TextDecoder();
    let p = 0, ver = 0;
    const i32 = () => { const v = dv.getInt32(p); p += 4; return v; }, f32 = () => { const v = dv.getFloat32(p); p += 4; return v; },
      u8r = () => u8[p++], utf = () => { const n = dv.getUint16(p); p += 2; const s = td.decode(u8.subarray(p, p + n)); p += n; return s; };
    const r = { ver: 0, name: '', type: -1, lines: [], areas: [], points: [], stations: new Map(), start: '', skipped: 0 };
    // čiara/plocha: body s prípadnými riadiacimi bodmi Béziera (z predošlého bodu) → lomená čiara
    const path = n => {
      const out = [];
      for (let k = 0; k < n; k++) {
        const x = f32(), y = f32(), cp = u8r();
        if (cp === 1) {
          const x1 = f32(), y1 = f32(), x2 = f32(), y2 = f32();
          if (out.length) {
            const x0 = out[out.length - 2], y0 = out[out.length - 1];
            for (let j = 1; j < 6; j++) {
              const t = j / 6, a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), d = t ** 3;
              out.push(a * x0 + b * x1 + c * x2 + d * x, a * y0 + b * y1 + c * y2 + d * y);
            }
          }
        }
        out.push(x, y);
      }
      return out;
    };
    try {
      for (let done = false; !done && p < u8.length;) {
        const w = String.fromCharCode(u8r());
        switch (w) {
          case 'V': ver = r.ver = i32(); break;
          case 'I': p += 16; if (i32() === 1) p += 16; break;
          case 'S': r.name = utf(); r.type = i32(); if (r.type === 8) i32(); utf(); utf(); utf(); break;
          case 'N': i32(); break;
          case 'P': {
            const x = f32(), y = f32(), th = utf(); if (ver >= 401147) utf();
            f32(); i32(); if (ver >= 401090) i32(); if (ver >= 401160) i32(); if (ver >= 303066) utf(); utf();
            r.points.push({ th, x, y }); break;
          }
          case 'L': {
            const th = utf(); if (ver >= 401147) utf();
            const closed = u8r() === 1; u8r(); i32();
            if (ver >= 602055) i32(); if (ver >= 401090) i32(); if (ver >= 401160) i32(); if (ver >= 604088) i32(); utf();
            const pts = path(i32());
            if (closed && pts.length > 4) pts.push(pts[0], pts[1]);
            r.lines.push({ th, pts }); break;
          }
          case 'A': {
            const th = utf(); if (ver >= 401147) utf();
            utf(); i32(); u8r(); f32();
            if (ver >= 401090) i32(); if (ver >= 401160) i32(); if (ver >= 604096) i32(); if (ver >= 604098) utf();
            const pts = path(i32());
            if (pts.length > 4) pts.push(pts[0], pts[1]);
            r.areas.push({ th, pts }); break;
          }
          case 'T': f32(); f32(); if (ver > 207043) f32(); i32(); if (ver > 401090) i32(); if (ver > 401160) i32(); utf(); utf(); r.skipped++; break;
          case 'Y': {
            f32(); f32(); if (ver > 207043) f32(); i32(); if (ver >= 401090) i32(); if (ver >= 401160) i32(); utf(); utf(); i32();
            if (ver >= 602067) { utf(); if (i32() === 1) p += 12; }
            r.skipped++; break;
          }
          case 'Z': f32(); f32(); if (ver > 207043) f32(); i32(); if (ver >= 401090) i32(); if (ver > 401160) i32(); utf(); utf(); i32(); r.skipped++; break;
          case 'J': i32(); f32(); f32(); if (ver >= 401090) i32(); if (ver >= 401160) i32(); break;
          case 'U': f32(); f32(); i32(); if (ver >= 401090) i32(); if (ver >= 401160) i32(); utf(); break;
          case 'X': {
            const x = f32(), y = f32(), nm = utf(); if (ver >= 401090) i32(); if (ver >= 401160) i32();
            if (ver >= 207038 && i32() !== -1) p += 8;
            if (nm && !r.stations.has(nm)) r.stations.set(nm, [x, y]); break;
          }
          case 'D': p += 20; r.start = utf(); utf(); utf(); utf(); break;
          case 'F': break;
          default: done = true;
        }
      }
    } catch (e) { if (!r.name) throw new Error('Súbor nie je náčrt TopoDroidu (.tdr)'); }
    if (!r.ver) throw new Error('Súbor nie je náčrt TopoDroidu (.tdr)');
    return r;
  }
  // symboly TopoDroidu → farby pera (body ako bodky, plochy ako obrys); null = vynechať
  const TD_BLUE = /water|ice|snow|sump|spring|sink|drip|flow/, TD_BROWN = /sand|pebble|debris|block|clay|gravel|guano|mud|sediment|rock|soil|root|vegetable/;
  function tdrColor(kind, th) {
    th = String(th || '').toLowerCase();
    if (/^(label|station|photo|audio|remark|user)$/.test(th) && kind === 'P') return null;
    if (TD_BLUE.test(th)) return 'blue';
    if (kind === 'L') {
      if (/^wall/.test(th)) return 'black';
      if (/border|slope|pit|chimney|step|overhang|contour|meander|ceiling|floor|gradient/.test(th)) return 'brown';
      return 'gray';
    }
    if (TD_BROWN.test(th)) return 'brown';
    if (kind === 'P' && /continuation|danger|dig|air|entrance|draught/.test(th)) return 'red';
    if (kind === 'P') return 'green';   // kvaple a iné výplne
    return 'brown';
  }
  // čiary z .tdr do pôdorysu/rezu merania: každá sa ukotví k najbližšej stanici náčrtu, ktorú meranie pozná
  // (ako v TopoDroide), bez staníc k počiatočnej stanici náčrtu na (100, 120)
  function tdrStrokes(t, s, geo) {
    const proj = t.type === 1 ? 'plan' : t.type === 2 ? 'elev' : null;
    const res = { proj, strokes: [], lines: 0, areas: 0, points: 0, skipped: t.skipped, matched: 0 };
    if (!proj) return res;
    const K = 20, st = [];
    for (const [name, xy] of t.stations) if (geo.pos.has(name)) st.push([name, xy[0], xy[1]]);
    res.matched = st.length;
    if (!st.length) {
      const s0 = [t.start, s.start].find(n => n && geo.pos.has(n));
      if (!s0) return res;
      st.push([s0, 100, 120]);
    }
    const add = (sc, col, kind) => {
      if (!col || sc.length < 2) return false;
      let bx = 0, by = 0; const n = sc.length / 2;
      for (let k = 0; k < sc.length; k += 2) { bx += sc[k]; by += sc[k + 1]; }
      bx /= n; by /= n;
      let a = st[0], best = Infinity;
      for (const q of st) { const d = (q[1] - bx) ** 2 + (q[2] - by) ** 2; if (d < best) { best = d; a = q; } }
      const o = projXY(geo.pos.get(a[0]), proj);
      res.strokes.push({ id: uid(), col, anc: a[0], o: [+o[0].toFixed(3), +o[1].toFixed(3)],
        pts: sc.map((v, k) => +((k & 1 ? a[2] - v : v - a[1]) / K).toFixed(3)) });
      res[kind]++;
      return true;
    };
    for (const l of t.lines) if (!add(l.pts, tdrColor('L', l.th), 'lines')) res.skipped++;
    for (const a of t.areas) if (!add(a.pts, tdrColor('A', a.th), 'areas')) res.skipped++;
    for (const q of t.points) if (!add([q.x, q.y], tdrColor('P', q.th), 'points')) res.skipped++;
    return res;
  }
  async function fromTopoDroid(files) {
    const td = new TextDecoder();
    const sql = files.get('survey.sql');
    if (!sql) throw new Error('V zipe nie je survey.sql – v TopoDroide použi Export → Archív (zip)');
    const man = files.has('manifest') ? td.decode(files.get('manifest')).split(/\r?\n/) : [];
    const dbv = parseInt(man[1], 10) || 60;
    const rows = td.decode(sql).split(/\r?\n/).map(tdSqlRow).filter(Boolean);
    const sr = rows.find(r => r.table === 'surveys');
    const s = newSurvey(sr ? sr.v[1] : (man[2] || 'TopoDroid'));
    if (sr) {
      let k = 2;
      const day = sr.v[k++], team = sr.v[k++], decl = dbv > 14 ? +sr.v[k++] : 0, com = sr.v[k++], init = dbv > 22 ? sr.v[k++] : '';
      // deklinácia 1080 (a nad 720) = v TopoDroide nezadaná
      s.date = parseDate(day) || s.date; s.team = team || ''; s.decl = isFinite(decl) && Math.abs(decl) < 720 ? decl : 0; s.comment = com || '';
      s.tdInit = init;
    }
    const t0 = Date.parse(s.date + 'T12:00:00');
    const shots = rows.filter(r => r.table === 'shots').map(r => r.v).sort((a, b) => +a[1] - +b[1]);
    const cnt = { deleted: 0, blank: 0, back: 0 };
    let leg = null;
    const close = () => { if (leg && leg.raw.length > 1) Object.assign(leg, averageShots(leg.raw.map(x => ({ d: x[0], a: x[1], i: x[2] })))); leg = null; };
    for (const v of shots) {
      const from = v[2] || '', to = v[3] || '', d = +v[4], a = +v[5], i = +v[6], ext = +v[11], lt = +v[13], status = +v[14], com = v[15] || '';
      const t = +v[17] > 0 ? +v[17] * 1000 : (isNaN(t0) ? s.created : t0);
      if (status !== 0) { cnt.deleted++; continue; }
      if (!(d >= 0) || !isFinite(a) || !isFinite(i)) continue;
      if (lt === 1 || (!from && !to && leg && lt === 0 && Math.abs(d - leg.raw[0][0]) < Math.max(0.05, 0.02 * d))) {   // ďalší zámer ťahu
        if (leg) { leg.raw.push([d, norm360(a), i]); continue; }
      }
      if (lt === 3) { cnt.back++; continue; }   // spätný ťah (kontrolný)
      if (from && to) {
        close();
        leg = { id: uid(), from, to, d, a: norm360(a), i, ext: ext === -1 ? -1 : 1, t, c: com, raw: [[d, norm360(a), i]] };
        s.shots.push(leg); continue;
      }
      close();
      if (from || to) {   // zámer; „obrátený“ (len Do) ide zo stanice Do opačným smerom
        const sh = { id: uid(), from: from || to, to: '', d, a: norm360(from ? a : a + 180), i: from ? i : -i, ext: ext === -1 ? -1 : 1, t, c: com };
        if (lt >= 6 && lt <= 9) sh.scan = true;
        s.shots.push(sh);
      } else cnt.blank++;
    }
    close();
    for (const sh of s.shots) if (sh.raw && sh.raw.length < 2) delete sh.raw;
    if (!s.shots.length) throw new Error('V archíve nie sú žiadne zámery');
    const names = new Set(); for (const sh of s.shots) { names.add(sh.from); if (sh.to) names.add(sh.to); }
    s.start = s.tdInit && names.has(s.tdInit) ? s.tdInit : s.shots[0].from;
    delete s.tdInit;
    const fx = rows.find(r => r.table === 'fixeds' && +r.v[8] === 0 && names.has(r.v[2]));
    if (fx) {
      const v = fx.v, cs = String(v[10] || '');
      if (cs && /5514|jtsk/i.test(cs) && v.length > 13) s.fix = { st: v[2], cs: 'EPSG:5514', x: +v[11], y: +v[12], z: +v[13] };
      else s.fix = { st: v[2], cs: 'long-lat', x: +(+v[3]).toFixed(7), y: +(+v[4]).toFixed(7), z: +(+v[6] || +v[5]).toFixed(1) };
    }
    // poznámky: súbor <meranie>.txt z archívu a komentáre staníc
    const note = files.get(s.name + '.txt') || files.get((man[2] || '').trim() + '.txt');
    const notes = [s.comment, note ? td.decode(note).trim() : ''];
    for (const r of rows) if (r.table === 'stations' && r.v[2] && r.v[3]) notes.push(r.v[2] + ': ' + r.v[3]);
    s.comment = notes.filter(Boolean).join('\n');
    const legs = s.shots.filter(x => x.to);
    if (legs.length) { s.cur = legs[legs.length - 1].to; s.ext = legs[legs.length - 1].ext; } else s.cur = s.shots[s.shots.length - 1].from;
    s.next = suggestNext(s, s.cur);
    fixStart(s);
    // náčrty: pôdorys a rozvinutý rez (rezy a premietnutý rez sa vynechajú)
    const geo = compute(s), sum = { plan: 0, elev: 0, lines: 0, points: 0, areas: 0, skipped: 0, other: 0 };
    for (const [name, data] of files) {
      if (!/\.tdr$/i.test(name)) continue;
      let t; try { t = parseTdr(data); } catch (e) { sum.other++; continue; }
      const r = tdrStrokes(t, s, geo);
      if (!r.proj) { sum.other++; continue; }
      s.sketch[r.proj].push(...r.strokes);
      sum[r.proj]++; sum.lines += r.lines; sum.points += r.points; sum.areas += r.areas; sum.skipped += r.skipped;
    }
    return { s, cnt, sum };
  }
  function fromJSON(text) {
    const o = JSON.parse(text);
    if (!o || !Array.isArray(o.shots)) throw new Error('Súbor nie je záloha WebTopo');
    return normalizeSurvey(o);
  }

  // ============================== ZIP (bez kompresie) ==============================
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, when) { // files: [{name, text|data}]
    const enc = new TextEncoder(), d = new Date(when || Date.now());
    const dtime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const ddate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = f.data || enc.encode(f.text || ''), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dtime, true); h.setUint16(12, ddate, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dtime, true); c.setUint16(14, ddate, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const csize = central.reduce((n, p) => n + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    const all = parts.concat(central, [new Uint8Array(e.buffer)]);
    const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
    let o = 0; for (const p of all) { out.set(p, o); o += p.length; }
    return out;
  }

  // ============================== Kalibrácia DistoX ==============================
  // Algoritmus Beata Heeba, autora DistoX a PocketTopo: B. Heeb, „A general calibration algorithm for
  // 3-axis compass/clinometer devices“, CREG Journal 73 (2008). Prepis do JavaScriptu podľa
  // CalibAlgorithm.java zo SexyTopo (preklad Heebovho C# kódu z PocketTopo, GPL-3.0). Kódovanie
  // koeficientov porovnané s CalibTransform.java z TopoDroidu (GPL-3.0). Výsledky overené proti
  // pôvodnému Java kódu na tých istých surových dátach (test/core.test.js).
  const CAL = { FV: 24000, FM: 16384, FN: 2796, EPS: 1e-6, MAX_IT: 200, SET_TOL: 50, SAME_DIR: 30, N_COEFF: 52, ADDR: 0x8010 };
  const V3 = (x, y, z) => ({ x, y, z });
  const v0 = () => V3(0, 0, 0);
  const vAdd = (a, b) => V3(a.x + b.x, a.y + b.y, a.z + b.z);
  const vSub = (a, b) => V3(a.x - b.x, a.y - b.y, a.z - b.z);
  const vMul = (a, s) => V3(a.x * s, a.y * s, a.z * s);
  const vDot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const vCross = (a, b) => V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const vAbs = a => Math.sqrt(vDot(a, a));
  const vNorm = a => vMul(a, 1 / vAbs(a));
  const vMaxDiff = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  const vTurnX = (v, a) => { const s = Math.sin(a), c = Math.cos(a); return V3(v.x, c * v.y - s * v.z, c * v.z + s * v.y); };
  // matica = tri riadky
  const M3 = (x, y, z) => ({ x, y, z });
  const m0 = () => M3(v0(), v0(), v0());
  const m1 = () => M3(V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1));
  const outer = (a, b) => M3(vMul(b, a.x), vMul(b, a.y), vMul(b, a.z));
  const mAdd = (a, b) => M3(vAdd(a.x, b.x), vAdd(a.y, b.y), vAdd(a.z, b.z));
  const mSub = (a, b) => M3(vSub(a.x, b.x), vSub(a.y, b.y), vSub(a.z, b.z));
  const mMul = (a, s) => M3(vMul(a.x, s), vMul(a.y, s), vMul(a.z, s));
  const mVec = (a, v) => V3(vDot(a.x, v), vDot(a.y, v), vDot(a.z, v));
  const mT = m => M3(V3(m.x.x, m.y.x, m.z.x), V3(m.x.y, m.y.y, m.z.y), V3(m.x.z, m.y.z, m.z.z));
  const mMat = (a, b) => { const t = mT(b); return M3(mVec(t, a.x), mVec(t, a.y), mVec(t, a.z)); };
  const mInv = m => { const t = mT(m), ad = M3(vCross(t.y, t.z), vCross(t.z, t.x), vCross(t.x, t.y)); return mMul(ad, 1 / vDot(t.x, ad.x)); };
  const mMaxDiff = (a, b) => Math.max(vMaxDiff(a.x, b.x), vMaxDiff(a.y, b.y), vMaxDiff(a.z, b.z));

  function calOptVectors(gr, mr, alpha) {
    const no = vNorm(vCross(gr, mr)), s = Math.sin(alpha), c = Math.cos(alpha);
    const gx = vNorm(vAdd(vAdd(vMul(mr, c), vMul(vCross(mr, no), s)), gr));
    return [gx, vAdd(vMul(gx, c), vMul(vCross(no, gx), s))];
  }
  function calTurnVectors(gxp, mxp, gr, mr) {
    const s = gr.z * gxp.y - gr.y * gxp.z + mr.z * mxp.y - mr.y * mxp.z;
    const c = gr.y * gxp.y + gr.z * gxp.z + mr.y * mxp.y + mr.z * mxp.z;
    const a = Math.atan2(s, c);
    return [vTurnX(gxp, a), vTurnX(mxp, a)];
  }
  function calOverflow(m, v) {
    const max = Math.max(mMaxDiff(m, m0()) * CAL.FM, vMaxDiff(v, v0()) * CAL.FV);
    return max > 32767 ? [mMul(m, 32767 / max), vMul(v, 32767 / max)] : [m, v];
  }
  const calSat = x => Math.max(-127 / CAL.FN, Math.min(127 / CAL.FN, x));

  // g, m: surové hodnoty / FV v poradí pre algoritmus (prvých 16 = štyri skupiny po štyri v rovnakom smere).
  // Vracia koeficienty, počet iterácií a priemernú chybu delta v % (PocketTopo: má byť pod 0,5).
  function calOptimize(g, m, nonLinear) {
    const num = g.length;
    if (num < 16) throw new Error('Kalibrácia potrebuje aspoň 16 meraní');
    const gr = [], mr = [], gx = [], mx = [], gl = [], gs = [];
    const invNum = 1 / num;
    let sumG = v0(), sumM = v0(), sumG2 = m0(), sumM2 = m0(), sa = 0, ca = 0;
    for (let i = 0; i < num; i++) {
      sa += vAbs(vCross(g[i], m[i])); ca += vDot(g[i], m[i]);
      sumG = vAdd(sumG, g[i]); sumM = vAdd(sumM, m[i]);
      sumG2 = mAdd(sumG2, outer(g[i], g[i])); sumM2 = mAdd(sumM2, outer(m[i], m[i]));
      gl[i] = g[i];
      gs[i] = M3(V3(g[i].x * g[i].x - 0.5, 0, 0), V3(0, g[i].y * g[i].y - 0.5, 0), V3(0, 0, g[i].z * g[i].z - 0.5));
    }
    let alpha = Math.atan2(sa, ca);
    let avG = vMul(sumG, invNum);
    const avM = vMul(sumM, invNum);
    let invG = mInv(mSub(sumG2, outer(sumG, avG)));
    const invM = mInv(mSub(sumM2, outer(sumM, avM)));
    let nl = v0(), aG = m1(), aM = m1(), bG = vSub(v0(), avG), bM = vSub(v0(), avM), aG0, aM0, it = 0;
    do {
      for (let i = 0; i < num; i++) { gr[i] = vAdd(mVec(aG, gl[i]), bG); mr[i] = vAdd(mVec(aM, m[i]), bM); }
      sa = ca = 0;
      for (let i = 0; i < num; i++) {
        if (i < 16) { // štyri skupiny po štyri merania v rovnakom smere
          const first = i;
          let grp = v0(), mrp = v0();
          for (; i < first + 4; i++) { const t = calTurnVectors(gr[i], mr[i], gr[first], mr[first]); grp = vAdd(grp, t[0]); mrp = vAdd(mrp, t[1]); }
          const [gxp, mxp] = calOptVectors(grp, mrp, alpha);
          sa += vAbs(vCross(mrp, gxp)); ca += vDot(mrp, gxp);
          for (i = first; i < first + 4; i++) { const t = calTurnVectors(gxp, mxp, gr[i], mr[i]); gx[i] = t[0]; mx[i] = t[1]; }
          i--;
        } else {
          const t = calOptVectors(gr[i], mr[i], alpha); gx[i] = t[0]; mx[i] = t[1];
          sa += vAbs(vCross(mr[i], gx[i])); ca += vDot(mr[i], gx[i]);
        }
      }
      alpha = Math.atan2(sa, ca);
      let avGx = v0(), avMx = v0(), sumGxG = m0(), sumMxM = m0();
      for (let i = 0; i < num; i++) {
        avGx = vAdd(avGx, gx[i]); avMx = vAdd(avMx, mx[i]);
        sumGxG = mAdd(sumGxG, outer(gx[i], gl[i])); sumMxM = mAdd(sumMxM, outer(mx[i], m[i]));
      }
      aG0 = aG; aM0 = aM;
      avGx = vMul(avGx, invNum); avMx = vMul(avMx, invNum);
      aG = mMat(mSub(sumGxG, outer(avGx, sumG)), invG);
      aM = mMat(mSub(sumMxM, outer(avMx, sumM)), invM);
      aG.y.z = aG.z.y = (aG.y.z + aG.z.y) * 0.5; // symetrické aG(y,z)
      bG = vSub(avGx, mVec(aG, avG));
      bM = vSub(avMx, mVec(aM, avM));
      if (nonLinear) {
        let psum = m0(), qsum = v0();
        for (let i = 0; i < num; i++) {
          const p = mMat(aG, gs[i]), q = vSub(vSub(gx[i], mVec(aG, g[i])), bG), pt = mT(p);
          psum = mAdd(psum, mMat(pt, p)); qsum = vAdd(qsum, mVec(pt, q));
        }
        nl = mVec(mInv(psum), qsum);
        nl = V3(calSat(nl.x), calSat(nl.y), calSat(nl.z));
        sumG = v0(); sumG2 = m0();
        for (let i = 0; i < num; i++) {
          gl[i] = vAdd(g[i], mVec(gs[i], nl));
          sumG = vAdd(sumG, gl[i]); sumG2 = mAdd(sumG2, outer(gl[i], gl[i]));
        }
        avG = vMul(sumG, invNum);
        invG = mInv(mSub(sumG2, outer(sumG, avG)));
      }
      it++;
    } while (it < CAL.MAX_IT && Math.max(mMaxDiff(aG, aG0), mMaxDiff(aM, aM0)) > CAL.EPS);
    [aG, bG] = calOverflow(aG, bG);
    [aM, bM] = calOverflow(aM, bM);
    let delta = 0;
    for (let i = 0; i < num; i++) { const dg = vSub(gx[i], gr[i]), dm = vSub(mx[i], mr[i]); delta += vDot(dg, dg) + vDot(dm, dm); }
    return { aG, bG, aM, bM, nl, nonLinear: !!nonLinear, it, delta: Math.sqrt(delta / num) * 100 };
  }

  // koeficienty ↔ 52 bajtov pamäte DistoX od adresy 0x8010
  function calCoeff(c) {
    const out = new Uint8Array(CAL.N_COEFF), FV = CAL.FV, FM = CAL.FM;
    const vals = [c.bG.x * FV, c.aG.x.x * FM, c.aG.x.y * FM, c.aG.x.z * FM, c.bG.y * FV, c.aG.y.x * FM, c.aG.y.y * FM, c.aG.y.z * FM,
      c.bG.z * FV, c.aG.z.x * FM, c.aG.z.y * FM, c.aG.z.z * FM, c.bM.x * FV, c.aM.x.x * FM, c.aM.x.y * FM, c.aM.x.z * FM,
      c.bM.y * FV, c.aM.y.x * FM, c.aM.y.y * FM, c.aM.y.z * FM, c.bM.z * FV, c.aM.z.x * FM, c.aM.z.y * FM, c.aM.z.z * FM];
    vals.forEach((v, k) => { const r = Math.round(v); out[2 * k] = r & 0xff; out[2 * k + 1] = (r >> 8) & 0xff; });
    if (c.nonLinear) [c.nl.x, c.nl.y, c.nl.z].forEach((x, k) => { out[48 + k] = (Math.round(x * CAL.FN) - 1) & 0xff; });
    else out[48] = out[49] = out[50] = 0xff; // 0xFF = bez nelineárnej korekcie
    out[51] = 0xff;
    return out;
  }
  function calFromCoeff(b) {
    const i16 = k => { const v = b[2 * k] | (b[2 * k + 1] << 8); return v >= 32768 ? v - 65536 : v; };
    const FV = CAL.FV, FM = CAL.FM, ba = o => [V3(i16(o) / FV, i16(o + 4) / FV, i16(o + 8) / FV),
      M3(V3(i16(o + 1) / FM, i16(o + 2) / FM, i16(o + 3) / FM), V3(i16(o + 5) / FM, i16(o + 6) / FM, i16(o + 7) / FM), V3(i16(o + 9) / FM, i16(o + 10) / FM, i16(o + 11) / FM))];
    const [bG, aG] = ba(0), [bM, aM] = ba(12);
    const nlb = k => { const s = b[48 + k] >= 128 ? b[48 + k] - 256 : b[48 + k]; return (1 + s) / CAL.FN; };
    const nonLinear = b.length > 50 && !(b[48] === 0xff && b[49] === 0xff && b[50] === 0xff);
    return { aG, bG, aM, bM, nl: nonLinear ? V3(nlb(0), nlb(1), nlb(2)) : v0(), nonLinear };
  }
  // surové hodnoty → kalibrované vektory g a m
  function calApply(c, r) {
    const g = V3(r.gx / CAL.FV, r.gy / CAL.FV, r.gz / CAL.FV), m = V3(r.mx / CAL.FV, r.my / CAL.FV, r.mz / CAL.FV);
    const gl = V3(g.x + (g.x * g.x - 0.5) * c.nl.x, g.y + (g.y * g.y - 0.5) * c.nl.y, g.z + (g.z * g.z - 0.5) * c.nl.z);
    return [vAdd(mVec(c.aG, gl), c.bG), vAdd(mVec(c.aM, m), c.bM)];
  }
  // smer lasera z vektorov g a m (laser = os x senzorov)
  function calDirection(g, m) {
    const down = vNorm(g), east = vNorm(vCross(down, m)), north = vCross(east, down);
    return { i: Math.asin(Math.max(-1, Math.min(1, -down.x))) * R2D, a: norm360(Math.atan2(east.x, north.x) * R2D), roll: Math.atan2(g.y, g.z) * R2D };
  }
  const calRawDir = r => calDirection(V3(r.gx, r.gy, r.gz), V3(r.mx, r.my, r.mz));
  const calVec = d => V3(Math.cos(d.i * D2R) * Math.cos(d.a * D2R), Math.cos(d.i * D2R) * Math.sin(d.a * D2R), -Math.sin(d.i * D2R));
  const calAngle = (a, b) => Math.acos(Math.max(-1, Math.min(1, vDot(a, b)))) * R2D;
  // po sebe idúce merania v rovnakom smere (jeden smer, viac natočení) – podľa nekalibrovaných smerov
  function calSets(rs) {
    const sets = []; let cur = null, sum = null;
    rs.forEach((r, i) => {
      if (!r) { cur = null; return; }
      const d = calVec(calRawDir(r));
      if (cur && calAngle(d, vNorm(sum)) <= CAL.SET_TOL) { cur.push(i); sum = vAdd(sum, d); }
      else { cur = [i]; sets.push(cur); sum = d; }
    });
    return sets;
  }
  // poradie pre algoritmus: prvé štyri sady s aspoň štyrmi meraniami (po štyri), potom ostatné
  function calOrder(sets, n) {
    const grp = sets.filter(s => s.length >= 4).slice(0, 4);
    if (grp.length < 4) return Array.from({ length: n }, (_, i) => i);
    const order = [].concat(...grp.map(s => s.slice(0, 4))), used = new Set(order);
    for (let i = 0; i < n; i++) if (!used.has(i)) order.push(i);
    return order;
  }
  const CAL_POINTING = ['horizontal', 'cornerUp', 'cornerDown', 'up', 'down'];
  const CAL_TARGET = { horizontal: 4, cornerUp: 4, cornerDown: 4, up: 1, down: 1 };
  const calPointing = inc => Math.abs(inc) < 20 ? 'horizontal' : Math.abs(inc) > 65 ? (inc > 0 ? 'up' : 'down') : (inc > 0 ? 'cornerUp' : 'cornerDown');
  // pokrytie smerov: stredy stien a rohy kocky, každý pri viacerých natočeniach
  function calCoverage(rs) {
    const sets = calSets(rs), dirs = [], count = { horizontal: 0, cornerUp: 0, cornerDown: 0, up: 0, down: 0 };
    for (const set of sets) {
      const d = vNorm(set.reduce((a, i) => vAdd(a, calVec(calRawDir(rs[i]))), v0()));
      if (dirs.every(k => calAngle(k, d) > CAL.SAME_DIR)) { dirs.push(d); count[calPointing(Math.asin(-d.z) * R2D)]++; }
    }
    const complete = sets.filter(s => s.length >= 4).length;
    const ok = CAL_POINTING.every(p => count[p] >= CAL_TARGET[p]);
    return { sets: sets.length, complete, count, target: CAL_TARGET, ok };
  }
  // celý výpočet z meraní {gx,gy,gz,mx,my,mz}; vypnuté merania (off) sa vynechajú
  function calibrate(readings, nonLinear) {
    const rs = readings.filter(r => r && !r.off);
    const sets = calSets(rs), order = calOrder(sets, rs.length);
    const res = calOptimize(order.map(i => V3(rs[i].gx / CAL.FV, rs[i].gy / CAL.FV, rs[i].gz / CAL.FV)),
      order.map(i => V3(rs[i].mx / CAL.FV, rs[i].my / CAL.FV, rs[i].mz / CAL.FV)), nonLinear);
    const dirs = rs.map(r => { const [g, m] = calApply(res, r); return calDirection(g, m); });
    const errs = new Array(rs.length).fill(null);
    for (const set of sets) {
      if (set.length < 2) continue;
      const av = vNorm(set.reduce((a, i) => vAdd(a, calVec(dirs[i])), v0()));
      for (const i of set) errs[i] = calAngle(calVec(dirs[i]), av);
    }
    const grouped = sets.filter(s => s.length >= 4).length >= 4;
    return Object.assign(res, { coeff: calCoeff(res), n: rs.length, sets, grouped, dirs, errs, maxErr: Math.max(0, ...errs.filter(e => e != null)), coverage: calCoverage(rs), readings: rs });
  }
  // dekódovanie kalibračného paketu DistoX (typ 2 = akcelerometer G, typ 3 = magnetometer M)
  function decodeCalPacket(p) {
    const s16 = k => { const v = p[k] | (p[k + 1] << 8); return v >= 32768 ? v - 65536 : v; };
    const t = p[0] & 0x3f;
    if (t !== 2 && t !== 3) return null;
    return { kind: t === 2 ? 'G' : 'M', x: s16(1), y: s16(3), z: s16(5), idx: p[7] };
  }
  // príkazy pamäte DistoX: čítanie 4 bajtov 0x38 + adresa, zápis 0x39 + adresa + 4 bajty; odpoveď 0x38 + adresa + 4 bajty
  const memReadCmd = addr => Uint8Array.of(0x38, addr & 0xff, (addr >> 8) & 0xff);
  const memWriteCmd = (addr, d) => Uint8Array.of(0x39, addr & 0xff, (addr >> 8) & 0xff, d[0], d[1], d[2], d[3]);
  const memReply = p => (p[0] & 0x3f) === 0x38 ? { addr: p[1] | (p[2] << 8), data: Uint8Array.from(p.slice(3, 7)) } : null;
  // DistoX2 (X310): firmvér na 0xE000 = [hlavné, vedľajšie]; nelineárnu kalibráciu vie od 2.3
  const fwNonLinear = fw => !!fw && (fw[0] > 2 || (fw[0] === 2 && fw[1] >= 3));

  // Simulované kalibračné merania: smer lasera a natočenie → senzory v súradniciach prístroja,
  // potom spätne cez „skutočnú“ chybu prístroja (truth) na surové hodnoty, ako ich posiela DistoX.
  function calSensor(a, i, roll, dip) {
    const A = a * D2R, I = i * D2R, R = roll * D2R, D = dip * D2R;
    const L = V3(Math.cos(I) * Math.cos(A), Math.cos(I) * Math.sin(A), -Math.sin(I)); // laser v súradniciach S, V, dole
    const Yh = V3(-Math.sin(A), Math.cos(A), 0), Z0 = vCross(L, Yh);
    const Y = vAdd(vMul(Yh, Math.cos(R)), vMul(Z0, Math.sin(R))), Z = vSub(vMul(Z0, Math.cos(R)), vMul(Yh, Math.sin(R)));
    const down = V3(0, 0, 1), mag = V3(Math.cos(D), 0, Math.sin(D));
    return { g: V3(vDot(down, L), vDot(down, Y), vDot(down, Z)), m: V3(vDot(mag, L), vDot(mag, Y), vDot(mag, Z)) };
  }
  function calRaw(truth, g, m) {
    const gr = mVec(mInv(truth.aG), vSub(g, truth.bG)), mr = mVec(mInv(truth.aM), vSub(m, truth.bM));
    const r = v => Math.round(v * CAL.FV);
    return { gx: r(gr.x), gy: r(gr.y), gz: r(gr.z), mx: r(mr.x), my: r(mr.y), mz: r(mr.z) };
  }
  // 56 meraní podľa návodu DistoX: 4 presné vodorovné smery, hore, dole a 8 rohov kocky, každý 4× pri inom natočení
  function calPlan(rnd) {
    rnd = rnd || Math.random;
    const dirs = [[10, 2], [100, -3], [190, 1], [280, 4], [0, 88], [0, -88]];
    for (let k = 0; k < 8; k++) dirs.push([45 + 90 * (k % 4) + 7, k < 4 ? 36 : -34]);
    const out = [];
    dirs.forEach(([a, i], k) => {
      for (let r = 0; r < 4; r++) {
        const j = k < 4 ? 0 : 2.5; // presné smery bez rozptylu, ostatné len približne
        out.push({ a: norm360(a + (rnd() - 0.5) * 2 * j), i: Math.max(-89.5, Math.min(89.5, i + (rnd() - 0.5) * 2 * j)), roll: r * 90 + (rnd() - 0.5) * 20 });
      }
    });
    return out;
  }
  function calTruth(rnd) {
    rnd = rnd || Math.random;
    const e = s => (rnd() - 0.5) * 2 * s;
    const A = k => M3(V3(k * (1 + e(0.04)), e(0.03), e(0.03)), V3(e(0.03), k * (1 + e(0.04)), e(0.03)), V3(e(0.03), e(0.03), k * (1 + e(0.04))));
    const aG = A(1.85); aG.y.z = aG.z.y; // ako v algoritme: aG(y,z) symetrické
    return { aG, bG: V3(e(0.03), e(0.03), e(0.03)), aM: A(1.6), bM: V3(e(0.08), e(0.08), e(0.08)) };
  }

  // ============================== Simulátor ==============================
  // Vytvára realistické merania: na každej stanici niekoľko zámerov a potom 3 takmer zhodné merania ťahu.
  class Simulator {
    constructor(seed) { this.seed = seed || 12345; this.queue = []; this.az = 40; this.step = 0; }
    rnd() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }
    plan() {
      const r = () => this.rnd();
      const ns = 3 + Math.floor(r() * 3);
      for (let k = 0; k < ns; k++) this.queue.push({ d: 0.4 + r() * 3, a: norm360(this.az + 90 * (k % 2 ? 1 : -1) + (r() - 0.5) * 60), i: (r() - 0.5) * 60 });
      if (r() < 0.6) this.queue.push({ d: 0.3 + r() * 2, a: r() * 360, i: 70 + r() * 18 });
      this.az = norm360(this.az + (r() - 0.5) * 70);
      const leg = { d: 2 + r() * 6, a: this.az, i: (r() - 0.5) * 40 };
      for (let k = 0; k < 3; k++) this.queue.push({ d: leg.d + (r() - 0.5) * 0.02, a: norm360(leg.a + (r() - 0.5) * 0.6), i: leg.i + (r() - 0.5) * 0.6 });
    }
    next() { if (!this.queue.length) this.plan(); const m = this.queue.shift(); return { d: +m.d.toFixed(3), a: +m.a.toFixed(2), i: +m.i.toFixed(2) }; }
    // kalibrácia: prístroj so skrytou chybou senzorov, 56 meraní podľa návodu, šum ~0,03°
    calInit() {
      const r = () => this.rnd();
      this.truth = calTruth(r); this.cplan = calPlan(r); this.ci = 0;
      const rough = { aG: mMul(this.truth.aG, 0.97), bG: v0(), aM: mMul(this.truth.aM, 1.03), bM: v0(), nl: v0(), nonLinear: false };
      this.mem = new Map(); const c = calCoeff(rough);
      for (let k = 0; k < CAL.N_COEFF; k += 4) this.mem.set(CAL.ADDR + k, c.slice(k, k + 4));
      this.mem.set(0xe000, Uint8Array.of(2, 5, 0, 0));
    }
    calReading() {
      if (!this.truth) this.calInit();
      const r = () => this.rnd(), p = this.cplan[this.ci++ % this.cplan.length];
      const n = () => (r() - 0.5) * 0.001;
      const s = calSensor(p.a, p.i, p.roll, 64);
      return calRaw(this.truth, V3(s.g.x + n(), s.g.y + n(), s.g.z + n()), V3(s.m.x + n(), s.m.y + n(), s.m.z + n()));
    }
    memRead(addr) { if (!this.mem) this.calInit(); return this.mem.get(addr) || Uint8Array.of(0, 0, 0, 0); }
    memWrite(addr, d) { if (!this.mem) this.calInit(); this.mem.set(addr, Uint8Array.from(d)); return Uint8Array.from(d); }
  }

  return {
    D2R, COLORS, UUID, DISTOX_CMD, SAP6_CMD, BRIC_CMD, XVI_K,
    norm360, uid, isoDate, parseDate, fmt, fixStart, WEBTOPO_REF, linkRef, resolveRef, surveyLinks, connectSurveys, uniqueNames, linkedTherion, linkedBundle, fmtAz, hex,
    distoxAck, decodeDistoX, DistoXStream, distoxBleFrame, decodeDistoXBle, XBLE, xbleReadCmd, xbleWriteCmd, xbleReply, decodeCavway, decodeSap6, decodeBricPrimary, decodeBricMeta, decodeBricErr,
    newSurvey, normalizeSurvey, stationNames, suggestNext, setCurrent, angleBetween, shotsClose, averageShots,
    addMeasurement, detectLeg, deleteShot, reverseShot, toggleExt, setLegExt, splitLeg, makeLeg, renameStation, stats, incoming, setExtend, legSign, screenExt, setScreenExt, autoExt,
    ensureScraps, shotScrap, strokeScrap, scrapStations, addScrap, stationScrap, activateFor, scrapNames, shotsSpread, checkMerge, mergeMeasurements, mergeShots,
    compute, projXY, makeStroke, strokeAbs, LIVE_KEY, toLive, liveBundle, relief, geoidHeight, gpsSeaLevel, gpsFix, gpsToFix, altRefOf, fmtLatLon,
    toTherion, toPocketTopo, toXVI, xviParts, toTh2, toMain, toThconfig, therionBundle, safeName, fromPocketTopo, fromJSON, unzip, tdSqlRow, parseTdr, tdrStrokes, fromTopoDroid, makeNote, noteStation, photoFiles, PHOTO_EXT, AUDIO_EXT, makeSection, sectionGuide, passageDir, nameSection, sectionName, crc32, zip, Simulator,
    CAL, calOptimize, calCoeff, calFromCoeff, calApply, calDirection, calRawDir, calSets, calOrder, calCoverage, calPointing, calibrate,
    decodeCalPacket, memReadCmd, memWriteCmd, memReply, fwNonLinear, calSensor, calRaw, calPlan, calTruth
  };
});

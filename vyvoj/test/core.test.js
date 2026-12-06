// Testy jadra WebTopo: node test/core.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const WT = require('../src/core.js');

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const asyncTests = [], okA = (name, fn) => asyncTests.push([name, fn]);
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, (msg || '') + ` ${a} != ${b} (±${tol})`);
const u8 = arr => Uint8Array.from(arr.map(x => x & 0xff));

ok('DistoX paket: vodorovný zámer (test SexyTopo)', () => {
  const m = WT.decodeDistoX(u8([1, -31, 7, -94, 50, 58, 3, -5]));
  assert.strictEqual(m.type, 'shot');
  near(m.d, 2.017, 0.0005); near(m.a, 71.2, 0.05); near(m.i, 4.5, 0.05);
});
ok('DistoX paket: strmý zámer nadol (test SexyTopo)', () => {
  const m = WT.decodeDistoX(u8([1, 84, 3, 113, -87, -83, -54, -13]));
  near(m.d, 0.852, 0.0005); near(m.a, 238.3, 0.05); near(m.i, -75.0, 0.05);
});
ok('DistoX paket: 17. bit dĺžky (> 65.535 m)', () => {
  const raw = 70123; // mm
  const p = u8([0x41, raw & 0xff, (raw >> 8) & 0xff, 0, 0, 0, 0, 0]);
  near(WT.decodeDistoX(p).d, 70.123, 1e-9);
});
ok('ACK = 0x55 so sekvenčným bitom', () => {
  assert.strictEqual(WT.distoxAck(0x01), 0x55);
  assert.strictEqual(WT.distoxAck(0x81), 0xd5);
});
ok('Prúd: delenie na pakety, opakovanie, resynchronizácia', () => {
  const st = new WT.DistoXStream();
  const a = [1, -31, 7, -94, 50, 58, 3, -5], b = [0x81, 84, 3, 113, -87, -83, -54, -13];
  let r = st.push(u8([0x00, 0x3f].concat(a.slice(0, 5)))); // smetie na začiatku + polovica paketu
  assert.strictEqual(r.length, 0);
  r = st.push(u8(a.slice(5).concat(a, b)));
  assert.strictEqual(r.length, 3);
  assert.strictEqual(r[0].dup, false); assert.strictEqual(r[1].dup, true); assert.strictEqual(r[2].dup, false);
  assert.strictEqual(r[2].ack, 0xd5);
});
ok('DistoX BLE: rámec zápisu a notifikácia', () => {
  const f = WT.distoxBleFrame([0x55]);
  assert.deepStrictEqual(Array.from(f), [0x64, 0x61, 0x74, 0x61, 0x3a, 1, 0x55, 0x0d, 0x0a]);
  const v = u8([1, 1, -31, 7, -94, 50, 58, 3, -5, 4, 0, 0, 0, 0, 0, 0, 0]);
  const m = WT.decodeDistoXBle(v);
  assert.strictEqual(m.kind, 'shot'); near(m.msg.d, 2.017, 0.0005); assert.strictEqual(m.ack, 0x55);
});
ok('SAP6: float32 little-endian a ACK', () => {
  const buf = new ArrayBuffer(17), dv = new DataView(buf);
  dv.setUint8(0, 1); dv.setFloat32(1, 123.5, true); dv.setFloat32(5, -12.25, true); dv.setFloat32(9, 0, true); dv.setFloat32(13, 4.567, true);
  const m = WT.decodeSap6(new Uint8Array(buf));
  near(m.a, 123.5, 1e-4); near(m.i, -12.25, 1e-4); near(m.d, 4.567, 1e-4); assert.strictEqual(m.ack, 0x56);
});
ok('BRIC: primárna charakteristika', () => {
  const buf = new ArrayBuffer(20), dv = new DataView(buf);
  dv.setUint16(0, 2026, true); dv.setUint8(2, 11); dv.setUint8(3, 25);
  dv.setFloat32(8, 3.21, true); dv.setFloat32(12, 359.9, true); dv.setFloat32(16, 45, true);
  const m = WT.decodeBricPrimary(new Uint8Array(buf));
  near(m.d, 3.21, 1e-5); near(m.a, 359.9, 1e-4); near(m.i, 45, 1e-5);
});
ok('BRIC: metadáta a chyby ako v TopoDroide', () => {
  const mb = new Uint8Array(20); new DataView(mb.buffer).setUint32(0, 1234, true); mb[18] = 1;
  const m = WT.decodeBricMeta(mb); assert.strictEqual(m.idx, 1234); assert.strictEqual(m.scan, true);
  const e0 = WT.decodeBricErr(new Uint8Array(20)); assert.strictEqual(e0.text, '');
  const eb = new Uint8Array(20); eb[0] = 6; eb[9] = 15;
  assert.strictEqual(WT.decodeBricErr(eb).text, 'nesúlad magnetometrov, rozdiel azimutu snímačov');
});

ok('Ťah z 3 zhodných meraní + číslovanie staníc', () => {
  const s = WT.newSurvey('t');
  WT.addMeasurement(s, { d: 1.2, a: 90, i: 0 });
  WT.addMeasurement(s, { d: 0.8, a: 270, i: 5 });
  let r = WT.addMeasurement(s, { d: 5.00, a: 10.0, i: -3.0 });
  assert.strictEqual(r.kind, 'splay');
  WT.addMeasurement(s, { d: 5.02, a: 10.5, i: -3.3 });
  r = WT.addMeasurement(s, { d: 4.99, a: 9.6, i: -2.8 });
  assert.strictEqual(r.kind, 'leg');
  assert.strictEqual(r.shot.from, '1'); assert.strictEqual(r.shot.to, '2');
  near(r.shot.d, 5.003, 0.001); near(r.shot.a, 10.03, 0.05);
  assert.strictEqual(s.cur, '2'); assert.strictEqual(s.next, '3');
  assert.strictEqual(s.shots.length, 3); // 2 zámery + ťah
  // 4. opakovanie sa pripojí k ťahu
  r = WT.addMeasurement(s, { d: 5.01, a: 10.2, i: -3.1 });
  assert.strictEqual(r.kind, 'legplus'); assert.strictEqual(r.shot.raw.length, 4);
  // nezhodné merania ťah nevytvoria
  WT.addMeasurement(s, { d: 3, a: 100, i: 0 }); WT.addMeasurement(s, { d: 3.2, a: 100, i: 0 });
  r = WT.addMeasurement(s, { d: 3, a: 100, i: 0 });
  assert.strictEqual(r.kind, 'splay');
});
ok('Ťah cez sever (359°/1°) a zvislý ťah', () => {
  const s = WT.newSurvey('t');
  WT.addMeasurement(s, { d: 3, a: 359.6, i: 0 }); WT.addMeasurement(s, { d: 3, a: 0.4, i: 0 });
  const r = WT.addMeasurement(s, { d: 3.01, a: 0.0, i: 0.2 });
  assert.strictEqual(r.kind, 'leg'); assert(r.shot.a < 0.5 || r.shot.a > 359.5);
  WT.addMeasurement(s, { d: 10, a: 10, i: -89.6 }); WT.addMeasurement(s, { d: 10.02, a: 200, i: -89.5 });
  const r2 = WT.addMeasurement(s, { d: 10.01, a: 120, i: -89.7 });
  assert.strictEqual(r2.kind, 'leg', 'zvislé merania s rôznym azimutom sú zhodné');
});
ok('Predvolene čísla 1, 2, 3…; odbočka pokračuje ďalším voľným číslom', () => {
  const s = WT.newSurvey('t');
  assert.strictEqual(s.cur, '1'); assert.strictEqual(s.next, '2');
  for (const leg of [[5, 10, 0], [4, 50, 0], [3, 90, 0]]) for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: leg[0], a: leg[1], i: leg[2] });
  assert.deepStrictEqual(s.shots.map(x => x.from + '>' + x.to), ['1>2', '2>3', '3>4']);
  WT.setCurrent(s, '2');
  assert.strictEqual(s.next, '5');
});
ok('Odbočka zo staršej stanice = nová séria; pokračovanie série', () => {
  const s = WT.newSurvey('t');
  WT.setCurrent(s, '1.0');
  for (const leg of [[5, 10, 0], [4, 50, 0], [3, 90, 0]]) for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: leg[0], a: leg[1], i: leg[2] });
  assert.strictEqual(s.cur, '1.3');
  WT.setCurrent(s, '1.1');
  assert.strictEqual(s.next, '2.1');
  assert.strictEqual(WT.suggestNext(s, '1.3'), '1.4');
  assert.strictEqual(WT.suggestNext(s, 'A09'), 'A10');
});
ok('Mazanie, otočenie, rozdelenie ťahu, premenovanie', () => {
  const s = WT.newSurvey('t');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5, a: 10, i: 0 });
  const leg = s.shots[0];
  WT.splitLeg(s, leg.id);
  assert.strictEqual(s.shots.length, 3); assert.strictEqual(s.cur, '1');
  WT.makeLeg(s, s.shots[2].id);
  assert.strictEqual(s.shots[2].to, '2'); assert.strictEqual(s.cur, '2');
  WT.reverseShot(s, s.shots[2].id);
  assert.strictEqual(s.shots[2].from, '2');
  WT.renameStation(s, '2', 'X1');
  assert.strictEqual(s.shots[2].from, 'X1'); assert.strictEqual(s.cur, 'X1');
  WT.deleteShot(s, s.shots[2].id);
  assert.strictEqual(s.cur, '1');
});

// ---------- porovnanie so vzorovým exportom PocketTopo z testov Therionu ----------
const demoDir = '/home/claude/ext/therion/samples/tests/pocket-topo';
const demoTxt = fs.readFileSync(path.join(demoDir, 'Demo.txt'), 'utf8');
const demo = WT.fromPocketTopo(demoTxt, 'Demo');

function ptStations(txt, section) {
  const L = txt.split(/\r?\n/); const i = L.indexOf(section); const out = {};
  let inSt = false;
  for (let k = i + 1; k < L.length; k++) {
    if (L[k] === 'STATIONS') { inSt = true; continue; }
    if (L[k] === 'SHOTS' || L[k] === 'PLAN' || L[k] === 'ELEVATION') break;
    if (inSt) { const f = L[k].split('\t'); out[f[2]] = [+f[0], +f[1]]; }
  }
  return out;
}
ok('Import PocketTopo .txt: počty ťahov, zámerov a náčrtov', () => {
  const st = WT.stats(demo);
  assert.strictEqual(st.legs, 10); assert.strictEqual(st.splays, 41);
  assert.strictEqual(demo.sketch.plan.length + demo.sketch.elev.length, 399);
  assert.strictEqual(demo.start, '503.0'); assert.strictEqual(demo.cur, '504.6');
});
ok('Geometria = PocketTopo (pôdorys aj rozvinutý rez staníc)', () => {
  const geo = WT.compute(demo);
  const plan = ptStations(demoTxt, 'PLAN'), elev = ptStations(demoTxt, 'ELEVATION');
  let maxP = 0, maxE = 0;
  for (const nme of Object.keys(plan)) {
    const P = geo.pos.get(nme);
    maxP = Math.max(maxP, Math.hypot(P.x - plan[nme][0], P.y - plan[nme][1]));
    maxE = Math.max(maxE, Math.hypot(P.ex - elev[nme][0], P.z - elev[nme][1]));
  }
  console.log('     max. odchýlka staníc: pôdorys ' + maxP.toFixed(3) + ' m, rez ' + maxE.toFixed(3) + ' m');
  assert(maxP < 0.05 && maxE < 0.05);
});
ok('Náčrt po importe sedí na pôvodných súradniciach', () => {
  const geo = WT.compute(demo);
  const L = demoTxt.split(/\r?\n/); const k = L.indexOf('POLYLINE BLUE');
  const a = WT.strokeAbs(demo.sketch.plan[0], geo, 'plan');
  near(a[0], +L[k + 1].split('\t')[0], 0.03); near(a[1], +L[k + 1].split('\t')[1], 0.03);
});
ok('Export .th = to isté ako demo.th z Therionu (rovnaké zámery, ťahy, extend)', () => {
  const th = WT.toTherion(demo);
  const mine = th.split('\n').map(x => x.trim()).filter(x => /^\S+ \S+ [-\d.]+ [-\d.]+ [-\d.]+/.test(x) && !/^(date|data|team|declination|fix)/.test(x))
    .map(x => { const f = x.split(/\s+/); return [f[0], f[1], (+f[2]).toFixed(2), (+f[3]).toFixed(2), (+f[4]).toFixed(3)].join(' '); });
  assert(th.includes('  data normal from to compass clino tape'));
  const ref = fs.readFileSync(path.join(demoDir, 'demo.th'), 'utf8').split('\n').map(x => x.trim())
    .filter(x => /^\d/.test(x)).map(x => { const f = x.split(/\s+/); return [f[0], f[1], (+f[2]).toFixed(2), (+f[3]).toFixed(2), (+f[4]).toFixed(3)].join(' '); });
  assert.deepStrictEqual(mine, ref.filter(x => !x.startsWith('503.0 600123')));
  const ext = th.split('\n').filter(x => /extend/.test(x)).map(x => x.trim());
  assert.deepStrictEqual(ext, ['extend left', 'extend right']);
  assert(/fix 503\.0 600123 200456 777\.77/.test(th));
});
ok('Export PocketTopo .txt → import → rovnaké dáta (round-trip)', () => {
  const txt = WT.toPocketTopo(demo);
  const again = WT.fromPocketTopo(txt, 'x');
  assert.strictEqual(again.shots.length, demo.shots.length);
  for (let k = 0; k < demo.shots.length; k++) {
    const a = demo.shots[k], b = again.shots[k];
    assert.strictEqual(a.from + a.to, b.from + b.to); near(a.d, b.d, 0.0005); near(a.a, b.a, 0.005); assert.strictEqual(a.ext, b.ext);
  }
  assert.strictEqual(again.sketch.plan.length, demo.sketch.plan.length);
});
ok('XVI pôdorys: stanice v mierke ako z xtherionu', () => {
  const xvi = WT.toXVI(demo, 'plan');
  const ref = fs.readFileSync(path.join(demoDir, 'Demo_p.xvi'), 'utf8');
  const grab = t => { const m = {}; const blk = t.split('set XVIstations {')[1].split('}\nset')[0]; for (const r of blk.matchAll(/\{([-\d.]+) ([-\d.]+) (\S+)\}/g)) m[r[3]] = [+r[1], +r[2]]; return m; };
  const a = grab(xvi), b = grab(ref);
  // vzor z xtherionu je v 39,37 jednotkách na meter, náš export v 78,74 (ako PocketTopo podklad v PreTherione)
  for (const k of Object.keys(b)) { near(a[k][0] / 2, b[k][0], 2.0, k); near(a[k][1] / 2, b[k][1], 2.0, k); }
  assert(/set XVIsketchlines \{\n  \{blue  /.test(xvi));
  assert(/set XVIgrid \{/.test(xvi));
});
ok('th2: mierka v hlavičke scrapu (10 m = 787,402 jednotky)', () => {
  const p = WT.toTh2(demo, 'plan', 'Demo_p.xvi', 'Demo_p'), e = WT.toTh2(demo, 'elev', 'Demo_e.xvi', 'Demo_e');
  assert(/scrap Demo_p -projection plan -scale \[0 0 787\.402 0 0 0 10 0 m\]/.test(p), p.split('\n')[5]);
  assert(/scrap Demo_e -projection extended -scale \[0 0 787\.402 0 0 0 10 0 m\]/.test(e));
  assert(/set XVIgrid \{[-\d.]+ [-\d.]+ 78\.7402 0\.0 0\.0 78\.7402 /.test(WT.toXVI(demo, 'plan')));
});
ok('Rozvinutie: ťah do bodu a všetko odtiaľ ďalej', () => {
  const s = WT.fromPocketTopo(demoTxt, 'D');
  const inc = WT.incoming(s, '504.2');
  assert.strictEqual(inc.from, '504.1'); assert.strictEqual(inc.leg.from + inc.leg.to, '504.1504.2');
  assert.strictEqual(WT.incoming(s, '503.0'), null);
  WT.setExtend(s, '504.2', -1, false);
  const ext = n => s.shots.find(x => x.to && x.from + '>' + x.to === n).ext;
  assert.strictEqual(ext('504.1>504.2'), -1); assert.strictEqual(ext('504.2>504.3'), 1);
  const n = WT.setExtend(s, '504.2', -1, true);
  assert.strictEqual(n, 5);  // 504.1>504.2 … 504.5>504.6
  for (const k of ['504.2>504.3', '504.3>504.4', '504.4>504.5', '504.5>504.6']) assert.strictEqual(ext(k), -1, k);
  assert.strictEqual(ext('504.0>504.1'), 1); assert.strictEqual(ext('503.0>503.1'), -1);
  assert.strictEqual(s.ext, -1, 'nové ťahy pokračujú vľavo');
  WT.setExtend(s, '503.0', 1, true);
  assert(s.shots.filter(x => x.to).every(x => x.ext === 1), 'z počiatku = celý prieskum');
});
ok('Rozvinutie podľa obrazovky aj pri spätnej zámere', () => {
  const s = WT.newSurvey('t');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5, a: 90, i: 0 });            // 1 → 2 (na východ)
  s.shots.push({ id: 'b', from: '3', to: '2', d: 4, a: 270, i: 0, ext: 1, t: Date.now(), c: '' }); // spätná zámera z 3 na 2
  let g = WT.compute(s);
  const L = s.shots.find(x => x.id === 'b');
  assert.strictEqual(WT.legSign(g, L), -1);
  WT.setScreenExt(s, 'b', 1);                       // na obrazovke 2 → 3 doprava
  g = WT.compute(s);
  assert.strictEqual(L.ext, -1, 'v Therione extend left pre riadok 3 2');
  assert(g.pos.get('3').ex > g.pos.get('2').ex, 'bod 3 je napravo od 2');
  assert.strictEqual(WT.screenExt(g, L), 1);
  WT.setExtend(s, '2', -1, true);                    // všetko od 2 doľava
  g = WT.compute(s);
  assert(g.pos.get('3').ex < g.pos.get('2').ex && g.pos.get('2').ex < g.pos.get('1').ex);
});
ok('Automatické rozvinutie podľa azimutu (±15° okolo S a J ponechá smer)', () => {
  assert.strictEqual(WT.autoExt(90, -1, 'azimuth'), 1); assert.strictEqual(WT.autoExt(250, 1, 'azimuth'), -1);
  assert.strictEqual(WT.autoExt(5, -1, 'azimuth'), -1); assert.strictEqual(WT.autoExt(355, 1, 'azimuth'), 1);
  assert.strictEqual(WT.autoExt(185, -1, 'azimuth'), -1); assert.strictEqual(WT.autoExt(250, 1, 'prev'), 1);
  const s = WT.newSurvey('t');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5, a: 250, i: 0 }, { autoExt: 'azimuth' });
  assert.strictEqual(s.shots[0].ext, -1); assert.strictEqual(s.ext, -1);
});
ok('Scrapy: nový pod aktívnym, nové merania v ňom, export s break', () => {
  const s = WT.newSurvey('S');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5, a: 90, i: 0 });
  const sc = WT.addScrap(s, 'plan', '2', 'below');
  assert.deepStrictEqual(s.scraps.plan.map(x => x.id), ['p1', 'p2']); assert.strictEqual(s.act.plan, 'p2');
  const up = WT.addScrap(s, 'plan', '2', 'above');
  assert.deepStrictEqual(s.scraps.plan.map(x => x.id), ['p1', 'p3', 'p2']);
  s.act.plan = 'p2';
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 4, a: 0, i: 0 });
  const leg = s.shots[s.shots.length - 1];
  assert.strictEqual(leg.sp, 'p2'); assert.strictEqual(leg.se, 'e1');
  assert.deepStrictEqual([...WT.scrapStations(s, 'plan', 'p2')].sort(), ['2', '3']);
  assert.deepStrictEqual([...WT.scrapStations(s, 'plan', 'p1')].sort(), ['1', '2']);
  const th2 = WT.toTh2(s, 'plan', 'S_p.xvi', 'S_p');
  assert.deepStrictEqual(th2.match(/^scrap \S+/gm), ['scrap S_p1', 'scrap S_p3', 'scrap S_p2']);
  const main = WT.toMain(s, 'S');
  assert(/map S_mp -projection plan\n    S_p1\n    break\n    S_p3\n    break\n    S_p2\n  endmap/.test(main), main);
  assert(/map S_me -projection extended\n    S_e\n  endmap/.test(main));
  // pokračovanie z bodu iného scrapu ho aktivuje
  assert.strictEqual(WT.activateFor(s, '1', ['plan']), true); assert.strictEqual(s.act.plan, 'p1');
  assert.strictEqual(WT.activateFor(s, '2', ['plan']), false, 'zdieľaný bod nemení aktívny scrap');
});
ok('Podklad po scrapoch: jeden .th2, v ňom .xvi pre každý scrap na správnom mieste', () => {
  const s = WT.newSurvey('S');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5, a: 90, i: 0 });
  s.sketch.plan.push(WT.makeStroke([0, 1, 4, 1], 'black', WT.compute(s), 'plan', 0, 'p1'));
  WT.addScrap(s, 'plan', '2', 'below');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 4, a: 0, i: 0 });
  s.sketch.plan.push(WT.makeStroke([5, 1, 5, 3], 'blue', WT.compute(s), 'plan', 0, 'p2'));
  const files = WT.therionBundle(s).map(f => f.name);
  assert.deepStrictEqual(files.filter(n => /\.(xvi|th2)$/.test(n)), ['S_p1.xvi', 'S_p2.xvi', 'S_p.th2', 'S_e.xvi', 'S_e.th2']);
  const th2 = WT.toTh2(s, 'plan', 'S_p');
  const ins = [...th2.matchAll(/xth_me_image_insert \{([-\d.]+) 1 1\.0\} \{([-\d.]+) (\S+)\} (\S+) /g)].map(m => ({ x: m[1], y: m[2], root: m[3], file: m[4] }));
  assert.deepStrictEqual(ins.map(x => x.file), ['S_p1.xvi', 'S_p2.xvi']);
  for (const x of ins) assert(th2.includes('  point ' + x.x + ' ' + x.y + ' station -name ' + x.root), 'koreň ' + x.root + ' sedí na bode stanice');
  const stOf = xvi => [...xvi.split('set XVIshots')[0].matchAll(/\{[-\d.]+ [-\d.]+ (\S+)\}/g)].map(m => m[1]).sort();
  const x1 = WT.toXVI(s, 'plan', 'p1'), x2 = WT.toXVI(s, 'plan', 'p2');
  assert.deepStrictEqual(stOf(x1), ['1', '2']); assert.deepStrictEqual(stOf(x2), ['2', '3']);
  assert(/\{black /.test(x1) && !/\{blue /.test(x1) && /\{blue /.test(x2) && !/\{black /.test(x2), 'čiary náčrtu po scrapoch');
  assert.strictEqual(WT.toXVI(s, 'plan', 'p2').split('set XVIshots {')[1].split('}\n')[0].trim().split('\n').length, 1, 'v scrape 2 je jeden ťah');
});
ok('Viac riadkov → ťah, kontrola rozdielov a chyby', () => {
  const s = WT.newSurvey('t');
  WT.addMeasurement(s, { d: 3.00, a: 100, i: 1 }); WT.addMeasurement(s, { d: 3.02, a: 100.5, i: 1.2 }); WT.addMeasurement(s, { d: 1, a: 10, i: 0 });
  const ids = [s.shots[0].id, s.shots[1].id];
  const { meas } = WT.checkMerge(s, ids);
  const sp = WT.shotsSpread(meas);
  near(sp.dd, 0.02, 1e-9); assert(sp.da < 1);
  const leg = WT.mergeShots(s, ids, { autoExt: 'azimuth' });
  assert.strictEqual(leg.from + '>' + leg.to, '1>2'); near(leg.d, 3.01, 1e-9); assert.strictEqual(leg.raw.length, 2);
  assert.strictEqual(s.shots.length, 2); assert.strictEqual(s.shots[0], leg); assert.strictEqual(s.cur, '2');
  assert.throws(() => WT.checkMerge(s, [s.shots[0].id]), /aspoň 2/);
  WT.addMeasurement(s, { d: 2, a: 50, i: 0 });          // zámer z 2
  assert.throws(() => WT.checkMerge(s, [s.shots[0].id, s.shots[2].id]), /rovnaké Od/);
});
ok('ZIP balík sa dá rozbaliť', () => {
  const files = WT.therionBundle(demo);
  const z = WT.zip(files.map(f => ({ name: f.name, text: f.text })));
  fs.writeFileSync('/tmp/webtopo_test.zip', Buffer.from(z));
  const out = require('child_process').execSync('python3 -c "import zipfile;z=zipfile.ZipFile(\'/tmp/webtopo_test.zip\');print(z.testzip());print(len(z.namelist()))"').toString().trim().split('\n');
  assert.strictEqual(out[0], 'None'); assert.strictEqual(+out[1], files.length);
});
ok('Simulátor produkuje ťahy', () => {
  const sim = new WT.Simulator(7), s = WT.newSurvey('sim');
  for (let k = 0; k < 60; k++) WT.addMeasurement(s, sim.next());
  assert(WT.stats(s).legs >= 5, 'aspoň 5 ťahov');
});
ok('Živý prieskum pre Loch: od počiatočnej stanice, magnetické azimuty, deklinácia zvlášť', () => {
  const s = WT.newSurvey('Živý');
  WT.addMeasurement(s, { d: 2, a: 270, i: 5 });
  for (const m of [{ d: 100, a: 0, i: 0 }, { d: 100, a: 0, i: 0 }, { d: 100, a: 0, i: 0 }, { d: 50, a: 90, i: 30 }, { d: 50, a: 90, i: 30 }, { d: 50, a: 90, i: 30 }]) WT.addMeasurement(s, m);
  s.shots.push({ id: 'x', from: 'A', to: 'B', d: 5, a: 0, i: 0, ext: 1 });  // nespojená časť sa neposiela
  let L = WT.toLive(s);
  assert.strictEqual(L.decl, null, 'nezadaná deklinácia');
  s.decl = 6; s.attach = '25@hlavna';
  L = WT.toLive(s);
  assert.deepStrictEqual([L.app, L.v, L.decl, L.start, L.attach, L.cur], ['WebTopo', 1, 6, '1', '25@hlavna', '3']);
  assert.deepStrictEqual(L.stations, [['1', 0, 0, 0], ['2', 0, 100, 0], ['3', 43.301, 100, 25]], 'bez deklinácie, od stanice 1');
  assert.deepStrictEqual(L.legs, [[0, 1], [1, 2]]);
  assert.deepStrictEqual(L.splays, [[0, -1.992, 0, 0.174]]);
  assert.strictEqual(WT.LIVE_KEY, 'webtopo.live');
  assert.deepStrictEqual(WT.liveBundle([L], s.id), { app: 'WebTopo', v: 2, current: s.id, surveys: [L] });
});

ok('Denivelácia a GPS počiatočnej stanice', () => {
  const s = WT.newSurvey();
  assert.strictEqual(s.name, 'Meranie');
  for (const m of [{ d: 10, a: 0, i: 30 }, { d: 10, a: 0, i: 30 }, { d: 10, a: 0, i: 30 }, { d: 8, a: 90, i: -60 }, { d: 8, a: 90, i: -60 }, { d: 8, a: 90, i: -60 }]) WT.addMeasurement(s, m);
  const r = WT.relief(s);
  near(r.up, 5, 1e-9); near(r.down, 5 - 8 * Math.sin(60 * Math.PI / 180), 1e-9); near(r.range, r.up - r.down, 1e-12);
  near(WT.geoidHeight(49.08, 19.6), 42.77, 0.01);                       // ako loch.js (EGM96)
  const pos = { coords: { latitude: 49.08, longitude: 19.6, altitude: 780, accuracy: 4, altitudeAccuracy: 6 }, timestamp: 1764520000000 };
  const ga = WT.gpsFix(pos, 'Mozilla/5.0 (Linux; Android 14) Chrome/131', '1'), gi = WT.gpsFix(pos, 'Mozilla/5.0 (iPhone) Safari', '1');
  assert.deepStrictEqual([ga.altRef, gi.altRef, ga.acc, ga.st], ['ellipsoid', 'msl', 4, '1']);
  near(WT.gpsSeaLevel(ga), 780 - WT.geoidHeight(49.08, 19.6), 1e-9);     // Android: nad elipsoidom
  assert.strictEqual(WT.gpsSeaLevel(gi), 780);                            // Safari: nad morom
  assert.strictEqual(WT.gpsSeaLevel(Object.assign({}, ga, { alt: null })), null);
  s.gps = ga;
  const L = WT.toLive(s);
  assert.deepStrictEqual(Object.keys(L.gps), ['lat', 'lon', 'h', 'acc', 'st', 't']);
  near(L.gps.h, 737.23, 0.01);
  s.gps = Object.assign({}, ga, { st: 'X' });
  assert.strictEqual(WT.toLive(s).gps, null, 'GPS stanice, ktorá v meraní nie je');
  s.gps = gi;
  const th = WT.toTherion(s);
  assert(th.includes('# GPS stanice 1 (telefón, WGS 84): 49.080000° s. š., 19.600000° v. d., 780.0 m n. m. (EGM96 ≈ Bpv), presnosť ±4 m'), th);
  assert(th.includes('#   cs long-lat') && th.includes('#   fix 1 19.6000000 49.0800000 780.0'));
  assert(!/^\s*fix /m.test(th) && !/^\s*cs /m.test(th), 'fix a cs len ako poznámka');
  // GPS zapísaná do fixu: platný fix v long-lat, bez zakomentovaného návrhu; PocketTopo ho nedostane (nepozná cs)
  s.fix = WT.gpsToFix(gi);
  assert.deepStrictEqual(s.fix, { st: '1', cs: 'long-lat', x: 19.6, y: 49.08, z: 780 });
  const th2 = WT.toTherion(s);
  assert(/\ncentreline\n  cs long-lat\n  fix 1 19.6 49.08 780\nendcentreline/.test(th2), th2);
  assert(!th2.includes('#   fix') && th2.includes('# GPS stanice 1'));
  assert(!/^FIX/m.test(WT.toPocketTopo(s)));
  s.fix = { st: '1', cs: 'EPSG:5514', x: -401234.5, y: -1201234.5, z: 780 };
  assert(/  cs EPSG:5514\n  fix 1 -401234.5 -1201234.5 780/.test(WT.toTherion(s)) && /^FIX\r?\n1\t-401234\.500/m.test(WT.toPocketTopo(s)));
  s.fix = { st: '1', x: 1, y: 2, z: null };
  assert(!/^\s*fix /m.test(WT.toTherion(s)), 'neúplný fix sa nevypíše');
});

// paket Cavway X1 podľa CavwayData (TopoDroid): dĺžka v mm (3 bajty), uhly v 1/65536 kruhu
function cavwayPacket(d, a, i, roll, time, flags) {
  const v = new Array(64).fill(0), mm = Math.round(d * 1000), u = x => Math.round((((x % 360) + 360) % 360) * 65536 / 360) & 0xffff;
  const s = x => (Math.round(x * 65536 / 360) + 65536) & 0xffff;
  v[0] = 1; v[1] = flags == null ? 0xff : flags; v[2] = (mm >> 16) & 0xff; v[3] = mm & 0xff; v[4] = (mm >> 8) & 0xff;
  [[5, u(a)], [7, s(i)], [9, u(roll)]].forEach(([k, x]) => { v[k] = x & 0xff; v[k + 1] = x >> 8; });
  [17, 18, 19, 20].forEach((k, j) => { v[k] = (time >>> (8 * j)) & 0xff; });
  v[45] = 0xff;
  return v;
}
ok('Cavway X1: 64-bajtový paket, potvrdenie, sken a chyba', () => {
  const r = WT.decodeCavway(cavwayPacket(123.456, 123.45, -12.5, 270, 1764528000, 0xfe));
  assert.strictEqual(r.kind, 'shot');
  near(r.d, 123.456, 1e-9); near(r.a, 123.45, 0.006); near(r.i, -12.5, 0.006); near(r.roll, 270, 0.006);
  assert.strictEqual(r.t, 1764528000);
  assert.strictEqual(r.ack, 0xff);
  assert.strictEqual(r.scan, 0); assert.strictEqual(r.error, false);
  assert.strictEqual(WT.decodeCavway(cavwayPacket(1, 0, 0, 0, 0, 0x1e)).scan, 3, 'začiatok skenu');
  assert.strictEqual(WT.decodeCavway(cavwayPacket(1, 0, 0, 0, 0, 0x3e)).scan, 2, 'pokračovanie skenu');
  const e = cavwayPacket(1, 0, 0, 0, 0); e[45] = 0x7f;
  assert.strictEqual(WT.decodeCavway(e).error, true);
  const c = cavwayPacket(1, 0, 0, 0, 0); c[0] = 2;
  assert.strictEqual(WT.decodeCavway(c).kind, 'calib');
  assert.strictEqual(WT.decodeCavway(cavwayPacket(1, 0, 0, 0, 0).slice(0, 17)), null, 'iná dĺžka');
  const rep = cavwayPacket(1, 0, 0, 0, 0); rep[0] = 0x3d;
  assert.strictEqual(WT.decodeCavway(rep), null, 'odpoveď pamäte nie je zámer');
  near(WT.decodeCavway(cavwayPacket(0.5, 359.99, 89.9, 0, 0)).i, 89.9, 0.006);
});

ok('sken profilu: zámery sa nespájajú do ťahu', () => {
  const s = WT.newSurvey('T');
  for (let k = 0; k < 3; k++) assert.strictEqual(WT.addMeasurement(s, { d: 2, a: 10, i: 0, scan: true }).kind, 'splay');
  assert.ok(s.shots.every(x => x.scan && !x.to));
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5, a: 90, i: 0 });
  assert.strictEqual(s.shots.filter(x => x.to).length, 1);
});

ok('dátum z textu (Vlastnosti merania)', () => {
  assert.deepStrictEqual(['2026-12-01', '2026.12.1', '2026/1/31', '1. 12. 2026', '01.12.2026', ' 29.2.2028 '].map(WT.parseDate),
    ['2026-12-01', '2026-12-01', '2026-01-31', '2026-12-01', '2026-12-01', '2028-02-29']);
  assert.deepStrictEqual(['', '2026-13-01', '31.11.2026', '29.2.2026', '12/01/2026', 'zajtra'].map(WT.parseDate), [null, null, null, null, null, null]);
});

ok('bod napojenia: meranie začaté inou stanicou ako 1 (pd22) – 3D, Loch, kresba na mieste', () => {
  const s = WT.newSurvey('T');
  WT.setCurrent(s, 'pd22');
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 5.118, a: 67.8, i: -18.9 });
  for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d: 3, a: 120, i: 0 });
  s.sketch.plan.push({ id: 'x', col: 'black', anc: '1', o: [0, 0], pts: [1, 2, 3, 4] });
  s.gps = { lat: 49, lon: 19.6, h: 800, acc: 5, st: '1', t: 0 };
  s.start = '1';   // napr. Od prvého riadku prepísané v tabuľke – bod napojenia ostal 1
  const g0 = WT.compute(s);
  assert.strictEqual(new Set([...g0.pos.values()].map(p => p.comp)).size, 2, 'predtým: 1 osamote');
  const before = WT.strokeAbs(s.sketch.plan[0], g0, 'plan');
  assert.strictEqual(WT.fixStart(s), true);
  assert.strictEqual(s.start, 'pd22'); assert.strictEqual(s.gps.st, 'pd22');
  const g = WT.compute(s);
  assert.strictEqual(g.pos.has('1'), false); assert.strictEqual(new Set([...g.pos.values()].map(p => p.comp)).size, 1);
  assert.strictEqual(s.sketch.plan[0].anc, 'pd22'); assert.deepStrictEqual(WT.strokeAbs(s.sketch.plan[0], g, 'plan'), before);
  assert.strictEqual(WT.toLive(s).stations.length, 3);
  assert.strictEqual(WT.fixStart(s), false, 'platný bod napojenia sa nemení');
  // ktorákoľvek stanica: Loch a 3D počítajú od nej
  s.start = 'pd23'; const L = WT.toLive(s);
  assert.deepStrictEqual(L.stations.find(x => x[0] === 'pd23').slice(1), [0, 0, 0]);
  assert.strictEqual(WT.fixStart(s), false);
  // premenovanie presunie aj GPS
  WT.renameStation(s, 'pd22', 'P22'); assert.strictEqual(s.gps.st, 'P22');
  // normalizeSurvey (načítanie zálohy) to opraví tiež
  const raw = JSON.parse(JSON.stringify(s)); raw.start = '1';
  assert.strictEqual(WT.normalizeSurvey(raw).start, raw.shots[0].from);
});

// ---------------- spojenia meraní ----------------
function linkedFixture() {
  const leg = (s, d, a, i) => { for (let k = 0; k < 3; k++) WT.addMeasurement(s, { d, a, i }); };
  const A = WT.newSurvey('Hlavná chodba'); leg(A, 10, 0, 0); leg(A, 10, 90, 0); leg(A, 10, 180, -10);
  const B = WT.newSurvey('Bočná vetva'); B.attach = WT.linkRef(A.id, '3'); leg(B, 8, 270, 5); leg(B, 6.5, 225, 0);
  B.links = [{ st: '3', ref: WT.linkRef(A.id, '1') }];
  const D = WT.newSurvey('Komín'); D.attach = '2@bocna VETVA'; leg(D, 5, 0, 60);
  return { A, B, D };
}
ok('spojenia: odkaz na stanicu iného merania (id aj starý zápis menom)', () => {
  const { A, B, D } = linkedFixture(), all = [A, B, D];
  assert.deepStrictEqual(WT.resolveRef(B.attach, all, B.id), { s: A, st: '3' });
  assert.deepStrictEqual(WT.resolveRef('2@BOČNÁ   vetva', all, D.id), { s: B, st: '2' }, 'bez diakritiky a veľkosti písmen');
  assert.deepStrictEqual(WT.resolveRef(WT.linkRef(B.id, '2'), all, B.id), { gone: true }, 'samo na seba nie');
  assert.deepStrictEqual(WT.resolveRef(WT.linkRef('zmazane', '2'), all, B.id), { gone: true });
  assert.strictEqual(WT.resolveRef('25@hlavna', all, B.id), null, 'bod modelu v Lochu');
  assert.strictEqual(WT.resolveRef('25', all, B.id), null);
  const B2 = WT.newSurvey('Bočná vetva');
  assert.strictEqual(WT.resolveRef('2@Bočná vetva', [A, B, B2, D], D.id), null, 'dve merania s rovnakým názvom');
  assert.strictEqual(WT.normalizeSurvey({ name: 'x', shots: [] }).links.length, 0);
  const r = JSON.parse(JSON.stringify(B)); WT.renameStation(r, '3', '3a');
  assert.deepStrictEqual(r.links, [{ st: '3a', ref: WT.linkRef(A.id, '1') }]);
});
ok('spojenia: posun meraní a uzáver slučky (ako Therion: 6.0 m, X −2.6 Y 5.4 Z 0.7)', () => {
  const { A, B, D } = linkedFixture();
  const cn = WT.connectSurveys([A, B, D], B.id, s => WT.compute(s));
  assert.deepStrictEqual(cn.members.map(m => m.s.name), ['Bočná vetva', 'Hlavná chodba', 'Komín']);
  const off = id => cn.members.find(m => m.s.id === id).off;
  near(off(A.id)[0], -10, 1e-9); near(off(A.id)[1], -10, 1e-9); near(off(A.id)[2], 0, 1e-9);
  near(off(D.id)[0], -8 * Math.cos(5 * Math.PI / 180), 1e-9); near(off(D.id)[2], 8 * Math.sin(5 * Math.PI / 180), 1e-9);
  assert.strictEqual(cn.links.length, 3);
  assert.strictEqual(cn.closures.length, 1);
  const c = cn.closures[0], dxyz = [0, 1, 2].map(k => Math.abs(c.B[k] - c.A[k]));
  near(c.len, 6.022, 0.001); near(dxyz[0], 2.566, 0.001); near(dxyz[1], 5.404, 0.001); near(dxyz[2], 0.697, 0.001);
  assert.deepStrictEqual(cn.problems, []);
  // z pohľadu hlavného merania: rovnaká zostava, posun opačne
  const cA = WT.connectSurveys([A, B, D], A.id, s => WT.compute(s));
  assert.strictEqual(cA.members.length, 3); near(cA.members.find(m => m.s.id === B.id).off[0], 10, 1e-9);
  // chýbajúca stanica a zmazané meranie
  const E = WT.newSurvey('E'); E.attach = WT.linkRef(A.id, '99'); const F = WT.newSurvey('F'); F.attach = WT.linkRef('nie', '1');
  const cE = WT.connectSurveys([A, E], E.id, s => WT.compute(s));
  assert.deepStrictEqual(cE.problems, ['Stanica 99 nie je v meraní Hlavná chodba']); assert.strictEqual(cE.members.length, 1);
  assert.strictEqual(WT.connectSurveys([A, F], F.id, s => WT.compute(s)).problems.length, 1);
});
ok('spojenia: Therion – jeden .th aj balík s equate', () => {
  const { A, B, D } = linkedFixture(), B2 = WT.newSurvey('Hlavná chodba');
  const cn = WT.connectSurveys([A, B, D], B.id, s => WT.compute(s));
  const t = WT.linkedTherion(cn);
  assert.strictEqual(t.name, 'Bocna_vetva_spojene');
  assert(t.text.startsWith('encoding  utf-8\n') && t.text.split('encoding').length === 2);
  assert(/\n  survey Bocna_vetva -title "Bočná vetva"\n    # Bočná vetva/.test(t.text));
  assert(t.text.includes('\n  centreline\n    equate 1@Bocna_vetva 3@Hlavna_chodba\n    equate 1@Komin 2@Bocna_vetva\n    equate 3@Bocna_vetva 1@Hlavna_chodba\n  endcentreline\nendsurvey\n'), t.text.slice(-300));
  const b = WT.linkedBundle(cn), names = b.files.map(f => f.name);
  assert(names.includes('Hlavna_chodba/Hlavna_chodba_hlavny.th') && names.includes('Bocna_vetva_spojene.thconfig') && names.includes('Bocna_vetva_spojene_hlavny.th'));
  const main = b.files.find(f => f.name === 'Bocna_vetva_spojene_hlavny.th').text;
  assert(main.includes('  input Komin/Komin_hlavny.th') && main.includes('    Hlavna_chodba_mp@Hlavna_chodba') && main.includes('equate 3@Bocna_vetva 1@Hlavna_chodba'));
  assert.deepStrictEqual(WT.uniqueNames([A, B2, B]), ['Hlavna_chodba', 'Hlavna_chodba_2', 'Bocna_vetva']);
});

// ---------------- kalibrácia DistoX ----------------
// Surové kalibračné dáta z testov SexyTopo (CalibrationCalculatorTest.java). Referenčné výsledky dal
// pôvodný Java kód SexyTopo (CalibAlgorithm.java, preklad Heebovho C# z PocketTopo) na týchto dátach;
// delta zodpovedá hodnotám z PocketTopo uvedeným v teste SexyTopo (0,603272 / 0,5775869 / 0,6157666 / 0,6132727).
const calData = f => fs.readFileSync(__dirname + '/fixtures/' + f, 'utf8').trim().split('\n')
  .map(l => { const v = l.split(',').map(Number); return { gx: v[0], gy: v[1], gz: v[2], mx: v[3], my: v[4], mz: v[5] }; });
const s16 = (b, k) => ((b[k] | (b[k + 1] << 8)) << 16) >> 16, s8 = x => x >= 128 ? x - 256 : x;
ok('Kalibrácia: rovnaký výsledok ako pôvodný kód (SexyTopo/PocketTopo)', () => {
  for (const ex of ['ex1', 'ex2']) {
    const rs = calData('cal_sexytopo_' + ex + '.csv'), ref = JSON.parse(fs.readFileSync(__dirname + '/fixtures/cal_sexytopo_' + ex + '.ref.json', 'utf8'));
    assert.strictEqual(rs.length, 56);
    for (const nl of [false, true]) {
      const r = WT.calibrate(rs, nl), R = ref[nl ? 'nonlinear' : 'linear'];
      near(r.delta, R.delta, 1e-4);
      if (!nl) assert.strictEqual(r.it, R.it, 'počet iterácií');
      for (let k = 0; k < 48; k += 2) assert(Math.abs(s16(r.coeff, k) - s16(R.coeff, k)) <= (nl ? 1 : 0), ex + ' koeficient ' + k);
      for (let k = 48; k < 52; k++) assert(Math.abs(s8(r.coeff[k]) - s8(R.coeff[k])) <= (nl ? 1 : 0), ex + ' nelineárny ' + k);
      assert.strictEqual(r.coeff[51], 0xff);
      if (!nl) assert.deepStrictEqual([r.coeff[48], r.coeff[49], r.coeff[50]], [0xff, 0xff, 0xff]);
      assert.strictEqual(r.sets.length, 14); assert(r.sets.every(x => x.length === 4)); assert(r.grouped && r.coverage.ok);
      if (ex === 'ex1') assert(r.errs.every(e => e < 1.5), 'chyby meraní < 1,5° (ako test SexyTopo)');
    }
  }
  console.log('     delta ex1 ' + WT.calibrate(calData('cal_sexytopo_ex1.csv'), false).delta.toFixed(6) + ' / ' + WT.calibrate(calData('cal_sexytopo_ex1.csv'), true).delta.toFixed(6));
});
ok('Kalibrácia: poradie skupín a meranie navyše (ako testy SexyTopo)', () => {
  const rs = calData('cal_sexytopo_ex1.csv');
  const sw = rs.slice(0, 4).concat(rs.slice(8, 12), rs.slice(4, 8), rs.slice(12));
  near(WT.calibrate(sw, false).delta, WT.calibrate(rs, false).delta, 0.01);
  const ex = rs.slice(); ex.splice(6, 0, rs[6]);
  const sets = WT.calSets(ex);
  assert.strictEqual(sets.length, 14); assert.strictEqual(sets[1].length, 5);
  near(WT.calibrate(ex, false).delta, WT.calibrate(rs, false).delta, 0.1);
  const off = rs.map((r, k) => k === 30 ? Object.assign({}, r, { off: true }) : r);
  assert.strictEqual(WT.calibrate(off, false).n, 55, 'vypnuté meranie sa vynechá');
  assert.throws(() => WT.calibrate(rs.slice(0, 12), false), /aspoň 16/);
});
ok('Kalibrácia: simulovaný prístroj sa skalibruje na 0,2°', () => {
  for (const seed of [3, 11, 2024]) {
    const sim = new WT.Simulator(seed); sim.calInit();
    const rs = sim.cplan.map(() => sim.calReading());
    for (const nl of [false, true]) {
      const r = WT.calibrate(rs, nl), c = WT.calFromCoeff(r.coeff);
      assert(r.delta < 0.2, 'delta ' + r.delta);
      rs.forEach((x, k) => {
        const [g, m] = WT.calApply(c, x), d = WT.calDirection(g, m), p = sim.cplan[k];
        assert(Math.abs(d.i - p.i) < 0.2, 'sklon');
        if (Math.abs(p.i) < 80) assert(Math.abs(((d.a - p.a + 540) % 360) - 180) < 0.2, 'azimut');
      });
    }
  }
});
ok('Kalibrácia: koeficienty ↔ bajty, pakety a príkazy pamäte', () => {
  const r = WT.calibrate(calData('cal_sexytopo_ex2.csv'), true), c = WT.calFromCoeff(r.coeff);
  assert(c.nonLinear);
  near(c.aG.y.y, r.aG.y.y, 1 / 16384); near(c.bM.z, r.bM.z, 1 / 24000); near(c.nl.x, r.nl.x, 1 / 2796);
  assert.deepStrictEqual(Array.from(WT.calCoeff(c)), Array.from(r.coeff), 'opakované zakódovanie dá tie isté bajty');
  assert(!WT.calFromCoeff(WT.calibrate(calData('cal_sexytopo_ex2.csv'), false).coeff).nonLinear);
  const g = WT.decodeCalPacket([0x82, 0x01, 0x31, 0xff, 0xff, 0x00, 0x80, 7]);
  assert.deepStrictEqual(g, { kind: 'G', x: 0x3101, y: -1, z: -32768, idx: 7 });
  assert.strictEqual(WT.decodeCalPacket([0x03, 0, 0, 0, 0, 0, 0, 0]).kind, 'M');
  assert.strictEqual(WT.decodeCalPacket([0x01, 0, 0, 0, 0, 0, 0, 0]), null);
  assert.deepStrictEqual(Array.from(WT.memReadCmd(0x8010)), [0x38, 0x10, 0x80]);
  assert.deepStrictEqual(Array.from(WT.memWriteCmd(0x8014, [1, 2, 3, 4])), [0x39, 0x14, 0x80, 1, 2, 3, 4]);
  assert.deepStrictEqual(WT.memReply([0x38, 0x14, 0x80, 1, 2, 3, 4, 0]), { addr: 0x8014, data: Uint8Array.of(1, 2, 3, 4) });
  assert(WT.fwNonLinear([2, 3]) && WT.fwNonLinear([2, 5]) && !WT.fwNonLinear([2, 2]) && !WT.fwNonLinear(null));
  const st = new WT.DistoXStream(), out = st.push([0x82, 1, 2, 3, 4, 5, 6, 0, 0x38, 0x10, 0x80, 9, 9, 9, 9, 0]);
  assert.deepStrictEqual(out.map(x => [x.msg.type, x.ack]), [['calib', 0xd5], ['reply', null]], 'kalibračný paket sa potvrdí, odpoveď pamäte nie');
});

ok('Kalibrácia cez DistoX BLE: notifikácia G+M, pamäť 0x3d / 0x3e', () => {
  const v = [0x02, 0x82, 0x01, 0x31, 0xff, 0xff, 0x00, 0x80, 7, 0x83, 0x10, 0x00, 0x20, 0x00, 0xf0, 0xff, 7];
  const r = WT.decodeDistoXBle(v);
  assert.strictEqual(r.kind, 'calib'); assert.strictEqual(r.ack, 0xd5, 'potvrdenie podľa prvého paketu');
  assert.deepStrictEqual(r.cal, { gx: 0x3101, gy: -1, gz: -32768, mx: 16, my: 32, mz: -16 });
  assert.strictEqual(WT.decodeDistoXBle([0x02, 0x83, 0, 0, 0, 0, 0, 0, 0, 0x82, 0, 0, 0, 0, 0, 0, 0]).cal, undefined, 'najprv G, potom M');
  assert.deepStrictEqual(Array.from(WT.xbleReadCmd(0x8010, 52)), [0x3d, 0x10, 0x80, 52]);
  assert.deepStrictEqual(Array.from(WT.xbleWriteCmd(0x8010, [1, 2, 3])), [0x3e, 0x10, 0x80, 3, 1, 2, 3]);
  assert.deepStrictEqual(WT.xbleReply([0x3d, 0x00, 0xe0, 4, 2, 6, 1, 0]), { cmd: 0x3d, addr: 0xe000, data: Uint8Array.of(2, 6, 1, 0) });
  assert.strictEqual(WT.xbleReply([0x02, 0, 0, 0]), null);
  assert.deepStrictEqual([WT.XBLE.STATUS, WT.XBLE.CALIB_BIT, WT.XBLE.FW], [0xc044, 0x20, 0xe000]);
});

ok('Poznámky a fotky: k bodu do .th, miesto v náčrte do .th2 (remark + photo), mená podľa najbližšieho bodu', () => {
  const s = WT.newSurvey('n'); s.start = '1';
  s.shots.push({ id: 'a', from: '1', to: '2', d: 10, a: 90, i: 0, ext: 1, t: 0, c: '' }, { id: 'b', from: '2', to: '3', d: 5, a: 0, i: 0, ext: 1, t: 0, c: '' });
  const g = WT.compute(s);
  const m1 = WT.makeNote([9, 1], 'plan', g); m1.text = 'sintre "B"\nprievan'; m1.photos = [{ id: 'f1', type: 'image/jpeg' }, { id: 'f2', type: 'image/png' }]; m1.t = 2;
  const m2 = WT.makeNote([1, 0.5], 'plan', g); m2.photos = [{ id: 'f3', type: 'image/jpeg' }]; m2.t = 3;
  s.notes.push(m1, m2, { id: 'n3', st: '2', text: 'pod balvanom', photos: [{ id: 'f4', type: 'image/jpeg' }], t: 1 }, { id: 'n4', st: '9', text: 'neexistuje', photos: [], t: 4 });
  assert.strictEqual(m1.anc, '2'); assert.deepStrictEqual(m1.pts, [-1, 1]);
  const f = WT.photoFiles(s);
  assert.deepStrictEqual([...f.entries()], [['f4', '_data/2_1.jpg'], ['f1', '_data/2_2.jpg'], ['f2', '_data/2_3.png'], ['f3', '_data/1_1.jpg']]);
  const th = WT.toTherion(s);
  assert(th.includes('  station 2 "pod balvanom"\n  # foto 2: _data/2_1.jpg\nendcentreline'), th);
  assert(!th.includes('neexistuje') && !th.includes('sintre'));
  const th2 = WT.toTh2(s, 'plan', 'n_p'), L = th2.split('\n');
  const r = L.find(x => x.includes(' remark ')), p1 = L.filter(x => x.includes(' photo '));
  assert(/ remark -align b -text "sintre ""B""<br>prievan"$/.test(r), r);
  assert.deepStrictEqual(p1.map(x => x.split(' photo ')[1]), ['-attr foto "_data/2_2.jpg"', '-attr foto "_data/2_3.png"', '-attr foto "_data/1_1.jpg"']);
  const xy = x => x.trim().split(/\s+/).slice(1, 3).map(Number), R = xy(r), P = p1.map(xy), K = 78.74;
  // dve fotky nad popisom (0,8 m vyššie, vedľa seba), fotka bez popisu priamo na mieste
  assert(Math.abs(P[0][1] - R[1] - 0.8 * K) < 0.02 && Math.abs(P[0][0] - R[0] + 0.4 * K) < 0.02 && Math.abs(P[1][0] - R[0] - 0.4 * K) < 0.02, [R, P]);
  const m2xy = WT.strokeAbs(m2, WT.compute(s), 'plan'), gg = th2.match(/station -name 1$/m);
  assert(gg && Math.abs(P[2][0] - +L.find(x => x.endsWith('station -name 1')).trim().split(/\s+/)[1] - 1 * K) < 0.02, P[2]);
  assert(!th2.includes('pod balvanom'), 'popis bodu len v .th');
  WT.renameStation(s, '2', '2a');
  assert.deepStrictEqual([m1.anc, s.notes[2].st], ['2a', '2a']);
  const back = WT.normalizeSurvey(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(back.notes.length, 4); assert.strictEqual(back.notes[0].photos.length, 2);
});
ok('Priečny rez: rozsah z čiar náčrtu, bod do 1 m, zámery ±1,5 m od roviny', () => {
  const s = WT.newSurvey('r'); s.start = '1';
  const L = (id, f, t, d, a, i) => ({ id, from: f, to: t, d, a, i, ext: 1, t: 0, c: '' });
  s.shots.push(L('a', '1', '2', 5, 90, 0), L('b', '2', '3', 5, 90, 0),
    L('s1', '2', '', 1, 0, 0), L('s2', '2', '', 2, 0, 90), L('s3', '2', '', 3, 90, 0), L('s4', '2', '', 1.5, 45, 0), L('s5', '2', '', 2, 80, 0));
  const g = WT.compute(s);
  s.sketch.plan.push(WT.makeStroke([-1, 1, 11, 1], 'black', g, 'plan'), WT.makeStroke([-1, -1.5, 11, -1.5], 'brown', g, 'plan'));
  s.sketch.elev.push(WT.makeStroke([-1, 2, 11, 2], 'black', g, 'elev'), WT.makeStroke([-1, -1, 11, -1], 'black', g, 'elev'));
  const near = (a, b) => a.length === b.length && a.every((p, k) => Math.abs(p[0] - b[k][0]) < 1e-3 && Math.abs(p[1] - b[k][1]) < 1e-3);
  // rez bodu 2 v pôdoryse: chodba na východ → vľavo sever 1 m, vpravo juh 1,5 m; zámery: sever, hore, 45° (do 1,5 m od roviny)
  let r = WT.sectionGuide(s, g, WT.makeSection(g, 'plan', { st: '2', at: [5, -6] }));
  assert.strictEqual(r.stn, '2'); assert(near(r.marks, [[-1, 0], [1.5, 0]]), JSON.stringify(r.marks));
  assert(near(r.splays.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), [[-1.061, 0], [-1, 0], [0, 2]]), JSON.stringify(r.splays));
  // rez cez mapu ďaleko od bodov: vonkajšie obrysy, stred medzi nimi, bez zámerov
  r = WT.sectionGuide(s, g, WT.makeSection(g, 'plan', { cut: [2, 3, 2, -3], at: [2, -6] }));
  assert.strictEqual(r.stn, null); assert(near(r.marks, [[-1.25, 0], [1.25, 0]]), JSON.stringify(r.marks)); assert.strictEqual(r.splays.length, 0);
  // rez cez mapu 0,5 m od bodu 2: aj bod a jeho zámery
  r = WT.sectionGuide(s, g, WT.makeSection(g, 'plan', { cut: [5.5, 3, 5.5, -3], at: [5, -6] }));
  assert.strictEqual(r.stn, '2'); assert(near(r.marks, [[-1, 0], [1.5, 0]])); assert.strictEqual(r.splays.length, 3);
  // rozvinutý rez: bod 2 → strop 2 m, dno 1 m; zámery vľavo/hore
  r = WT.sectionGuide(s, g, WT.makeSection(g, 'elev', { st: '2', at: [5, -5] }));
  assert(near(r.marks.slice().sort((a, b) => a[1] - b[1]), [[0, -1], [0, 2]]), JSON.stringify(r.marks));
  assert(r.splays.some(p => Math.abs(p[0] + 1) < 1e-3 && Math.abs(p[1]) < 1e-3) && r.splays.some(p => Math.abs(p[1] - 2) < 1e-3));
  // premenovanie a záloha
  const x = WT.makeSection(g, 'plan', { st: '2', at: [5, -6] }); s.sections.push(x);
  WT.renameStation(s, '2', '2b'); assert.strictEqual(x.st, '2b');
  assert.strictEqual(WT.normalizeSurvey(JSON.parse(JSON.stringify(s))).sections.length, 1);
});
ok('Priečne rezy v Therione: mená podľa bodu (a, b…), čiara a bod section v scrape, samostatný scrap -projection none', () => {
  const s = WT.newSurvey('r'); s.start = '1';
  const L = (id, f, t, d, a, i) => ({ id, from: f, to: t, d, a, i, ext: 1, t: 0, c: '' });
  s.shots.push(L('a', '1', '2', 5, 90, 0), L('b', '2', '3', 5, 90, 0));
  const g = WT.compute(s);
  s.sketch.plan.push(WT.makeStroke([-1, 1, 11, 1], 'black', g, 'plan'), WT.makeStroke([-1, -1.5, 11, -1.5], 'black', g, 'plan'));
  const x1 = WT.makeSection(g, 'plan', { cut: [2, 3, 2, -3], at: [2, -6] }, s); s.sections.push(x1);
  const x2 = WT.makeSection(g, 'plan', { st: '2', at: [6, -6] }, s); s.sections.push(x2);
  const x3 = WT.makeSection(g, 'plan', { cut: [5.4, 3, 5.4, -3], at: [9, -6] }, s); s.sections.push(x3);
  assert.deepStrictEqual(s.sections.map(WT.sectionName), ['1a', '2a', '2b']);
  assert.deepStrictEqual(WT.sectionGuide(s, g, x1).side, [-1, 0]);
  s.sketch.plan.push(WT.makeStroke([0.75, -6, 2, -5, 3.25, -6, 2, -7.5, 0.8, -6.05], 'black', g, 'plan'));
  const th2 = WT.toTh2(s, 'plan', 'r_p'), sc = th2.split(/\n(?=scrap )/).slice(1);
  assert.strictEqual(sc.length, 4, th2);
  assert.strictEqual((sc[0].match(/  line section\n/g) || []).length, 3);
  assert(/  line section\n    157\.48 393\.70\n    157\.48 -78\.74\n  endline/.test(sc[0]) || sc[0].includes(' section -scrap 1a'), sc[0]);
  assert(sc[0].includes(' section -scrap 1a') && sc[0].includes(' section -scrap 2a') && sc[0].includes(' section -scrap 2b'));
  assert(sc[1].startsWith('scrap 1a -projection none') && /line wall\n(    .+\n){5}  endline/.test(sc[1]), sc[1]);
  const pts = sc[1].split('\n').filter(l => /^    /.test(l)); assert.strictEqual(pts[0], pts[pts.length - 1], 'obrys uzavretý');
  assert(sc[2].startsWith('scrap 2a -projection none') && (sc[2].match(/presumed -outline none/g) || []).length === 2, sc[2]);
  WT.renameStation(s, '2', '20'); assert.deepStrictEqual(s.sections.map(WT.sectionName), ['1a', '20a', '20b']);
});
ok('Nahrávky: _data/<bod>_<poradie>.webm, v .th a .th2 ako komentár', () => {
  const s = WT.newSurvey('a'); s.start = '1';
  s.shots.push({ id: 'a', from: '1', to: '2', d: 10, a: 90, i: 0, ext: 1, t: 0, c: '' });
  const g = WT.compute(s), m = WT.makeNote([9, 1], 'plan', g); m.text = 'kvapká'; m.photos = [{ id: 'p', type: 'image/jpeg' }]; m.audio = [{ id: 'z', type: 'audio/webm;codecs=opus' }];
  s.notes.push(m, { id: 'n', st: '1', text: '', photos: [], audio: [{ id: 'z2', type: 'audio/mp4' }], t: 1 });
  assert.deepStrictEqual([...WT.photoFiles(s).entries()], [['z2', '_data/1_1.m4a'], ['p', '_data/2_1.jpg'], ['z', '_data/2_1.webm']]);
  assert(WT.toTherion(s).includes('  # zvuk 1: _data/1_1.m4a'));
  assert(WT.toTh2(s, 'plan', 'a_p').includes('  # zvuk: _data/2_1.webm'));
});
// ---- TopoDroid: archív zip (manifest, survey.sql, .tdr) ----
const zlib = require('zlib');
function tdrBytes(o) {   // zapisovač .tdr ako DrawingIO (DataOutputStream, verzia 604098)
  const b = []; const u8 = v => b.push(v & 0xff), i32 = v => { const x = Buffer.alloc(4); x.writeInt32BE(v); b.push(...x); },
    f32 = v => { const x = Buffer.alloc(4); x.writeFloatBE(v); b.push(...x); }, utf = s => { const x = Buffer.from(s, 'utf8'); b.push(x.length >> 8, x.length & 0xff, ...x); }, ch = c => u8(c.charCodeAt(0));
  ch('V'); i32(604098); ch('S'); utf(o.name); i32(o.type); utf('user,sand,'); utf('user,wall,'); utf('user,water,');
  ch('I'); f32(-500); f32(-500); f32(500); f32(500); i32(0); ch('N'); i32(0);
  for (const l of o.lines || []) {
    ch('L'); utf(l.th); utf(''); u8(l.closed ? 1 : 0); u8(0); i32(0); i32(-1); i32(1); i32(0); i32(0); utf('');
    i32(l.pts.length); for (const q of l.pts) { f32(q[0]); f32(q[1]); if (q[2]) { u8(1); for (const c of q[2]) f32(c); } else u8(0); }
  }
  for (const a of o.areas || []) {
    ch('A'); utf(a.th); utf(''); utf(''); i32(1); u8(1); f32(0); i32(1); i32(0); i32(0); utf('');
    i32(a.pts.length); for (const q of a.pts) { f32(q[0]); f32(q[1]); u8(0); }
  }
  for (const q of o.points || []) { ch('P'); f32(q[1]); f32(q[2]); utf(q[0]); utf(''); f32(0); i32(0); i32(1); i32(0); utf(''); utf(''); }
  ch('T'); f32(0); f32(0); f32(0); i32(0); i32(1); i32(0); utf('popis'); utf('');
  ch('F'); ch('D'); for (let k = 0; k < 5; k++) f32(0); utf(o.start || ''); utf(''); utf(''); utf('');
  for (const [nm, x, y] of o.stations || []) { ch('X'); f32(x); f32(y); utf(nm); i32(1); i32(0); i32(-1); }
  ch('E');
  return Uint8Array.from(b);
}
function javaZip(files) {   // ako java.util.zip: deflate, dátový deskriptor (veľkosti len v centrálnom adresári), UTF-8 názvy
  const parts = [], cen = []; let off = 0;
  for (const [name, data] of files) {
    const nm = Buffer.from(name, 'utf8'), comp = zlib.deflateRawSync(Buffer.from(data)), crc = WT.crc32(Uint8Array.from(data));
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x808, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(nm.length, 26);
    const dd = Buffer.alloc(16); dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc >>> 0, 4); dd.writeUInt32LE(comp.length, 8); dd.writeUInt32LE(data.length, 12);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x808, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc >>> 0, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, comp, dd); cen.push(ch, nm); off += 30 + nm.length + comp.length + 16;
  }
  const c = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, c, e]));
}
ok('TopoDroid: riadok survey.sql (úvodzovky ako ESC, chýbajúca čiarka)', () => {
  const r = WT.tdSqlRow('INSERT into surveys values( 7, "Jaskyňa \u001bA\u001b, časť", "2026.11.30", "", 4.1000, "", "1", 0, 0, 1, 1764000000 0 );');
  assert.strictEqual(r.table, 'surveys'); assert.deepStrictEqual(r.v, ['7', 'Jaskyňa "A", časť', '2026.11.30', '', '4.1000', '', '1', '0', '0', '1', '1764000000', '0']);
});
const tdSql = [
  'INSERT into surveys values( 1, "Testovacia", "2026.11.30", "Pavel Herich", 4.1000, "pozn", "1", 0, 0, 1, 1764000000 0 );',
  'INSERT into plots values( 1, 1, "1p", 1, 0, "1", "", 0.00, 0.00, 1.00, 0.00, 0.00, "", "", 0, 0, 0.50, 0.00, 0.00, 0.00 );',
  ...[ // id, od, do, d, az, sklon, extend, leg, status, komentár, čas
    [1, '1', '2', 10.0, 90, 0, 1, 0, 0, 'prvý', 1764500000], [2, '', '', 10.02, 90.4, 0.2, 1, 1, 0, '', 1764500010], [3, '', '', 9.98, 89.6, -0.2, 1, 1, 0, '', 1764500020],
    [4, '2', '', 2.5, 180, 10, 1, 0, 0, '', 1764500030], [5, '2', '', 3, 0, 0, 1, 0, 1, '', 1764500040], [6, '', '', 7, 45, 5, 1, 0, 0, '', 1764500050],
    [7, '', '2', 1.5, 270, 20, 1, 0, 0, '', 1764500060], [8, '2', '3', 5, 0, -30, -1, 0, 0, '', 1764500070], [9, '3', '', 1.2, 90, 0, 1, 6, 0, '', 1764500080],
    [10, '3', '2', 5, 180, 30, 1, 3, 0, '', 1764500090]
  ].map(v => 'INSERT into shots values( 1, ' + v[0] + ', "' + v[1] + '", "' + v[2] + '", ' + v[3].toFixed(3) + ', ' + v[4].toFixed(2) + ', ' + v[5].toFixed(2) + ', 0.00, 1.00, 1.00, 60.00, ' + v[6] + ', 0, ' + v[7] + ', ' + v[8] + ', "' + v[9] + '", 0, ' + v[10] + ', 0, 0.00, "AA:BB", 0, 0, 0, 0, 0, 0, 0, 0 );'),
  'INSERT into stations values( 1, 0, "2", "pod balvanom", 0, "", "", 0 );',
  'INSERT into fixeds values( 1, 1, "1", 19.6012345, 49.0812345, 780.00, 740.50, "", 0, 0, "", 0.0000000, 0.0000000, 0.0, 0, 0, 0.0000, 0.0, 0.0, 1.000000, 1.000000 );'
].join('\n') + '\n';
const enc = s => new TextEncoder().encode(s);
okA('TopoDroid: archív zip – zámery, ťahy z viacerých zámerov, náčrty ukotvené k staniciam', async () => {
  const Kx = 20;
  const plan = tdrBytes({ name: 'Testovacia-1p', type: 1, start: '1', stations: [['1', 100, 120], ['2', 300, 120], ['9', 0, 0]],
    lines: [{ th: 'wall', pts: [[320, 110], [340, 100, [325, 105, 335, 102]], [360, 100]] }, { th: 'user', closed: true, pts: [[90, 110], [110, 110], [110, 130]] }],
    areas: [{ th: 'water', pts: [[290, 110], [310, 110], [310, 130], [290, 130]] }], points: [['sand', 305, 125], ['label', 300, 100]] });
  const prof = tdrBytes({ name: 'Testovacia-1s', type: 2, start: '1', stations: [['1', 100, 120], ['2', 300, 120]], lines: [{ th: 'wall', pts: [[300, 100], [320, 100]] }] });
  const xs = tdrBytes({ name: 'Testovacia-xx0', type: 0, lines: [{ th: 'wall', pts: [[0, 0], [10, 10]] }] });
  const z = javaZip([['manifest', enc('6.3.63 603063\n60\nTestovacia\n2026.12.06\n')], ['survey.sql', enc(tdSql)], ['Testovacia-1p.tdr', plan], ['Testovacia-1s.tdr', prof], ['Testovacia-xx0.tdr', xs], ['Testovacia-1p.tdr.bck2', plan], ['Testovacia.txt', enc('3 na 2 o 40 cm nižšie\n')]]);
  const files = await WT.unzip(z);
  assert.deepStrictEqual([...files.keys()].slice(0, 3), ['manifest', 'survey.sql', 'Testovacia-1p.tdr']);
  const { s, cnt, sum } = await WT.fromTopoDroid(files);
  assert.strictEqual(s.name, 'Testovacia'); assert.strictEqual(s.date, '2026-11-30'); assert.strictEqual(s.team, 'Pavel Herich'); assert.strictEqual(s.decl, 4.1); assert.strictEqual(s.start, '1');
  const legs = s.shots.filter(x => x.to), spl = s.shots.filter(x => !x.to);
  assert.deepStrictEqual(legs.map(x => [x.from, x.to, x.ext]), [['1', '2', 1], ['2', '3', -1]]);
  assert.strictEqual(legs[0].raw.length, 3); near(legs[0].d, 10, 1e-9); near(legs[0].a, 90, 0.01); assert.strictEqual(legs[0].c, 'prvý'); assert.strictEqual(legs[0].t, 1764500000000);
  assert.deepStrictEqual(spl.map(x => [x.from, x.d, Math.round(x.a), x.i, !!x.scan]), [['2', 2.5, 180, 10, false], ['2', 1.5, 90, -20, false], ['3', 1.2, 90, 0, true]]);
  assert.deepStrictEqual(cnt, { deleted: 1, blank: 1, back: 1 });
  assert.strictEqual(s.comment, 'pozn\n3 na 2 o 40 cm nižšie\n2: pod balvanom');
  assert.deepStrictEqual(s.fix, { st: '1', cs: 'long-lat', x: 19.6012345, y: 49.0812345, z: 740.5 });
  assert.deepStrictEqual([sum.plan, sum.elev, sum.other, sum.lines, sum.areas, sum.points], [1, 1, 1, 3, 1, 1]);
  const g = WT.compute(s), abs = (st, p) => { const o = p === 'plan' ? [g.pos.get(st.anc).x, g.pos.get(st.anc).y] : [g.pos.get(st.anc).ex, g.pos.get(st.anc).z]; return st.pts.map((v, k) => v + o[k & 1]); };
  const wall = s.sketch.plan.find(x => x.col === 'black'), P2 = g.pos.get('2');
  assert.strictEqual(wall.anc, '2'); const w = abs(wall, 'plan');
  near(w[0], P2.x + 20 / Kx, 1e-6); near(w[1], P2.y + 10 / Kx, 1e-6); near(w[w.length - 2], P2.x + 60 / Kx, 1e-6); near(w[w.length - 1], P2.y + 20 / Kx, 1e-6);
  assert.strictEqual(w.length, 2 * (3 + 5), 'Bézierov úsek rozdelený na 6 častí');
  const user = s.sketch.plan.find(x => x.col === 'gray'); assert.strictEqual(user.anc, '1'); assert.strictEqual(user.pts.length, 8, 'uzavretá čiara sa vráti na začiatok');
  assert.strictEqual(s.sketch.plan.find(x => x.col === 'blue').pts.length, 10);
  const dot = s.sketch.plan.find(x => x.col === 'brown'); assert.strictEqual(dot.pts.length, 2);
  const pw = s.sketch.elev[0], e = abs(pw, 'elev'); assert.strictEqual(pw.anc, '2'); near(e[0], g.pos.get('2').ex, 1e-6); near(e[1], g.pos.get('2').z + 1, 1e-6);
});
okA('TopoDroid: nezadaná deklinácia (1080) = 0', async () => {
  const sql = tdSql.replace('4.1000', '1080.0000');
  const { s } = await WT.fromTopoDroid(await WT.unzip(javaZip([['manifest', enc('6.3.63 603063\n60\nTestovacia\n2026.12.06\n')], ['survey.sql', enc(sql)]])));
  assert.strictEqual(s.decl, 0);
});
okA('TopoDroid: samostatný .tdr do otvoreného merania; bez známych staníc nič', async () => {
  const s = WT.newSurvey('x'); s.start = '1';
  s.shots.push({ id: 'a', from: '1', to: '2', d: 10, a: 90, i: 0, ext: 1, t: 0, c: '' });
  const t = WT.parseTdr(tdrBytes({ name: 'x-1p', type: 1, start: '1', stations: [['2', 300, 120]], lines: [{ th: 'wall', pts: [[300, 120], [320, 120]] }] }));
  const r = WT.tdrStrokes(t, s, WT.compute(s));
  assert.deepStrictEqual([r.proj, r.lines, r.matched, r.strokes[0].anc], ['plan', 1, 1, '2']);
  const t2 = WT.parseTdr(tdrBytes({ name: 'x-1p', type: 1, start: '77', stations: [['77', 100, 120]], lines: [{ th: 'wall', pts: [[0, 0], [1, 1]] }] }));
  const s2 = WT.newSurvey('y'); s2.shots.push({ id: 'b', from: '5', to: '6', d: 1, a: 0, i: 0, ext: 1, t: 0, c: '' }); s2.start = '5';
  assert.strictEqual(WT.tdrStrokes(t2, s2, WT.compute(s2)).strokes.length, 1, 'bez spoločných staníc sa ukotví k začiatku merania');
  assert.throws(() => WT.parseTdr(new Uint8Array([1, 2, 3])), /náčrt TopoDroidu/);
});
(async () => { for (const [name, fn] of asyncTests) { await fn(); n++; console.log('ok  ' + name); } console.log('\n' + n + ' testov prešlo'); })()
  .catch(e => { console.error(e); process.exit(1); });

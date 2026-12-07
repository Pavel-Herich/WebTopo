# UI test WebTopo v Chrome (mobilný viewport) s falošným DistoX2 cez Web Serial a falošným BLE prístrojom.
# python3 test/ui_test.py <dist_dir> <out_dir>
import sys, os, re, json, time, threading, zipfile, io, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

DIST, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
DEMO = '/home/claude/ext/therion/samples/tests/pocket-topo/Demo.txt'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIST)
class Quiet(Handler.func):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=DIST))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{port}/index.html'

MOCK = r"""
(() => {
  // ---- falošný DistoX2 na Web Serial ----
  class FakePort {
    constructor() { this.acks = []; this.opens = 0; this.failNext = 0; this.mem = { 0xe000: [2, 4, 0, 0] }; for (let k = 0; k < 52; k += 4) this.mem[0x8010 + k] = [k, k + 1, k + 2, k + 3]; }
    // pamäť DistoX: 0x38 adresa → odpoveď 0x38 adresa + 4 bajty; 0x39 adresa + 4 bajty → zápis a rovnaká odpoveď
    cmd(a) {
      const ad = a[1] | (a[2] << 8);
      if (a[0] === 0x38 && a.length === 3) setTimeout(() => this.push([0x38, a[1], a[2]].concat(this.mem[ad] || [0, 0, 0, 0], [0])), 5);
      if (a[0] === 0x39 && a.length === 7) { this.mem[ad] = a.slice(3, 7); setTimeout(() => this.push([0x38, a[1], a[2]].concat(a.slice(3, 7), [0])), 5); }
    }
    getInfo() { return { bluetoothServiceClassId: '00001101-0000-1000-8000-00805f9b34fb' }; }
    async open() {
      if (this.failNext > 0) { this.failNext--; throw new DOMException('Device off', 'NetworkError'); }
      this.opens++; const self = this;
      this.readable = new ReadableStream({ start(c) { self.ctrl = c; } });
      this.writable = new WritableStream({ write(ch) { const a = Array.from(ch); self.acks.push(a); self.cmd(a); } });
    }
    async close() {}
    push(b) { this.ctrl.enqueue(new Uint8Array(b)); }
    drop() { this.ctrl.error(new Error('link lost')); }
  }
  window.__port = new FakePort();
  window.__req = 0;
  Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => { window.__req++; return window.__port; }, getPorts: async () => (window.__granted ? [window.__port] : []) } });

  // ---- falošné BLE zariadenie (DistoX BLE / SAP6) ----
  class Chr extends EventTarget {
    constructor(uuid, props) { super(); this.uuid = uuid; this.properties = props; this.writes = []; }
    async startNotifications() { return this; }
    async writeValueWithResponse(d) { const a = Array.from(new Uint8Array(d.buffer || d)); this.writes.push(a); if (this.onWrite) this.onWrite(a); }
    async writeValueWithoutResponse(d) { const a = Array.from(new Uint8Array(d.buffer || d)); this.writes.push(a); if (this.onWrite) this.onWrite(a); }
    notify(bytes) { const u = new Uint8Array(bytes); this.value = new DataView(u.buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); }
  }
  const mk = (svcs) => ({ connected: false, async connect() { this.connected = true; return { async getPrimaryService(u) { if (!svcs[u]) throw new DOMException('no', 'NotFoundError'); return { uuid: u, async getCharacteristic(c) { return svcs[u][c]; }, async getCharacteristics() { return Object.values(svcs[u]); } }; } }; }, disconnect() { this.connected = false; } });
  const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  window.__ble = {
    rx: new Chr('6e400002-b5a3-f393-e0a9-e50e24dcca9e', { write: true }),
    tx: new Chr('6e400003-b5a3-f393-e0a9-e50e24dcca9e', { notify: true })
  };
  // pamäť DistoX BLE podľa TopoDroidu: rámec "data:" dĺžka obsah CRLF; 0x3d čítanie, 0x3e zápis, odpoveď s adresou a dĺžkou
  window.__xmem = { 0xe000: 2, 0xe001: 6, 0xe002: 1, 0xe003: 0, 0xc044: 0, 0xc045: 0, 0xc046: 0, 0xc047: 0 };
  for (let k = 0; k < 52; k++) window.__xmem[0x8010 + k] = (100 + k) & 0xff;
  window.__ble.rx.onWrite = a => {
    if (String.fromCharCode(...a.slice(0, 5)) !== 'data:') return;
    const m = a.slice(6, 6 + a[5]), mem = window.__xmem, ad = m[1] | (m[2] << 8);
    if (m.length === 1 && m[0] === 0x31) mem[0xc044] |= 0x20;
    if (m.length === 1 && m[0] === 0x30) mem[0xc044] &= ~0x20;
    if (m[0] === 0x3d) { const d = []; for (let k = 0; k < m[3]; k++) d.push(mem[ad + k] || 0); setTimeout(() => window.__ble.tx.notify([0x3d, m[1], m[2], m[3]].concat(d)), 5); }
    if (m[0] === 0x3e) { for (let k = 0; k < m[3]; k++) mem[ad + k] = m[4 + k]; setTimeout(() => window.__ble.tx.notify([0x3e, m[1], m[2], m[3]].concat(m.slice(4, 4 + m[3]))), 5); }
  };
  window.__bleDev = Object.assign(new EventTarget(), { name: 'DistoXBLE-1234', id: 'ble-1' });
  // GPS: tri polohy po 150 ms, najpresnejšia je druhá
  window.__geoFixes = [[49.0812, 19.6012, 740, 25], [49.08123, 19.60123, 735.4, 6], [49.0813, 19.6011, 731, 9]];
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    watchPosition(ok) { let k = 0; const id = setInterval(() => { const f = window.__geoFixes[k++]; if (!f) return;
      ok({ coords: { latitude: f[0], longitude: f[1], altitude: f[2], accuracy: f[3], altitudeAccuracy: 10 }, timestamp: Date.now() }); }, 150); return id; },
    clearWatch(id) { clearInterval(id); }, getCurrentPosition() {} } });
  window.__bleDev.gatt = mk({ [NUS]: { '6e400002-b5a3-f393-e0a9-e50e24dcca9e': window.__ble.rx, '6e400003-b5a3-f393-e0a9-e50e24dcca9e': window.__ble.tx } });
  window.__breq = 0;
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => { window.__breq++; return window.__bleDev; }, getDevices: async () => [window.__bleDev] } });

  // kódovanie DistoX paketu (ako ho posiela prístroj)
  window.__pkt = (d, a, i, seq) => {
    const dm = Math.round(d * 1000), am = Math.round(((a % 360) + 360) % 360 * 32768 / 180) & 0xffff;
    let im = Math.round(i * 16384 / 90); if (im < 0) im += 65536;
    return [(seq ? 0x80 : 0) | (dm > 0xffff ? 0x40 : 0) | 0x01, dm & 0xff, (dm >> 8) & 0xff, am & 0xff, am >> 8, im & 0xff, im >> 8, 0];
  };
  window.__errors = [];
  window.addEventListener('error', e => window.__errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', e => window.__errors.push('rejection: ' + (e.reason && e.reason.message || e.reason)));
})();
"""

results = []
def check(name, cond, info=''):
    results.append((name, bool(cond), info))
    print(('ok  ' if cond else 'FAIL') + '  ' + name + ('  ' + str(info) if info else ''))

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    ctx = br.new_context(viewport={'width': 412, 'height': 860}, device_scale_factor=2.5, is_mobile=True, has_touch=True, locale='sk-SK', accept_downloads=True)
    ctx.grant_permissions(['microphone'], origin=URL.rsplit('/', 1)[0])
    ctx.add_init_script(MOCK)
    page = ctx.new_page()
    console = []
    page.on('console', lambda m: console.append(m.type + ': ' + m.text))
    page.on('pageerror', lambda e: console.append('pageerror: ' + str(e)))
    page.goto(URL)
    page.wait_for_function('window.WTapp && window.WTapp.survey')
    page.screenshot(path=f'{OUT}/01_prazdny.png')
    check('spúšťacia obrazovka: WebTopo a podtitul', page.locator('#splash').count() == 1 and page.inner_text('#splash .sp-t') == 'WebTopo' and page.inner_text('#splash .sp-s') == 'A simple cave surveying tool')
    page.screenshot(path=f'{OUT}/00_splash.png')
    page.wait_for_selector('#splash', state='detached', timeout=4000)
    check('spúšťacia obrazovka zmizne', page.locator('#splash').count() == 0)
    check('štart: prázdne meranie', page.locator('#empty').is_visible())

    # --- DistoX2 cez Web Serial ---
    page.click('#devPill')
    page.check('input[name=dt][value=distox2]')
    page.click('.sheet .btn.pri:has-text("Pripojiť")')
    page.wait_for_function("window.WTapp.dev && window.WTapp.dev.state === 'on'")
    check('prvé pripojenie: výber prístroja raz', page.evaluate('__req') == 1)
    page.evaluate('window.__granted = true')
    page.screenshot(path=f'{OUT}/02_pristroj.png')
    page.click('.sheet .x')
    check('DistoX2 pripojený (Web Serial)', page.locator('#devPill.on').count() == 1)

    shots = [(1.85, 300.0, 2.0), (0.92, 210.0, 8.0),            # zámery z 1.0
             (5.38, 263.2, -26.1), (5.39, 263.5, -26.0), (5.37, 263.0, -26.2),   # ťah 1.0 → 1.1
             (1.28, 32.8, -3.8), (2.58, 44.5, 66.4),            # zámery z 1.1
             (3.12, 67.4, -69.3), (3.13, 67.6, -69.5), (3.12, 67.2, -69.2),       # ťah 1.1 → 1.2
             (4.20, 323.5, -25.7), (4.21, 323.4, -25.6), (4.19, 323.7, -25.8)]    # ťah 1.2 → 1.3
    seq = 0
    for k, (d, a, i) in enumerate(shots):
        pk = page.evaluate(f'__pkt({d},{a},{i},{seq})')
        page.evaluate(f'__port.push({json.dumps(pk)})')
        if k == 3:  # stratené ACK → prístroj pošle ten istý paket ešte raz
            page.evaluate(f'__port.push({json.dumps(pk)})')
        seq ^= 1
        page.wait_for_timeout(60)
    page.wait_for_timeout(300)
    st = page.evaluate('(() => { const s = WTapp.survey; return { n: s.shots.length, legs: s.shots.filter(x => x.to).map(x => x.from + ">" + x.to), cur: s.cur, next: s.next, log: s.log.length }; })()')
    acks = page.evaluate('__port.acks')
    check('ťahy rozpoznané z 3 zhodných meraní', st['legs'] == ['1>2', '2>3', '3>4'], st['legs'])
    check('automatické rozvinutie: 263° ‹, 67° ›, 324° ‹', page.evaluate('WTapp.survey.shots.filter(x => x.to).map(x => x.ext)') == [-1, 1, -1])
    check('zámery ostali zámermi', st['n'] == 3 + 4, st['n'])
    check('opakovaný paket ignorovaný, všetko potvrdené', len(acks) == len(shots) + 1 and st['log'] == len(shots), (len(acks), st['log']))
    check('ACK so sekvenčným bitom', [a[0] for a in acks[:3]] == [0x55, 0xd5, 0x55], acks[:3])
    check('aktuálna stanica 4 → 5', st['cur'] == '4' and st['next'] == '5', st)
    page.screenshot(path=f'{OUT}/03_data.png')
    tb_ = {k: page.locator(k).bounding_box() for k in ('#svName', '#devPill')}
    check('hlavička: len názov a prístroj (späť a tam sú dole)', page.inner_text('#title').strip() == page.evaluate('WTapp.survey.name')
          and tb_['#svName']['x'] < tb_['#devPill']['x'] and page.locator('#btnUndoData').count() == 0 and page.locator('#stBar').count() == 0, tb_)
    hd = page.evaluate("[...document.querySelectorAll('#tblWrap thead th')].map(x => x.textContent.trim()).filter(x => x)")
    rw = page.evaluate("[...document.querySelector('#tbody tr.leg').querySelectorAll('td[data-f]')].map(x => x.dataset.f)")
    check('poradie stĺpcov: Od, Do, Azimut, Sklon, Dĺžka', hd == ['Od', 'Do', 'Azimut', 'Sklon', 'Dĺžka'] and rw == ['from', 'to', 'a', 'i', 'd', 'ext'], (hd, rw))
    vis = page.evaluate("[...document.querySelectorAll('#tools button')].filter(b => b.offsetParent).map(b => b.id)")
    tbD, tabsD = page.locator('#tools').bounding_box(), page.locator('#tabs').bounding_box()
    check('tabuľka: panel nad záložkami – + riadok, Meranie vľavo, späť a tam vpravo', vis == ['tAddRow', 'tSurvey', 'tDUndo', 'tDRedo']
          and abs(tbD['y'] + tbD['height'] - tabsD['y']) < 2 and page.locator('#tAddRow').bounding_box()['x'] < tbD['x'] + 12
          and page.locator('#tDRedo').bounding_box()['x'] + 38 > tbD['x'] + tbD['width'] - 12, (vis, tbD, tabsD))
    check('prázdny riadok na konci len po + riadok', not page.is_visible('#enD'))
    page.click('#tAddRow'); page.wait_for_timeout(100)
    check('+ riadok: riadok na konci, kurzor v Do', page.is_visible('#enD') and page.evaluate('document.activeElement.id') == 'enTo'
          and page.evaluate("[...document.querySelectorAll('tr.entry input')].map(x => x.id)") == ['enTo', 'enA', 'enI', 'enD'])
    # klávesnica (nižší displej pri písaní): rozloženie ostane na výšku, spodné panely prekryje
    page.set_viewport_size({'width': 412, 'height': 380}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    kb_ = page.evaluate("[document.body.classList.contains('kb'), document.body.classList.contains('land')]")
    check('klávesnica pri písaní: nie na šírku, panel a záložky skryté', kb_ == [True, False] and not page.is_visible('#tools') and not page.is_visible('#tabs'), kb_)
    ah_ = page.evaluate("[Math.round(document.querySelector('#app').getBoundingClientRect().height), Math.round(visualViewport.height)]")
    check('pri klávesnici sa appka zmestí do viditeľnej časti (aj keď klávesnica stránku len prekryje)', ah_[0] == ah_[1], ah_)
    # zatváranie klávesnice: pole už nemá kurzor, okno je na chvíľu nízke (širšie ako vyššie), telefón je stále na výšku
    page.evaluate('document.activeElement.blur()')
    cdp_ = ctx.new_cdp_session(page)
    cdp_.send('Emulation.setDeviceMetricsOverride', {'width': 412, 'height': 380, 'deviceScaleFactor': 2.5, 'mobile': True, 'screenWidth': 412, 'screenHeight': 860, 'screenOrientation': {'type': 'portraitPrimary', 'angle': 0}})
    page.evaluate('WTapp.orient()'); page.wait_for_timeout(100)
    ld_ = page.evaluate("[document.body.classList.contains('land'), innerWidth > innerHeight, screen.orientation.type]")
    check('zatváranie klávesnice: panely neodskočia nabok (telefón je na výšku)', ld_[0] is False and ld_[1] is True, ld_)
    cdp_.send('Emulation.clearDeviceMetricsOverride'); cdp_.detach()
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    check('po zatvorení klávesnice panel späť', page.is_visible('#tools') and page.is_visible('#tabs'))
    eb = page.locator('tr.entry td').nth(3).bounding_box(); lb = page.locator('#tbody tr').last.locator('td').nth(3).bounding_box()
    st_ = page.evaluate('''(() => { const i = getComputedStyle(document.querySelector('#enD')), b = getComputedStyle(document.querySelector('#enAdd'));
      return { ib: i.borderTopStyle, ibg: i.backgroundColor, bbg: b.backgroundColor }; })()''')
    check('posledný riadok ako prázdny riadok tabuľky (bez rámčekov, obyčajné +)', st_['ib'] == 'none' and st_['ibg'] == 'rgba(0, 0, 0, 0)' and st_['bbg'] == 'rgba(0, 0, 0, 0)' and abs(eb['height'] - lb['height']) < 3, (st_, eb['height'], lb['height']))
    page.click('#tblWrap thead'); page.wait_for_timeout(100)
    check('prázdny riadok po odchode zmizne', not page.is_visible('#enD'))
    page.click('#tSurvey'); page.wait_for_selector('#pName')
    check('Meranie otvorí Vlastnosti merania', page.is_visible('#pName')); page.click('.modal:last-child .sheet .x')

    # výpadok spojenia → automatické znovupripojenie
    page.evaluate('__port.failNext = 1; __port.drop()')
    page.wait_for_function("WTapp.dev.state === 'wait'", timeout=3000)
    check('výpadok: čaká na prístroj', True)
    page.wait_for_function("WTapp.dev.state === 'on'", timeout=15000)
    check('znovu pripojené po výpadku', page.evaluate('__port.opens') >= 2, page.evaluate('__port.opens'))
    check('po výpadku sa nepýta výber prístroja', page.evaluate('__req') == 1, page.evaluate('__req'))
    # appka na pozadí: žiadne pokusy o spojenie (každý môže v Androide vyvolať žiadosť o PIN), po návrate hneď
    page.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))")
    o0 = page.evaluate('__port.opens'); page.evaluate('__port.drop()')
    page.wait_for_function("WTapp.dev.state === 'wait'", timeout=3000); page.wait_for_timeout(5000)
    check('na pozadí sa k DistoX nepripája', page.evaluate('__port.opens') == o0 and page.evaluate('WTapp.dev.waitVis') is True, page.evaluate('__port.opens') - o0)
    page.evaluate("delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_function("WTapp.dev.state === 'on'", timeout=3000)
    check('po návrate do popredia sa hneď pripojí', page.evaluate('__port.opens') == o0 + 1, page.evaluate('__port.opens') - o0)
    for k in range(3):
        page.evaluate(f'__port.push({json.dumps(page.evaluate(f"__pkt(2.5, 120, 5, {k % 2})"))})')
        page.wait_for_timeout(60)
    page.wait_for_timeout(200)
    check('merania po znovupripojení dorazia', page.evaluate("WTapp.survey.shots.filter(x => x.to).length") == 4)

    # --- riadok tabuľky: zmena smeru v reze ---
    # klik na riadok len označí (bez menu)
    page.click('#tbody tr.leg >> nth=1 >> td[data-f=d]')
    check('klik na riadok označí bez menu', page.locator('.modal').count() == 0 and page.locator('#tbody tr.sel').count() == 1)
    page.click('#tbody tr.leg >> nth=1 >> td.mn')
    page.wait_for_selector('.modal.compact')
    hdr = page.inner_text('.modal.compact .sh-h .ttl')
    sub = lambda k: page.inner_text('.modal.compact button[data-a=' + k + '] small')
    check('šípka otvorí menu ťahu, vybraný bod Od', 'Ťah 2 → 3' in hdr and page.locator('.modal.compact .mgrid').count() == 4 and 'on' in page.get_attribute('.modal.compact button[data-a=pF]', 'class')
          and sub('cont') == 'z 2' and sub('ren') == '2', (hdr.replace('\n', ' | '), sub('cont')))
    page.screenshot(path=f'{OUT}/03b_menu_riadku.png')
    page.click('.modal.compact button[data-a=pT]')
    check('menu ťahu: prepnutie na Do', sub('cont') == 'z 3' and sub('ren') == '3' and 'on' in page.get_attribute('.modal.compact button[data-a=pT]', 'class') and 'on' not in page.get_attribute('.modal.compact button[data-a=pF]', 'class'))
    page.click('.modal.compact button[data-a=pF]')
    page.click('.modal.compact button[data-a=l1]')
    ext = page.evaluate("WTapp.survey.shots.filter(x => x.to)[1].ext")
    check('zmena extend cez menu riadku', ext == -1, ext)
    check('kliknutý riadok ostane zvýraznený', page.locator('#tbody tr.sel').count() == 1 and page.locator('#tbody tr.leg >> nth=1').get_attribute('class').find('sel') >= 0)
    cur_b = page.evaluate('WTapp.survey.cur')
    page.click('#tbody tr.leg >> nth=1 >> td.mn'); page.wait_for_selector('.modal.compact'); page.click('.modal.compact button[data-a=cont]')
    check('Pokračovať z menu riadku = bod Od', page.evaluate('WTapp.survey.cur') == '2', page.evaluate('WTapp.survey.cur'))
    page.click('#tbody tr.leg >> nth=1 >> td.mn'); page.wait_for_selector('.modal.compact'); page.click('.modal.compact button[data-a=pT]'); page.click('.modal.compact button[data-a=cont]')
    check('Pokračovať po prepnutí na Do', page.evaluate('WTapp.survey.cur') == '3')
    legs_ = page.evaluate('WTapp.survey.shots.filter(x => x.to).map(x => [x.from, x.to])')
    k_ = next(k for k, L in enumerate(legs_) if cur_b in L)
    page.click(f'#tbody tr.leg >> nth={k_} >> td.mn'); page.wait_for_selector('.modal.compact')
    page.click('.modal.compact button[data-a=' + ('pF' if legs_[k_][0] == cur_b else 'pT') + ']'); page.click('.modal.compact button[data-a=cont]')
    check('späť na pôvodnú stanicu', page.evaluate('WTapp.survey.cur') == cur_b)

    # --- náčrt: pôdorys ---
    page.click('#tabs [data-v=vPlan]')
    page.wait_for_timeout(300)
    box = page.locator('#cvPlan').bounding_box()
    cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    check('náčrt: predvolene posun', page.locator('#tools [data-tool=pan].on').count() == 1)
    check('náčrt: bez hornej lišty', not page.locator('#top').is_visible())
    check('náčrt: tlačidlá 3D v paneli nie sú', not page.locator('#t3Top').is_visible() and page.locator('#tPen').is_visible())
    s0 = page.evaluate('WTapp.planView().v.s')
    page.click('#tZin'); s1 = page.evaluate('WTapp.planView().v.s')
    page.click('#tZout'); page.click('#tZout'); s2 = page.evaluate('WTapp.planView().v.s')
    check('poradie: + pred −', 'tZin,tZout' in page.evaluate("[...document.querySelectorAll('#tools .tb')].map(b => b.id).join(',')"))
    check('ikony + a − menia priblíženie', abs(s1 / s0 - 1.5) < 1e-6 and abs(s2 / s0 - 1 / 1.5) < 1e-6, (s0, s1, s2))
    lw_ = page.evaluate("(() => { const v = WTapp.planView(), k = Math.max(0.6, Math.min(2.5, v.v.s / 40)); v.drawStroke([0, 0, 1, 1], 'black', 2); const r = [v.ctx.lineWidth, 2 * k]; v.requestRender(); return r; })()")
    check('čiary v kreslení o 25 % tenšie', abs(lw_[0] - 0.75 * lw_[1]) < 1e-6, lw_)
    lwz_ = page.evaluate('''(() => { const v = WTapp.planView(), s0 = v.v.s, r = [];
      for (const s of [5, 24, 40, 100, 400, 800]) { v.v.s = s; v.drawStroke([0, 0, 1, 1], 'black', 2); r.push(+v.ctx.lineWidth.toFixed(3)); }
      v.v.s = s0; v.requestRender(); return r; })()''')
    check('hrúbka čiary: pod 24 px/m rovnaká, potom rastie až po najväčšie priblíženie', lwz_ == [0.9, 0.9, 1.5, 3.75, 15.0, 30.0], lwz_)
    page.click('#tPen'); page.click('#tPen'); page.screenshot(path=f'{OUT}/04a_paleta.png'); page.click('#palette [data-col=black]')
    page.mouse.move(cx - 80, cy - 60); page.mouse.down()
    for k in range(20): page.mouse.move(cx - 80 + k * 8, cy - 60 + (k % 5) * 4)
    page.mouse.up()
    page.click('#tPen'); page.click('#palette [data-col=blue]')
    page.mouse.move(cx - 60, cy + 40); page.mouse.down()
    for k in range(15): page.mouse.move(cx - 60 + k * 9, cy + 40 - k * 2)
    page.mouse.up()
    page.wait_for_timeout(200)
    n_plan = page.evaluate('WTapp.survey.sketch.plan.length')
    check('kreslenie v pôdoryse', n_plan == 2, n_plan)
    page.screenshot(path=f'{OUT}/04_podorys.png')
    sk = page.locator('#vPlan .skh').bounding_box(); cvb = page.locator('#cvPlan').bounding_box()
    check('náčrt: späť a tam vľavo hore bez pozadia, nie v paneli', sk['x'] - cvb['x'] < 8 and sk['y'] - cvb['y'] < 8 and page.locator('#tUndo').count() == 0
          and page.evaluate("getComputedStyle(document.querySelector('#vPlan .skU')).backgroundColor") == 'rgba(0, 0, 0, 0)' and page.is_disabled('#vPlan .skR'), sk)
    bu = page.evaluate("(() => { const s = getComputedStyle(document.querySelector('#vPlan .skU')); return [s.width, s.height, s.borderTopLeftRadius]; })()")
    check('späť a tam: aktívna plocha tesný kruh okolo ikony', bu == ['30px', '30px', '50%'], bu)
    page.click('#vPlan .skU')
    check('späť (undo)', page.evaluate('WTapp.survey.sketch.plan.length') == 1 and not page.is_disabled('#vPlan .skR'))
    page.click('#vPlan .skR')
    check('tam (redo) vráti čiaru', page.evaluate('WTapp.survey.sketch.plan.length') == 2 and page.is_disabled('#vPlan .skR'))
    page.click('#vPlan .skU')
    # guma
    page.click('#tools [data-tool=erase]')
    page.mouse.move(cx - 80, cy - 70); page.mouse.down(); page.mouse.move(cx + 60, cy - 50, steps=12); page.mouse.up()
    check('guma zmaže čiaru', page.evaluate('WTapp.survey.sketch.plan.length') == 0)
    page.click('#vPlan .skU')
    # --- ťuknutie na bod v náčrte: kontextové menu ---
    page.click('#tPen')
    n_before = page.evaluate('WTapp.survey.sketch.plan.length')
    pos = page.evaluate("(() => { const v = WTapp.planView(), P = WTapp.geo.pos.get('4'), q = v.xy(P), r = v.cv.getBoundingClientRect(); return [r.left + v.sx(q[0]), r.top + v.sy(q[1])]; })()")
    page.mouse.click(pos[0] + 4, pos[1] - 3)
    page.wait_for_selector('.modal.compact')
    hdr = page.inner_text('.modal.compact .sh-h .ttl')
    check('menu bodu: nadpis a „z bodu“', 'Bod 4' in hdr and 'z bodu 3' in hdr, hdr.replace('\n', ' | '))
    check('menu bodu: dva riadky tlačidiel, bez Zavrieť', page.locator('.modal.compact .mgrid').count() == 2 and page.locator('.modal.compact .sh-f').count() == 0)
    check('ťuknutie perom na bod nič nenakreslí', page.evaluate('WTapp.survey.sketch.plan.length') == n_before)
    page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/04b_menu_bodu.png')
    ex0 = page.evaluate("WTapp.survey.shots.filter(x => x.to).map(x => x.from + '>' + x.to + ':' + x.ext)")
    page.click('.modal.compact button[data-a=la]')
    exts = page.evaluate("WTapp.survey.shots.filter(x => x.to).map(x => x.from + '>' + x.to + ':' + x.ext)")
    check('Všetko ‹ rozvinie ťah do bodu aj ďalej', exts == ['1>2:-1', '2>3:-1', '3>4:-1', '4>5:-1'], exts)
    page.wait_for_timeout(100)
    check('rozvinutie z náčrtu: krok späť ponúkne aj náčrt', not page.is_disabled('#vPlan .skU'))
    page.click('#vPlan .skU')
    check('späť v náčrte vráti rozvinutie', page.evaluate("WTapp.survey.shots.filter(x => x.to).map(x => x.from + '>' + x.to + ':' + x.ext)") == ex0)
    page.click('#vPlan .skR')
    check('tam v náčrte ho znova použije', page.evaluate("WTapp.survey.shots.filter(x => x.to).map(x => x.from + '>' + x.to + ':' + x.ext)") == exts)
    page.mouse.click(pos[0] + 4, pos[1] - 3)
    page.wait_for_selector('.modal.compact')
    page.click('.modal.compact button[data-a=r1]')
    exts = page.evaluate("WTapp.survey.shots.filter(x => x.to).map(x => x.from + '>' + x.to + ':' + x.ext)")
    check('Rozvinúť › len ťah do bodu', exts == ['1>2:-1', '2>3:-1', '3>4:1', '4>5:-1'], exts)
    check('ťuknutý bod je zvýraznený', page.evaluate('JSON.stringify(WTapp.sel)') == '{"t":"st","name":"4"}')
    page.click('#tools [data-tool=pan]')
    page.evaluate("WTapp.planView().v.s = 400")
    page.click('#tCenter')
    page.wait_for_timeout(250)
    r = page.evaluate("""(() => { const v = WTapp.planView(), g = WTapp.geo, P = g.pos.get(WTapp.survey.cur), q = v.xy(P);
        const pts = [...g.pos.values()].filter(Q => Q.comp === P.comp).map(Q => { const r = v.xy(Q); return [v.sx(r[0]), v.sy(r[1])]; });
        return { c: [v.sx(q[0]) - v.W / 2, v.sy(q[1]) - v.H / 2], inside: pts.every(p => p[0] >= 0 && p[0] <= v.W && p[1] >= 0 && p[1] <= v.H), s: v.v.s }; })()""")
    check('terčík: aktívny bod v strede, priblíženie ostane', abs(r['c'][0]) < 1 and abs(r['c'][1]) < 1 and r['s'] == 400, r)
    page.click('#tFit'); page.wait_for_timeout(150)
    page.screenshot(path=f'{OUT}/04d_tercik.png')
    exts0 = page.evaluate("WTapp.survey.shots.filter(x => x.to).map(x => x.ext)")
    check('automatické rozvinutie podľa azimutu (1→2 263° ‹)', exts0[0] == -1, exts0)
    # --- nový scrap od aktuálneho bodu ---
    spos = lambda n: page.evaluate("(n => { const v = WTapp.planView(), P = WTapp.geo.pos.get(n), q = v.xy(P), r = v.cv.getBoundingClientRect(); return [r.left + v.sx(q[0]), r.top + v.sy(q[1])]; })", n)
    cur = page.evaluate('WTapp.survey.cur')
    p5 = spos(cur); page.mouse.click(p5[0], p5[1])
    page.wait_for_selector('.modal.compact button[data-a=scrap]')
    page.click('.modal.compact button[data-a=scrap]')
    page.wait_for_selector('.sheet .btn:has-text("Pod")')
    page.screenshot(path=f'{OUT}/04e_novy_scrap.png')
    page.click('.sheet .btn:has-text("Pod")')
    sc = page.evaluate('({ list: WTapp.survey.scraps.plan.map(x => x.id), act: WTapp.survey.act.plan })')
    check('+ Scrap pod: nový scrap je aktívny a pod pôvodným', sc == {'list': ['p1', 'p2'], 'act': 'p2'}, sc)
    for k in range(3):
        page.evaluate(f'__port.push({json.dumps(page.evaluate(f"__pkt(3, 200, -10, {k % 2})"))})'); page.wait_for_timeout(60)
    page.wait_for_timeout(250)
    lg = page.evaluate('(() => { const L = WTapp.survey.shots.filter(x => x.to); return L[L.length - 1]; })()')
    check('nové merania patria do nového scrapu', lg['sp'] == 'p2' and lg['from'] == cur, (lg['from'], lg['to'], lg.get('sp')))
    page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/04f_scrap_zosednuty.png')
    p1 = spos('1'); page.mouse.click(p1[0], p1[1]); page.wait_for_timeout(200)
    check('krátky klik na bod iného scrapu menu neotvorí', page.locator('.modal').count() == 0)
    page.mouse.move(p1[0], p1[1]); page.mouse.down(); page.wait_for_timeout(800); page.mouse.up()
    page.wait_for_selector('.modal.compact')
    check('dlhé podržanie bodu iného scrapu ho aktivuje a otvorí menu', page.evaluate('WTapp.survey.act.plan') == 'p1' and 'Bod 1' in page.inner_text('.modal.compact .sh-h'))
    page.click('.modal.compact button[data-a=cont]')
    check('Pokračovať z bodu nechá jeho scrap aktívny', page.evaluate('WTapp.survey.act.plan') == 'p1' and page.evaluate('WTapp.survey.cur') == '1')
    p6 = spos(lg['to']); page.mouse.move(p6[0], p6[1]); page.mouse.down(); page.wait_for_timeout(800); page.mouse.up()
    page.wait_for_selector('.modal.compact'); page.click('.modal.compact button[data-a=cont]')
    check('späť do scrapu 2 cez dlhé podržanie a Pokračovať', page.evaluate('WTapp.survey.act.plan') == 'p2' and page.evaluate('WTapp.survey.cur') == lg['to'])
    # --- okno nad klávesnicou ---
    page.click('#tabs [data-v=vData]')
    page.click('#tAddRow'); page.click('#enFrom')
    page.focus('#sdNext')
    page.set_viewport_size({'width': 412, 'height': 380})   # klávesnica zaberie spodok obrazovky
    page.wait_for_timeout(500)
    sh = page.locator('.modal .sheet').bounding_box()
    btn = page.locator('.modal .sh-f .btn.pri').bounding_box()
    scrollable = page.evaluate("(() => { const b = document.querySelector('.modal .sh-b'); return b.scrollHeight > b.clientHeight; })()")
    check('okno je celé nad klávesnicou', sh['y'] >= 0 and sh['y'] + sh['height'] <= 380.5 and btn['y'] + btn['height'] <= 380.5, (round(sh['y']), round(sh['y'] + sh['height'])))
    check('telo okna sa roluje, keď sa nezmestí', scrollable)
    page.screenshot(path=f'{OUT}/04c_klavesnica.png')
    page.set_viewport_size({'width': 412, 'height': 860})
    page.click('.modal .x')
    page.click('#tabs [data-v=vPlan]')
    # --- rez ---
    page.click('#tabs [data-v=vElev]')
    page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/05_rez.png')

    # --- priama úprava hodnoty dvojklikom ---
    page.click('#tabs [data-v=vData]')
    cell = '#tbody tr.leg >> nth=0 >> td[data-f=d]'
    page.dblclick(cell)
    page.wait_for_selector('#tbody input.cell')
    page.fill('#tbody input.cell', '5,555'); page.keyboard.press('Enter')
    d0 = page.evaluate("WTapp.survey.shots.filter(x => x.to)[0].d")
    check('dvojklik: priama úprava dĺžky', abs(d0 - 5.555) < 1e-9, d0)
    # dlhé podržanie na azimute
    box = page.locator('#tbody tr.leg >> nth=0 >> td[data-f=a]').bounding_box()
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); page.mouse.down(); page.wait_for_timeout(750); page.mouse.up()
    check('dlhé podržanie otvorí úpravu', page.locator('#tbody input.cell').count() == 1)
    page.fill('#tbody input.cell', '999'); page.keyboard.press('Enter')
    check('neplatná hodnota sa nezapíše', abs(page.evaluate("WTapp.survey.shots.filter(x => x.to)[0].a") - 263.2) < 0.5)
    page.screenshot(path=f'{OUT}/05b_uprava.png')
    # krok späť vráti úpravu dĺžky
    page.click('#tDUndo')
    d1 = page.evaluate("WTapp.survey.shots.filter(x => x.to)[0].d")
    check('krok späť v dátach', abs(d1 - 5.38) < 0.01, d1)
    page.click('#tDRedo')
    d2 = page.evaluate("WTapp.survey.shots.filter(x => x.to)[0].d")
    page.click('#tDUndo')
    check('krok tam v dátach a znova späť', abs(d2 - 5.38) > 0.01 and abs(page.evaluate("WTapp.survey.shots.filter(x => x.to)[0].d") - 5.38) < 0.01, d2)
    # čo sa dá vrátiť v náčrte: rozvinutie áno, zmena hodnoty v tabuľke nie
    fw = lambda: page.evaluate("(() => { const L = WTapp.survey.shots.filter(x => x.to)[0]; return [L.ext, L.d]; })()")
    w0 = fw()
    page.click('#tbody tr.leg >> nth=0 >> td.mn'); page.wait_for_selector('.modal.compact'); page.click('.modal.compact button[data-a=' + ('r1' if w0[0] < 0 else 'l1') + ']')
    w1 = fw()
    page.dblclick('#tbody tr.leg >> nth=0 >> td[data-f=d]'); page.wait_for_selector('#tbody input.cell'); page.fill('#tbody input.cell', '7,77'); page.keyboard.press('Enter')
    w2 = fw()
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(200)
    page.click('#vPlan .skU'); w3 = fw()
    check('v náčrte späť preskočí zmenu hodnoty a vráti rozvinutie', w1[0] != w0[0] and w2 == [w1[0], 7.77] and w3 == [w0[0], 7.77], (w0, w1, w2, w3))
    page.click('#tabs [data-v=vData]'); page.click('#tDUndo'); w4 = fw()
    check('zmena hodnoty sa vráti len v tabuľke', w4 == [w0[0], w0[1]], w4)
    # dotyk: dlhé podržanie a dvojité ťuknutie aj počas úpravy inej bunky (úprava sa nesmie zaseknúť)
    cdpT = ctx.new_cdp_session(page)
    def tcell(n, f):
        return page.evaluate("([n, f]) => { const td = document.querySelectorAll('#tbody tr.leg')[n].querySelector('td[data-f=' + f + ']'); td.scrollIntoView({ block: 'center' }); const b = td.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }", [n, f])
    def tlong(n, f):
        x, y = tcell(n, f); page.wait_for_timeout(120)
        cdpT.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]}); page.wait_for_timeout(750)
        cdpT.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); page.wait_for_timeout(250)
    def tdbl(n, f):
        x, y = tcell(n, f); page.wait_for_timeout(120); page.touchscreen.tap(x, y); page.wait_for_timeout(120); page.touchscreen.tap(x, y); page.wait_for_timeout(250)
    edc = lambda: page.evaluate("(() => { const i = document.querySelector('#tbody input.cell'); return i && document.activeElement === i ? [document.querySelectorAll('#tbody input.cell').length, [...document.querySelectorAll('#tbody tr.leg')].indexOf(i.closest('tr')), i.closest('td').dataset.f] : null; })()")
    stepsT = [(tlong, 0, 'd'), (tlong, 1, 'a'), (tdbl, 0, 'i'), (tlong, 1, 'd'), (tdbl, 0, 'a'), (tdbl, 1, 'i')]
    gotT = []
    for fn, n, f in stepsT: fn(n, f); gotT.append(edc())
    page.keyboard.press('Escape'); page.wait_for_timeout(150)
    for fn, n, f in stepsT[:2]: fn(n, f); gotT.append(edc()); page.keyboard.press('Escape'); page.wait_for_timeout(150)
    cdpT.detach()
    check('úprava v tabuľke dotykom sa nezasekne ani počas inej úpravy', gotT == [[1, n, f] for _, n, f in stepsT] + [[1, n, f] for _, n, f in stepsT[:2]] and fw() == w4, gotT)
    cm = page.evaluate("['#tbody', '#btnMenu', '#tabs', '#enA'].map(s => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector(s).dispatchEvent(e); return e.defaultPrevented; })")
    check('natívne dlhé podržanie len v textových poliach', cm == [True, True, True, False], cm)
    # po potvrdení hodnoty a zatvorení klávesnice tabuľka stojí (riadok na konci aj v strede ostane na mieste)
    cdpK = ctx.new_cdp_session(page)
    def kbd(h):
        cdpK.send('Emulation.setDeviceMetricsOverride', {'width': 412, 'height': h, 'deviceScaleFactor': 2.5, 'mobile': True, 'screenWidth': 412, 'screenHeight': 860})
        page.wait_for_timeout(60); page.evaluate('WTapp.orient()'); page.wait_for_timeout(250)
    rtop = lambda i: page.evaluate("i => Math.round(document.querySelectorAll('#tbody tr')[i].getBoundingClientRect().top)", i)
    holdT = []; page.wait_for_timeout(1000); kbd(420)   # nízka obrazovka: tabuľka sa nezmestí (zámery sú skryté)
    for where in ['end', 'mid']:
        nl = page.evaluate("document.querySelectorAll('#tbody tr').length"); i = nl - 1 if where == 'end' else nl // 2
        page.evaluate("([i, e]) => { const w = document.querySelector('#tblWrap'), r = document.querySelectorAll('#tbody tr')[i]; if (e) w.scrollTop = 1e6; else w.scrollTop += r.getBoundingClientRect().top - w.getBoundingClientRect().top - 60; }", [i, where == 'end']); page.wait_for_timeout(200)
        x, y = page.evaluate("i => { const b = document.querySelectorAll('#tbody tr')[i].querySelector('td[data-f=i]').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }", i)
        page.touchscreen.tap(x, y); page.wait_for_timeout(120); page.touchscreen.tap(x, y); page.wait_for_timeout(350)
        kbd(260); y1 = rtop(i)
        page.keyboard.press('Enter'); page.wait_for_timeout(80); kbS = page.evaluate("document.body.classList.contains('kb')")
        kbd(420); y2 = rtop(i)
        holdT.append([where, y1, y2, page.evaluate("document.querySelector('#tblSpace').offsetHeight"), kbS, page.evaluate("document.body.classList.contains('kb')")])
        page.wait_for_timeout(1000)
    cdpK.send('Emulation.clearDeviceMetricsOverride'); cdpK.detach()
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    check('po potvrdení hodnoty a zatvorení klávesnice tabuľka stojí (koniec aj stred), panely sa ukážu až po zatvorení klávesnice', all(abs(a[1] - a[2]) <= 1 and a[1] < 225 and a[4] and not a[5] for a in holdT) and holdT[0][3] > 50, holdT)
    page.evaluate("document.querySelector('#tblWrap').scrollTop = 0"); page.wait_for_timeout(150)
    check('medzera pod koncom tabuľky zmizne pri posune hore', page.evaluate("document.querySelector('#tblSpace').offsetHeight") == 0)
    # presun úpravy do inej bunky: fokus prejde z poľa do poľa (bez zatvorenia klávesnice), hodnota sa zapíše
    page.evaluate("document.querySelector('#tblWrap').scrollTop = 0"); page.wait_for_timeout(1000)
    def lcell(i, f):
        return page.evaluate("([i, f]) => { const b = document.querySelectorAll('#tbody tr.leg')[i].querySelector('td[data-f=' + f + ']').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }", [i, f])
    def ldbl(i, f):
        x, y = lcell(i, f); page.touchscreen.tap(x, y); page.wait_for_timeout(120); page.touchscreen.tap(x, y); page.wait_for_timeout(250)
    legD = lambda i: page.evaluate("i => WTapp.survey.shots.filter(x => x.to)[i].d", 1)
    d10 = legD(1)
    ldbl(1, 'd'); page.fill('#tbody input.cell', '9,876')
    page.evaluate("window.__fo = []; document.addEventListener('focusout', e => __fo.push(e.relatedTarget ? e.relatedTarget.className : null), true)")
    ldbl(2, 'a')
    sw = page.evaluate("(() => { const i = document.querySelector('#tbody input.cell'); return [__fo, i && document.activeElement === i ? [[...document.querySelectorAll('#tbody tr.leg')].indexOf(i.closest('tr')), i.closest('td').dataset.f] : null, document.querySelectorAll('#tbody tr.leg')[1].querySelector('td[data-f=d]').textContent]; })()")
    check('presun úpravy dvojitým ťuknutím: fokus z poľa do poľa, hodnota sa zapíše', sw[0] == ['cell'] and sw[1] == [2, 'a'] and abs(legD(1) - 9.876) < 1e-9 and sw[2].replace(',', '.') == '9.88', (sw, legD(1)))
    x, y = lcell(3, 'i'); page.touchscreen.tap(x, y); page.wait_for_timeout(150); a1 = page.locator('#tbody input.cell').count(); page.wait_for_timeout(450)
    check('jedno ťuknutie na inú hodnotu úpravu o chvíľu ukončí', a1 == 1 and page.locator('#tbody input.cell').count() == 0, a1)
    page.click('#tDUndo'); page.wait_for_timeout(150)
    check('zmena pri presune úpravy sa dá vrátiť', abs(legD(1) - d10) < 1e-9, (legD(1), d10))
    # úprava ďalšieho stĺpca v poslednom riadku pri otvorenej klávesnici: riadok ostane (aj keď klávesnica pri prepnutí poskočí)
    page.wait_for_timeout(1000)
    cdpB = ctx.new_cdp_session(page)
    def kbB(h, w=300):
        cdpB.send('Emulation.setDeviceMetricsOverride', {'width': 412, 'height': h, 'deviceScaleFactor': 2.5, 'mobile': True, 'screenWidth': 412, 'screenHeight': 860})
        page.wait_for_timeout(60); page.evaluate('WTapp.orient()'); page.wait_for_timeout(w)
    def tapB(x, y):
        cdpB.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]}); cdpB.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    def dblB(f):
        x, y = page.evaluate("f => { const r = [...document.querySelectorAll('#tbody tr')].pop(), b = r.querySelector('td[data-f=' + f + ']').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }", f)
        page.evaluate('([x, y]) => document.elementFromPoint(x, y)', [x, y]); tapB(x, y); page.wait_for_timeout(120); tapB(x, y); page.wait_for_timeout(250)
    lastTop = lambda: round(page.evaluate("[...document.querySelectorAll('#tbody tr')].pop().getBoundingClientRect().top"))
    kbB(420); page.evaluate("document.querySelector('#tblWrap').scrollTop = 1e6"); page.wait_for_timeout(200)
    dblB('d'); kbB(260); colT = [lastTop()]
    for f in ['a', 'i', 'd']: dblB(f); kbB(420, 80); kbB(260); colT.append(lastTop())
    colF = page.evaluate("(() => { const i = document.querySelector('#tbody input.cell'); return i && document.activeElement === i ? i.closest('td').dataset.f : null; })()")
    page.keyboard.press('Escape'); page.wait_for_timeout(100); kbB(420); colT.append(lastTop())
    cdpB.send('Emulation.clearDeviceMetricsOverride'); cdpB.detach()
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    check('ďalší stĺpec toho istého riadku: riadok ostane nad klávesnicou, neuteká hore', max(colT) - min(colT) <= 6 and colT[0] < 225 and colF == 'd', colT)
    page.wait_for_timeout(1000); page.evaluate("document.querySelector('#tblWrap').scrollTop = 0"); page.wait_for_timeout(150)
    # pole úpravy leží nad bunkou: stĺpce ani riadky sa nepohnú (aj na úzkej obrazovke, kde pole prekryje suseda)
    page.set_viewport_size({'width': 330, 'height': 700}); page.wait_for_timeout(300)
    geoC = "(() => [[...document.querySelectorAll('table thead th')].map(t => Math.round(t.getBoundingClientRect().left)), [...document.querySelectorAll('#tbody tr')].slice(0, 6).map(r => Math.round(r.getBoundingClientRect().top))])()"
    page.evaluate("document.querySelector('#tblWrap').scrollTop = 0"); page.wait_for_timeout(200)
    colR = []
    for f in ['to', 'd']:
        g0 = page.evaluate(geoC)
        x, y = page.evaluate("f => { const b = document.querySelectorAll('#tbody tr.leg')[1].querySelector('td[data-f=' + f + ']').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }", f)
        page.touchscreen.tap(x, y); page.wait_for_timeout(120); page.touchscreen.tap(x, y); page.wait_for_timeout(300)
        g1 = page.evaluate(geoC)
        r = page.evaluate("(() => { const i = document.querySelector('#tbody input.cell'), b = i.getBoundingClientRect(), t = i.closest('td').getBoundingClientRect(); return [b.left <= t.left + 0.5 && b.right >= t.right - 0.5, b.width > t.width + 5, b.left >= 0 && b.right <= innerWidth, document.activeElement === i]; })()")
        colR.append([f, g0 == g1] + r)
        page.keyboard.press('Escape'); page.wait_for_timeout(1000)
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(200)
    check('úprava hodnoty: stĺpce a riadky ostanú, pole prekryje bunku aj suseda', all(all(x for x in c[1:]) for c in colR), colR)
    # premenovanie, otočenie ťahu a pokračovanie sa vrátia aj v náčrte; premenovanie aj tabuľkou
    L0 = page.evaluate("(() => { const L = WTapp.survey.shots.filter(x => x.to)[0]; return [L.from, L.to]; })()")
    names = lambda: page.evaluate("[...new Set(WTapp.survey.shots.flatMap(x => [x.from, x.to]).filter(x => x))].sort()")
    nm0 = names()
    page.click('#tbody tr.leg >> nth=0 >> td.mn'); page.wait_for_selector('.modal.compact'); page.click('.modal.compact button[data-a=pT]'); page.click('.modal.compact button[data-a=ren]')
    page.wait_for_selector('#rnTo'); page.fill('#rnTo', 'R' + L0[1]); page.click('.modal:last-child .btn.pri:has-text("Premenovať")'); page.wait_for_timeout(150)
    nm1 = names()
    page.click('#tbody tr.leg >> nth=0 >> td.mn'); page.wait_for_selector('.modal.compact'); page.click('.modal.compact button[data-a=rev]'); page.wait_for_timeout(150)
    rv = page.evaluate("(() => { const L = WTapp.survey.shots.filter(x => x.to)[0]; return [L.from, L.to]; })()")
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(200)
    page.click('#vPlan .skU'); rv1 = page.evaluate("(() => { const L = WTapp.survey.shots.filter(x => x.to)[0]; return [L.from, L.to]; })()")
    page.click('#vPlan .skU'); nm2 = names()
    check('v náčrte späť vráti otočenie ťahu aj premenovanie', 'R' + L0[1] in nm1 and rv == ['R' + L0[1], L0[0]] and rv1 == [L0[0], 'R' + L0[1]] and nm2 == nm0, (nm1, rv, rv1, nm2))
    page.click('#vPlan .skR'); nm3 = names()
    page.click('#tabs [data-v=vData]'); page.click('#tDUndo'); nm4 = names()
    check('premenovanie: tam v náčrte, späť v tabuľke', 'R' + L0[1] in nm3 and nm4 == nm0, (nm3, nm4))
    tw = page.evaluate("(() => { const td = document.querySelector('#tbody tr.leg td[data-f=d]'), ts = document.querySelector('#tbody tr.splay td[data-f=d]'); return [getComputedStyle(td).fontWeight, getComputedStyle(ts).fontWeight]; })()")
    check('dĺžka ťahu hrubým ako azimut a sklon', tw == ['600', '400'] and page.evaluate("getComputedStyle(document.querySelector('#tbody tr.leg td[data-f=a]')).fontWeight") == '600', tw)
    # posledný riadok: nové meranie
    cur0 = page.evaluate('WTapp.survey.cur')
    page.click('#tAddRow'); page.wait_for_function("document.activeElement.id === 'enTo'", timeout=2000)
    check('posledný riadok ukazuje aktuálny bod', page.inner_text('#enFrom') == cur0, (page.inner_text('#enFrom'), cur0))
    n0 = page.evaluate('WTapp.survey.shots.length')
    page.fill('#enD', '1,5'); page.fill('#enA', '90'); page.fill('#enI', '-3'); page.press('#enI', 'Enter')
    page.wait_for_function(f'WTapp.survey.shots.length > {n0}', timeout=1000)
    last = page.evaluate('(() => { const s = WTapp.survey.shots; return s[s.length - 1]; })()')
    check('nový riadok: zámer z aktuálneho bodu', page.evaluate('WTapp.survey.shots.length') == n0 + 1 and last['from'] == cur0 and last['to'] == '' and abs(last['d'] - 1.5) < 1e-9, last)
    page.fill('#enTo', 'X1'); page.fill('#enD', '3'); page.fill('#enA', '10'); page.fill('#enI', '0'); page.click('#enAdd')
    check('nový riadok s Do = ťah, bod sa posunie', page.evaluate('WTapp.survey.cur') == 'X1' and page.inner_text('#enFrom') == 'X1')
    page.screenshot(path=f'{OUT}/05c_novy_riadok.png')
    # vyplnený riadok sa pridá sám: po chvíli bez písania, odchodom z riadku, Ďalej v ktoromkoľvek poli
    nA = page.evaluate('WTapp.survey.shots.length')
    page.click('#enD'); page.keyboard.type('2'); page.click('#enA'); page.keyboard.type('45'); page.click('#enI'); page.keyboard.type('1')
    check('vyplnený riadok: + zvýraznené, ešte sa nepridal', 'ready' in page.get_attribute('#enAdd', 'class') and page.evaluate('WTapp.survey.shots.length') == nA)
    page.keyboard.type('2'); page.wait_for_timeout(1500)
    check('počas písania sa nepridá', page.evaluate('WTapp.survey.shots.length') == nA)
    page.wait_for_timeout(800)
    lA = page.evaluate('WTapp.survey.shots.slice(-1)[0]')
    check('po chvíli bez písania sa pridá sám, bez +', page.evaluate('WTapp.survey.shots.length') == nA + 1 and lA['i'] == 12 and lA['a'] == 45 and page.evaluate("document.activeElement.id") == 'enA' and 'ready' not in page.get_attribute('#enAdd', 'class'), lA)
    page.fill('#enD', '4'); page.fill('#enA', '90'); page.fill('#enI', '0'); page.click('#tblWrap thead')
    check('po pridaní odchodom riadok zmizne', not page.is_visible('#enD'))
    page.click('#tAddRow'); page.wait_for_function("document.activeElement.id === 'enTo'", timeout=2000)   # + riadok dá kurzor do Do až po chvíľke
    check('odchodom z riadku sa pridá', page.evaluate('WTapp.survey.shots.length') == nA + 2)
    page.fill('#enI', '5'); page.fill('#enA', '180'); page.fill('#enD', '6'); page.press('#enD', 'Enter')
    check('Ďalej v poli dĺžky pri vyplnenom riadku pridá', page.evaluate('WTapp.survey.shots.length') == nA + 3 and page.evaluate('WTapp.survey.shots.slice(-1)[0].d') == 6)
    page.fill('#enA', '7'); page.press('#enA', 'Enter')
    check('neúplný riadok: Ďalej z azimutu prejde na sklon', page.evaluate('WTapp.survey.shots.length') == nA + 3 and page.evaluate("document.activeElement.id") == 'enI')
    page.fill('#enA', ''); page.click('#tblWrap thead')
    for k in range(5): page.click('#tDUndo')
    check('krok späť odstráni ručné riadky', page.evaluate('WTapp.survey.shots.length') == n0 and page.evaluate('WTapp.survey.cur') == cur0)
    check('tlačidlo Ručne zmizlo', page.locator('#btnShot').count() == 0)
    # --- viac riadkov ---
    curM = page.evaluate('WTapp.survey.cur'); nM = page.evaluate('WTapp.survey.shots.length')
    page.click('#tAddRow'); page.wait_for_function("document.activeElement.id === 'enTo'", timeout=2000)
    for v in (('3', '50', '1'), ('3,03', '50,4', '1,2'), ('5', '200', '0')):
        page.fill('#enD', v[0]); page.fill('#enA', v[1]); page.fill('#enI', v[2]); page.press('#enI', 'Enter')
    # ručný zápis s otvorenou klávesnicou (Android): riadok ostane dole vo výhľade, stránka sa neposunie, klávesnica ostane
    check('Dĺžka: kláves Enter (nie Hotovo – klávesnica sa medzi riadkami nezatvára)', page.get_attribute('#enD', 'enterkeyhint') == 'enter')
    page.focus('#enA'); page.set_viewport_size({'width': 412, 'height': 480}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    vis_ = lambda: page.evaluate('''(() => { const w = document.querySelector('#tblWrap').getBoundingClientRect(), e = document.querySelector('#tentry').getBoundingClientRect();
      return [Math.round(e.top - w.top), Math.round(w.bottom - e.bottom), window.scrollY, document.activeElement.id]; })()''')
    v0 = vis_()
    nK = page.evaluate('WTapp.survey.shots.length')
    page.fill('#enA', '120'); page.fill('#enI', '-2'); page.fill('#enD', '2,2'); page.press('#enD', 'Enter'); page.wait_for_timeout(200)
    v1 = vis_()
    prev = page.evaluate("(() => { const r = document.querySelectorAll('#tbody tr'), e = document.querySelector('#tentry').getBoundingClientRect(), p = r[r.length - 1].getBoundingClientRect(); return Math.round(e.top - p.bottom); })()")
    check('Enter na dĺžke pridá riadok, pohľad ostane na konci tabuľky', page.evaluate('WTapp.survey.shots.length') == nK + 1 and v1[0] >= 0 and 0 <= v1[1] <= 2 and v1[2] == 0 and v1[3] == 'enA' and abs(prev) <= 1, (v0, v1, prev))
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    v2 = vis_()
    check('po zatvorení klávesnice je riadok stále vidieť', v2[0] >= 0 and v2[1] >= 0 and v2[2] == 0, v2)
    # Android môže po Enter zavrieť klávesnicu aj s fokusom: riadok ostane a koniec tabuľky ostane nad panelom
    page.evaluate('document.activeElement.blur()'); page.set_viewport_size({'width': 412, 'height': 640}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    page.focus('#enA'); page.set_viewport_size({'width': 412, 'height': 330}); page.wait_for_timeout(150)
    page.fill('#enA', '121'); page.fill('#enI', '-1'); page.fill('#enD', '1,5'); page.press('#enD', 'Enter')
    page.evaluate('document.activeElement.blur()'); page.set_viewport_size({'width': 412, 'height': 640}); page.wait_for_timeout(200)
    v3 = page.evaluate('''(() => { const W = document.querySelector('#tblWrap'), w = W.getBoundingClientRect(), te = document.querySelector('#tentry'), e = te.getBoundingClientRect();
      return [te.classList.contains('open'), Math.round(e.top - w.top), Math.round(w.bottom - e.bottom), Math.round(W.scrollHeight - W.clientHeight - W.scrollTop), document.body.classList.contains('kb'), W.scrollHeight > W.clientHeight]; })()''')
    check('klávesnica zavretá hneď po Enter: riadok ostane, koniec tabuľky nad panelom', v3[0] and v3[1] >= 0 and 0 <= v3[2] <= 2 and v3[3] <= 1 and not v3[4] and v3[5], v3)
    page.click('#enA'); page.wait_for_timeout(100)
    check('ťuknutím do azimutu sa pokračuje', page.evaluate('document.activeElement.id') == 'enA' and page.is_visible('#enD'))
    page.evaluate('document.activeElement.blur()')
    hb = page.locator('#tblWrap th').first.bounding_box(); page.mouse.click(hb['x'] + 5, hb['y'] + 5); page.wait_for_timeout(100)
    check('prázdny riadok zmizne po ťuknutí inam', not page.is_visible('#enD'))
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(150)
    page.click('#tDUndo')
    page.click('#tDUndo'); page.wait_for_timeout(250)   # tabuľka sa ustáli (posun na koniec)
    rows = page.locator('#tbody tr')
    nr = rows.count()
    b = rows.nth(nr - 3).locator('td.mn').bounding_box()
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); page.mouse.down(); page.wait_for_timeout(750); page.mouse.up()
    check('dlhé podržanie šípky zapne označovanie', page.locator('#mbar').is_visible() and page.locator('#tbody tr.msel').count() == 1)
    rows.nth(nr - 2).locator('td[data-f=d]').click()
    check('ďalší riadok sa pridá klikom', page.inner_text('#mCount').startswith('2'), page.inner_text('#mCount'))
    page.screenshot(path=f'{OUT}/05d_viac_riadkov.png')
    page.click('#mLeg'); page.wait_for_timeout(200)
    L = page.evaluate('(() => { const L = WTapp.survey.shots.filter(x => x.to); return L[L.length - 1]; })()')
    check('z 2 riadkov ťah s novým bodom', L['from'] == curM and len(L['raw']) == 2 and abs(L['d'] - 3.015) < 1e-9 and page.evaluate('WTapp.survey.cur') == L['to'], (L['from'], L['to']))
    nr = rows.count()
    b = rows.nth(nr - 1).locator('td.mn').bounding_box()
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); page.mouse.down(); page.wait_for_timeout(750); page.mouse.up()
    rows.nth(nr - 2).locator('td[data-f=d]').click()
    page.click('#mLeg'); page.wait_for_selector('.modal:has-text("líšia")')
    check('veľké rozdiely: upozornenie', 'líšia' in page.inner_text('.modal .sh-b'))
    page.click('.modal .btn:has-text("Zrušiť")')
    n1 = page.evaluate('WTapp.survey.shots.length')
    page.click('#mDel'); page.wait_for_selector('.modal .btn.bad:has-text("Vymazať")'); page.click('.modal .btn.bad:has-text("Vymazať")')
    check('vymazanie označených riadkov s potvrdením', page.evaluate('WTapp.survey.shots.length') == n1 - 2 and not page.locator('#mbar').is_visible())
    for _ in range(5): page.click('#tDUndo')
    check('krok späť vráti stav pred viac riadkami', page.evaluate('WTapp.survey.shots.length') == nM and page.evaluate('WTapp.survey.cur') == curM, page.evaluate('WTapp.survey.shots.length'))
    # --- export balíka ---
    page.click('#tabs [data-v=vData]')
    page.click('#btnMenu')
    page.click('.sheet .btn:has-text("Export")')
    with page.expect_download() as dl:
        page.click('.exrow:has-text("Balík") button[data-m=dl]')
    path = dl.value.path()
    z = zipfile.ZipFile(path)
    names = z.namelist()
    check('export ZIP obsahuje .th, .th2, .xvi, .txt, .json, hlavný súbor a thconfig', all(any(n.endswith(s) for n in names) for s in ('.th', '_p.th2', '_e.th2', '_p1.xvi', '_p2.xvi', '_e.xvi', '_pockettopo.txt', '.json', '_hlavny.th', '.thconfig')) and sum(n.endswith('.th2') for n in names) == 2, names)
    mainf = z.read([n for n in names if n.endswith('_hlavny.th')][0]).decode()
    check('hlavný súbor: scrapy pôdorysu oddelené break', '_p1\n    break\n' in mainf and '_p2' in mainf, mainf)
    th2p = z.read([n for n in names if n.endswith('_p.th2')][0]).decode()
    check('jeden .th2 s podkladom pre každý scrap', th2p.count('xth_me_image_insert') == 2 and '_p1.xvi' in th2p and '_p2.xvi' in th2p and th2p.count('\nscrap ') == 2)
    import os as _os
    _os.makedirs(f'{OUT}/export', exist_ok=True); z.extractall(f'{OUT}/export')
    th = z.read([n for n in names if n.endswith('.th')][0]).decode()
    check('.th: ťahy, zámery a extend (from to compass clino tape)', 'data normal from to compass clino tape' in th and re.search(r'\n  1 2 [\d.]+ -?[\d.]+ 5\.380', th) and '1 - 300.00 2.00 1.850' in th and 'extend left' in th, th.splitlines()[5:9])
    open(f'{OUT}/export.th', 'w').write(th)
    page.click('.sheet .x')

    live = json.loads(page.evaluate("localStorage.getItem('webtopo.live')") or 'null')
    cur = live and [x for x in live['surveys'] if x['id'] == live['current']]
    check('všetky prieskumy pre Loch v localStorage, otvorený je current', live and live['app'] == 'WebTopo' and live['v'] == 2 and live['current'] == page.evaluate('WTapp.survey.id') and cur and len(cur[0]['stations']) == len(page.evaluate('[...WTapp.geo.pos.keys()]')), live and [len(x['stations']) for x in live['surveys']])
    page.click('#btnMenu')
    lk = page.locator('.sheet a.btn:has-text("3D v Lochu")')
    check('menu: Zobraz v 3D v Lochu', lk.count() == 1 and lk.inner_text().strip() == 'Zobraz v 3D v Lochu', lk.count() and lk.inner_text())
    check('menu: 3D v Lochu je odkaz (prehliadač ho neblokuje)', lk.count() == 1 and lk.get_attribute('href').endswith('/loch.js/?webtopo=1') and lk.get_attribute('target') == 'loch', lk.count() and lk.get_attribute('href'))
    page.click('.sheet .btn:text-is("Vlastnosti merania")'); page.wait_for_selector('#atSv')
    check('napojenie: bod modelu v Lochu len pri tejto voľbe', page.locator('#atMd').is_hidden())
    page.select_option('#atSv', '@model'); page.fill('#atMd', '25@hlavna'); page.click('.modal:last-child .btn.pri:has-text("Uložiť")')
    live = json.loads(page.evaluate("localStorage.getItem('webtopo.live')"))
    check('napojenie na bod modelu sa uloží a pošle Lochu', [x['attach'] for x in live['surveys'] if x['id'] == live['current']] == ['25@hlavna'])

    # --- kalibrácia DistoX2 cez Web Serial (surové dáta z testov SexyTopo) ---
    cal = [list(map(int, l.split(','))) for l in open(f'{ROOT}/test/fixtures/cal_sexytopo_ex1.csv').read().split()]
    ref = json.load(open(f'{ROOT}/test/fixtures/cal_sexytopo_ex1.ref.json'))
    page.click('#btnMenu'); page.click('.sheet .btn:has-text("Kalibrácia DistoX")')
    page.wait_for_function("document.querySelector('#cState') && /firmvér 2\\.4/.test(document.querySelector('#cState').textContent)", timeout=5000)
    check('kalibrácia: firmvér prečítaný, nelineárna ponúknutá', page.is_checked('#cNL'), page.inner_text('#cState'))
    a0, nsv = len(page.evaluate('__port.acks')), page.evaluate('WTapp.survey.shots.length')
    page.click('#cOn'); page.wait_for_timeout(100)
    check('kalibrácia: príkaz CAL zap (0x31)', page.evaluate('__port.acks')[a0:] == [[0x31]], page.evaluate('__port.acks')[a0:])
    seq = 0
    for k, r in enumerate(cal):
        s16 = lambda v: [v & 0xff, (v >> 8) & 0xff]
        for typ, xyz in ((2, r[0:3]), (3, r[3:6])):
            page.evaluate(f'__port.push({json.dumps([(0x80 if seq else 0) | typ] + s16(xyz[0]) + s16(xyz[1]) + s16(xyz[2]) + [k & 0xff])})')
            if k == 5 and typ == 2: page.evaluate(f'__port.push({json.dumps([(0x80 if seq else 0) | typ] + s16(xyz[0]) + s16(xyz[1]) + s16(xyz[2]) + [k & 0xff])})')  # opakovaný paket
            seq ^= 1
        page.wait_for_timeout(15)
    page.wait_for_timeout(300)
    rs = page.evaluate('WTapp.cals[0].readings.map(r => [r.gx, r.gy, r.gz, r.mx, r.my, r.mz])')
    check('kalibrácia: 56 meraní G+M, opakovaný paket ignorovaný', rs == cal, len(rs))
    check('kalibrácia: merania sa nemiešajú s prieskumom', page.evaluate('WTapp.survey.shots.length') == nsv)
    page.uncheck('#cNL')
    page.click('.sheet .btn:has-text("Vypočítať")'); page.wait_for_timeout(200)
    res = page.evaluate('WTapp.cals[0].res')
    check('kalibrácia: kvalita a koeficienty ako pôvodný kód (lineárna)', abs(res['delta'] - ref['linear']['delta']) < 1e-4 and res['coeff'] == ref['linear']['coeff'] and res['coverage']['ok'], (res['delta'], res['coverage']))
    check('kalibrácia: kvalita na obrazovke', 'Kvalita 0,603' in page.inner_text('#cRes') or 'Kvalita 0.603' in page.inner_text('#cRes'), page.inner_text('#cRes'))
    page.screenshot(path=f'{OUT}/16_kalibracia.png')
    old = [page.evaluate(f'__port.mem[{0x8010 + k}]') for k in range(0, 52, 4)]
    a1 = len(page.evaluate('__port.acks'))
    page.click('.sheet .btn.pri:has-text("Zapísať do DistoX")')
    page.click('.modal:last-child .btn.bad:has-text("Zapísať")')
    page.wait_for_function("WTapp.cals[0].written", timeout=8000)
    mem = sum([page.evaluate(f'__port.mem[{0x8010 + k}]') for k in range(0, 52, 4)], [])
    cmds = page.evaluate('__port.acks')[a1:]
    check('kalibrácia: CAL vyp pred zápisom, záloha a zápis 13 × 4 bajty', cmds[0] == [0x30] and sum(1 for c in cmds if c[0] == 0x39) == 13 and mem == ref['linear']['coeff'], (cmds[:2], len(cmds)))
    check('kalibrácia: pôvodné koeficienty uložené', page.evaluate('WTapp.cals[0].backup') == sum(old, []))
    page.click('#cUndo'); page.click('.modal:last-child .btn.bad:has-text("Vrátiť")')
    page.wait_for_function("WTapp.cals[0].restored", timeout=8000)
    check('kalibrácia: vrátenie pôvodných koeficientov', [page.evaluate(f'__port.mem[{0x8010 + k}]') for k in range(0, 52, 4)] == old)
    page.click('.sheet .x')

    # --- BLE: DistoX BLE ---
    page.click('#devPill')
    page.check('input[name=dt][value=distoxble]')
    page.click('.sheet .btn.pri:has-text("Pripojiť")')
    page.wait_for_function("WTapp.dev && WTapp.dev.type === 'distoxble' && WTapp.dev.state === 'on'")
    page.click('.sheet .x')
    before = page.evaluate('WTapp.survey.shots.length')
    for k in range(3):
        pk = page.evaluate(f'__pkt(3.33, 45, -10, {k % 2})')
        page.evaluate(f'__ble.tx.notify([1].concat({json.dumps(pk)}, [4,0,0,0,0,0,0,0]))')
        page.wait_for_timeout(60)
    page.wait_for_timeout(200)
    legs = page.evaluate('WTapp.survey.shots.filter(x => x.to).map(x => x.from + ">" + x.to)')
    wr = page.evaluate('__ble.rx.writes')
    check('DistoX BLE: 3 merania = ťah', len(legs) == 6 and page.evaluate('WTapp.survey.shots.length') == before + 1, legs)
    check('DistoX BLE: ACK rámcované "data:"', wr and wr[0] == [0x64, 0x61, 0x74, 0x61, 0x3a, 1, 0x55, 0x0d, 0x0a], wr[:2])
    page.evaluate("__bleDev.dispatchEvent(new Event('gattserverdisconnected'))")
    page.wait_for_function("WTapp.dev.state === 'wait'", timeout=3000)
    page.wait_for_function("WTapp.dev.state === 'on'", timeout=15000)
    n0, legs0 = len(page.evaluate('__ble.rx.writes')), page.evaluate('WTapp.survey.shots.filter(x => x.to).length')
    for k in range(3):
        pk = page.evaluate(f'__pkt(2.22, 100, 3, {k % 2})')
        page.evaluate(f'__ble.tx.notify([1].concat({json.dumps(pk)}, [4,0,0,0,0,0,0,0]))')
        page.wait_for_timeout(60)
    page.wait_for_timeout(200)
    n1, legs1 = len(page.evaluate('__ble.rx.writes')), page.evaluate('WTapp.survey.shots.filter(x => x.to).length')
    check('BLE: znovupripojenie bez zdvojených odberov', n1 - n0 == 3 and legs1 == legs0 + 1, (n1 - n0, legs1 - legs0))

    # --- kalibrácia cez DistoX BLE (surové dáta 2 z testov SexyTopo) ---
    cal2 = [list(map(int, l.split(','))) for l in open(f'{ROOT}/test/fixtures/cal_sexytopo_ex2.csv').read().split()]
    ref2 = json.load(open(f'{ROOT}/test/fixtures/cal_sexytopo_ex2.ref.json'))
    xmem = lambda a, n: page.evaluate(f'Array.from({{ length: {n} }}, (_, k) => __xmem[{a} + k] || 0)')
    page.click('#btnMenu'); page.click('.sheet .btn:has-text("Kalibrácia DistoX")')
    page.wait_for_function("/firmvér 2\\.6\\.1 · kalibračný režim VYP/.test(document.querySelector('#cState').textContent)", timeout=6000)
    check('DistoX BLE kalibrácia: firmvér a stav z pamäte (0xE000, 0xC044)', True, page.inner_text('#cState'))
    w0 = len(page.evaluate('__ble.rx.writes'))
    page.click('#cOn')
    page.wait_for_function("/režim ZAP/.test(document.querySelector('#cState').textContent)", timeout=4000)
    check('DistoX BLE: CAL zap (0x31 v rámci data:) a stav prečítaný', [0x64, 0x61, 0x74, 0x61, 0x3a, 1, 0x31, 0x0d, 0x0a] in page.evaluate('__ble.rx.writes')[w0:])
    n_before, w1 = page.evaluate('WTapp.cals[0].done ? 0 : WTapp.cals[0].readings.length'), len(page.evaluate('__ble.rx.writes'))
    seq = 0
    for k, r in enumerate(cal2):
        s16 = lambda v: [v & 0xff, (v >> 8) & 0xff]
        nt = [0x02, (0x80 if seq else 0) | 2] + s16(r[0]) + s16(r[1]) + s16(r[2]) + [k & 0xff, (0x80 if seq else 0) | 3] + s16(r[3]) + s16(r[4]) + s16(r[5]) + [k & 0xff]
        page.evaluate(f'__ble.tx.notify({json.dumps(nt)})')
        if k == 9: page.evaluate(f'__ble.tx.notify({json.dumps(nt)})')  # opakovaná notifikácia
        seq ^= 1
        page.wait_for_timeout(10)
    page.wait_for_timeout(300)
    rs2 = page.evaluate('WTapp.cals[0].readings.map(r => [r.gx, r.gy, r.gz, r.mx, r.my, r.mz])')
    acks = [w for w in page.evaluate('__ble.rx.writes')[w1:] if len(w) == 9 and w[6] in (0x55, 0xd5)]
    check('DistoX BLE: 56 meraní G+M, opakovanie ignorované, každé potvrdené', rs2 == cal2 and len(acks) == 57 and [a[6] for a in acks[:3]] == [0x55, 0xd5, 0x55], (len(rs2), len(acks)))
    page.uncheck('#cNL'); page.click('.sheet .btn:has-text("Vypočítať")'); page.wait_for_timeout(200)
    r2 = page.evaluate('WTapp.cals[0].res')
    check('DistoX BLE: koeficienty ako pôvodný kód (dáta 2, lineárna)', r2['coeff'] == ref2['linear']['coeff'] and abs(r2['delta'] - ref2['linear']['delta']) < 1e-4, r2['delta'])
    old2, w2 = xmem(0x8010, 52), len(page.evaluate('__ble.rx.writes'))
    page.click('.sheet .btn.pri:has-text("Zapísať do DistoX")'); page.click('.modal:last-child .btn.bad:has-text("Zapísať")')
    page.wait_for_function("WTapp.cals[0].written", timeout=10000)
    pl = [w[6:6 + w[5]] for w in page.evaluate('__ble.rx.writes')[w2:] if w[:5] == [0x64, 0x61, 0x74, 0x61, 0x3a]]
    check('DistoX BLE: CAL vyp, záloha 0x3d 52 B, zápis 0x3e 52 B naraz, kontrola', pl[0] == [0x30] and [0x3d, 0x10, 0x80, 52] in pl and sum(1 for x in pl if x[:4] == [0x3e, 0x10, 0x80, 52]) == 1 and xmem(0x8010, 52) == ref2['linear']['coeff'], [x[:4] for x in pl])
    check('DistoX BLE: pôvodné koeficienty uložené', page.evaluate('WTapp.cals[0].backup') == old2)
    page.click('#cUndo'); page.click('.modal:last-child .btn.bad:has-text("Vrátiť")')
    page.wait_for_function("WTapp.cals[0].restored", timeout=10000)
    check('DistoX BLE: vrátenie pôvodných koeficientov', xmem(0x8010, 52) == old2)
    page.screenshot(path=f'{OUT}/18_kalibracia_ble.png')
    page.click('.sheet .x')

    # --- import PocketTopo .txt ---
    page.click('#btnMenu')
    with page.expect_file_chooser() as fc:
        page.click('.sheet .btn:has-text("Import")')
    fc.value.set_files(DEMO)
    page.wait_for_function("WTapp.survey.name === 'Demo'")
    imp = page.evaluate('(() => { const s = WTapp.survey; return [s.shots.length, s.sketch.plan.length, s.sketch.elev.length]; })()')
    check('import PocketTopo Demo.txt', imp == [51, 199, 200] or (imp[0] == 51 and imp[1] + imp[2] == 399), imp)
    page.screenshot(path=f'{OUT}/06_import_data.png')
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/07_import_podorys.png')
    page.click('#tabs [data-v=vElev]'); page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/08_import_rez.png')

    # --- pretrvanie po obnovení stránky ---
    page.reload()
    page.wait_for_function("window.WTapp && WTapp.survey && WTapp.survey.name === 'Demo'")
    check('dáta ostanú po obnovení (IndexedDB)', page.evaluate('WTapp.survey.shots.length') == 51)
    page.wait_for_function("WTapp.dev && WTapp.dev.state === 'on'", timeout=8000)
    check('po spustení sa pripojí k poslednému prístroju bez výberu', page.evaluate('__breq') == 0 and page.evaluate('WTapp.dev.type') == 'distoxble')
    page.click('#btnMenu'); page.click('.sheet .btn:text-is("Merania")')
    page.wait_for_timeout(300)
    n_sv = page.locator('.svrow').count()
    check('zoznam prieskumov', n_sv == 2, n_sv)
    page.screenshot(path=f'{OUT}/09_prieskumy.png')
    page.click('.sheet .x')

    # --- dialógy na snímky ---
    page.click('#tAddRow'); page.click('#enFrom'); page.wait_for_timeout(200); page.screenshot(path=f'{OUT}/10_stanice.png'); page.click('.sheet .x')
    page.click('#tbody tr.leg >> nth=2 >> td.mn'); page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/11_menu_riadku.png'); page.click('.sheet .x')
    page.click('#devPill'); page.wait_for_timeout(200); page.screenshot(path=f'{OUT}/12_pristroj_dialog.png'); page.click('.sheet .x')

    # --- na šírku ---
    page.set_viewport_size({'width': 915, 'height': 412}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(300)
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(300)
    tb, tl, cv = page.locator('#tabs').bounding_box(), page.locator('#tools').bounding_box(), page.locator('#cvPlan').bounding_box()
    check('na šírku: panely vpravo ako stĺpce', page.evaluate("document.body.classList.contains('land')") and tb['x'] > 840 and tb['height'] > tb['width'] and tl['x'] > 760 and tl['height'] > tl['width'] and cv['height'] > 250, (tb, tl, cv['height']))
    check('na šírku: náčrt na celú výšku bez horných líšt', not page.locator('#top').is_visible() and cv['height'] > 380, cv['height'])
    page.click('#tPen'); page.click('#tPen'); page.wait_for_timeout(150)
    pb = page.locator('#palette').bounding_box()
    check('na šírku: farby vedľa panela', pb['x'] + pb['width'] <= tl['x'] + 1 and pb['y'] >= 0, pb)
    tcols = page.evaluate("[...document.querySelectorAll('#tools > .tb')].filter(b => b.offsetParent).map(b => Math.round(b.getBoundingClientRect().left))")
    check('na šírku: nástroje náčrtu v jednom stĺpci', len(tcols) >= 6 and len(set(tcols)) == 1 and tl['width'] < 60, (tcols, tl['width']))
    page.screenshot(path=f'{OUT}/13_sirka_podorys.png'); page.click('#tPen')
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200); page.screenshot(path=f'{OUT}/14_sirka_data.png')
    check('na šírku: v dátach horné lišty hore', page.locator('#top').bounding_box()['width'] > 800 and page.locator('#tDUndo').is_visible() and page.locator('#tblWrap').bounding_box()['y'] < 120)
    page.evaluate("Object.defineProperty(screen.orientation, 'angle', { configurable: true, get: () => 270 }); WTapp.orient()"); page.wait_for_timeout(200)
    tb = page.locator('#tabs').bounding_box()
    check('na šírku otočené na druhú stranu: panely vľavo', page.evaluate("document.body.classList.contains('land-l')") and tb['x'] < 20, tb)
    page.click('#tabs [data-v=vElev]'); page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/15_sirka_vlavo_rez.png')
    page.set_viewport_size({'width': 412, 'height': 860}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(200)
    check('späť na výšku: spodné lišty', not page.evaluate("document.body.classList.contains('land')") and page.locator('#tabs').bounding_box()['y'] > 780)
    check('záložky sú ikony (tabuľka 123, 3D)', page.locator('#tabs [data-v] svg').count() == 4 and page.inner_text('#tabs').strip() == '123', page.inner_text('#tabs'))
    # stanice: v pôdoryse plný krúžok, v rozvinutom reze krúžok s dierkou
    stPix = []
    for v, vw in [('vPlan', 'planView'), ('vElev', 'elevView')]:
        page.click('#tabs [data-v=' + v + ']'); page.wait_for_timeout(300)
        stPix.append(page.evaluate("""vw => { const v = WTapp[vw](), cv = v.cv, r = devicePixelRatio, c = cv.getContext('2d'), W = cv.clientWidth, H = cv.clientHeight;
          for (const [n, P] of WTapp.geo.pos) { if (n === WTapp.survey.cur) continue; const q = v.xy(P), X = v.sx(q[0]), Y = v.sy(q[1]); if (X < 40 || Y < 60 || X > W - 40 || Y > H - 40) continue;
            const d = c.getImageData(Math.round(X * r), Math.round(Y * r), 1, 1).data; return [n, d[0], d[1], d[2]]; } return null; }""", vw))
    check('stanice: v pôdoryse plný krúžok, v rozvinutom reze s dierkou', stPix[0] and stPix[1] and stPix[0][1] > 140 and stPix[0][2] < 90 and min(stPix[1][1:]) > 225, stPix)
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200)
    # --- kalibrácia so simulátorom ---
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200)
    page.click('#devPill'); page.check('input[name=dt][value=sim]'); page.click('.sheet .btn.pri:has-text("Pripojiť")')
    page.wait_for_function("WTapp.dev && WTapp.dev.type === 'sim' && WTapp.dev.state === 'on'"); page.click('.sheet .x')
    page.click('#btnMenu'); page.click('.sheet .btn:has-text("Kalibrácia DistoX")'); page.wait_for_timeout(200)
    page.click('#cNew'); page.wait_for_timeout(100)
    if page.locator('.modal:last-child .btn.bad:has-text("Nová")').count(): page.click('.modal:last-child .btn.bad:has-text("Nová")')
    page.click('#cOn')
    page.evaluate('for (let k = 0; k < 56; k++) WTapp.dev.command("shot")'); page.wait_for_timeout(900)
    page.check('#cNL'); page.click('.sheet .btn:has-text("Vypočítať")'); page.wait_for_timeout(200)
    r = page.evaluate('WTapp.cals[0].res')
    check('simulátor: 56 meraní, kvalita pod 0,2, nelineárna', r and r['n'] == 56 and r['delta'] < 0.2 and r['nl'] and r['coverage']['ok'], r and (r['n'], r['delta']))
    page.click('.sheet .btn.pri:has-text("Zapísať do DistoX")'); page.click('.modal:last-child .btn.bad:has-text("Zapísať")')
    page.wait_for_function("WTapp.cals[0].written", timeout=8000)
    sm = page.evaluate('(() => { const o = []; for (let k = 0; k < 52; k += 4) o.push(...WTapp.dev.sim.memRead(0x8010 + k)); return o; })()')
    check('simulátor: koeficienty zapísané', sm == r['coeff'])
    page.screenshot(path=f'{OUT}/17_kalibracia_sim.png')
    page.click('.sheet .x')
    # --- denivelácia, ikona 123, 3D náhľad ---
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200)
    page.click('#btnMenu'); page.click('.sheet .btn:text-is("Merania")'); page.wait_for_timeout(200)
    check('zoznam meraní: denivelácia s kreslenou dvojšípkou (nie znak ↕)', page.locator('.svrow svg.updn').count() >= 1 and '↕' not in page.inner_text('.sheet'), page.locator('.svrow svg.updn').count())
    page.click('.sheet .x')
    check('tlačidlo tabuľky má ikonu 123', '>123<' in page.inner_html('#tabs [data-v=vData]'))
    page.click('#tabs [data-v=v3D]'); page.wait_for_timeout(500)
    px = page.evaluate('''() => { const c = document.querySelector('#cv3D'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let k = 0; k < d.length; k += 16) { const r = d[k], g = d[k + 1], b = d[k + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) > 80) n++; } return n; }''')
    check('3D náhľad: farebný polygón, bez horných líšt', px > 200 and not page.is_visible('#top') and page.locator('#tabs [data-v]').count() == 4, px)
    page.screenshot(path=f'{OUT}/19_3d.png')
    cv = page.locator('#cv3D').bounding_box()
    page.mouse.move(cv['x'] + 150, cv['y'] + 300); page.mouse.down(); page.mouse.move(cv['x'] + 260, cv['y'] + 260, steps=6); page.mouse.up(); page.wait_for_timeout(200)
    vis = page.evaluate("[...document.querySelectorAll('#tools button')].filter(b => b.offsetParent).map(b => b.id)")
    tb3, tabs3 = page.locator('#tools').bounding_box(), page.locator('#tabs').bounding_box()
    check('3D: Pôdorys, Bokom, +, −, vycentruj, celé nad spodnou lištou (poradie ako v náčrte)', vis == ['t3Top', 't3Side', 'tZin', 'tZout', 'tCenter', 'tFit']
          and abs(tb3['y'] + tb3['height'] - tabs3['y']) < 2 and abs(page.locator('#cv3D').bounding_box()['y'] + page.locator('#cv3D').bounding_box()['height'] - tb3['y']) < 2, (vis, tb3, tabs3))
    pos3 = page.evaluate("['tZin', 'tZout', 'tCenter', 'tFit'].map(k => Math.round(document.getElementById(k).getBoundingClientRect().left))")
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(200)
    posP = page.evaluate("['tZin', 'tZout', 'tCenter', 'tFit'].map(k => Math.round(document.getElementById(k).getBoundingClientRect().left))")
    page.click('#tabs [data-v=v3D]'); page.wait_for_timeout(300)
    check('3D: ikony vpravo na rovnakých miestach a s rozostupmi ako v náčrte', pos3 == posP, (pos3, posP))
    check('3D: celé má ikonu ako v náčrte', '<svg' in page.inner_html('#tFit') and page.inner_text('#tFit').strip() == '')
    s0 = page.evaluate('WTapp.view3d().scale'); page.click('#tZin'); s1 = page.evaluate('WTapp.view3d().scale'); page.click('#tZout'); s2 = page.evaluate('WTapp.view3d().scale')
    check('3D: + a − približujú a odďaľujú', abs(s1 / s0 - 1.5) < 1e-9 and abs(s2 - s0) < 1e-9, (s0, s1, s2))
    page.click('#tZin'); s3 = page.evaluate('WTapp.view3d().scale')
    page.click('#tCenter'); c3 = page.evaluate('(() => { const v = WTapp.view3d(), P = WTapp.geo.pos.get(WTapp.survey.cur); return [v.ctr[0] - P.x, v.ctr[1] - P.y, v.ctr[2] - P.z, v.pan[0], v.pan[1]]; })()')
    check('3D: vycentruje na aktuálnu stanicu, priblíženie ostane', all(abs(x) < 1e-9 for x in c3) and page.evaluate('WTapp.view3d().scale') == s3, c3)
    sb = page.evaluate('''(() => { const c = document.querySelector('#cv3D'), r = devicePixelRatio, h = c.height / r, d = c.getContext('2d').getImageData(Math.round(16 * r), Math.round((h - 16) * r), 1, 1).data; return [d[0], d[1], d[2]]; })()''')
    check('3D: mierka vľavo dole ako v náčrte, svetlá na tmavom', sb[0] > 150 and sb[2] > 150, sb)
    page.click('#t3Top'); page.wait_for_timeout(200)
    check('3D náhľad: otáčanie a Pôdorys', page.evaluate('WTapp.view3d().pitch') == 90)
    page.screenshot(path=f'{OUT}/20_3d_podorys.png')
    # dvojité ťuknutie: nový stred otáčania, posun dvoma prstami presunie stred otáčania na stred obrazovky
    cv = page.locator('#cv3D').bounding_box(); f0 = page.evaluate('WTapp.view3d().ctr.slice()')
    SP3 = "(n => { const w = WTapp.view3d(), P = WTapp.geo.pos.get(n), q = w.proj([P.x, P.y, P.z]); return [q[0], q[1], w.W / 2, w.H / 2]; })"
    nm3 = page.evaluate("(() => { const w = WTapp.view3d(), c = [w.W / 2, w.H / 2]; let b = null, bd = 0; for (const [n, P] of WTapp.geo.pos) { const q = w.proj([P.x, P.y, P.z]), e = Math.hypot(q[0] - c[0], q[1] - c[1]); if (e > bd && q[0] > 30 && q[0] < w.W - 30 && q[1] > 60 && q[1] < w.H - 60) { bd = e; b = n; } } return b; })()")
    q3 = page.evaluate(SP3 + "('" + nm3 + "')")
    page.touchscreen.tap(cv['x'] + q3[0] + 4, cv['y'] + q3[1] - 3); page.wait_for_timeout(120); page.touchscreen.tap(cv['x'] + q3[0] + 4, cv['y'] + q3[1] - 3); page.wait_for_timeout(500)
    q4 = page.evaluate(SP3 + "('" + nm3 + "')"); c4 = page.evaluate("(n => { const v = WTapp.view3d(), P = WTapp.geo.pos.get(n); return [v.ctr[0] - P.x, v.ctr[1] - P.y, v.ctr[2] - P.z]; })('" + nm3 + "')")
    check('3D: dvojité ťuknutie na stanicu z nej urobí stred otáčania v strede obrazovky', all(abs(x) < 1e-6 for x in c4) and abs(q4[0] - q4[2]) < 0.01 and abs(q4[1] - q4[3]) < 0.01 and abs(q3[0] - q3[2]) > 20, (nm3, q3, q4, c4))
    cdp3 = ctx.new_cdp_session(page)
    tch = lambda typ, pts: cdp3.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    x0, y0 = cv['x'] + 120, cv['y'] + 420
    tch('touchStart', [(x0, y0), (x0 + 120, y0)])
    for k in range(1, 7): tch('touchMove', [(x0 + 8 * k, y0 - 12 * k), (x0 + 120 + 8 * k, y0 - 12 * k)])
    tch('touchEnd', []); cdp3.detach(); page.wait_for_timeout(100)
    q5 = page.evaluate(SP3 + "('" + nm3 + "')"); pv = page.evaluate("(() => { const v = WTapp.view3d(), o = v.proj(v.ctr); return [v.pan[0], v.pan[1], o[0] - v.W / 2, o[1] - v.H / 2]; })()")
    check('3D: posun dvoma prstami posunie obraz a stred otáčania ostane v strede obrazovky', q5[0] - q4[0] > 20 and q4[1] - q5[1] > 30 and all(abs(x) < 1e-6 for x in pv), (q4, q5, pv))
    c5 = page.evaluate('WTapp.view3d().ctr.slice()')
    page.mouse.move(cv['x'] + 200, cv['y'] + 300); page.mouse.down(); page.mouse.move(cv['x'] + 250, cv['y'] + 270, steps=5)
    mk = page.evaluate("(() => { const c = document.querySelector('#cv3D'), r = devicePixelRatio, v = WTapp.view3d(), d = c.getContext('2d').getImageData(Math.round(v.W / 2 * r), Math.round(v.H / 2 * r), 1, 1).data; return [d[0], d[1], d[2]]; })()")
    page.mouse.up(); page.wait_for_timeout(100)
    check('3D: otáča sa okolo stredu obrazovky, stred otáčania sa nekreslí', page.evaluate('WTapp.view3d().ctr') == c5 and page.evaluate('WTapp.view3d().pitch') < 90 and not (mk[0] > 200 and 140 < mk[1] < 210 and mk[2] < 90), mk)
    sc6 = page.evaluate('WTapp.view3d().scale')
    page.touchscreen.tap(cv['x'] + 40, cv['y'] + 640); page.wait_for_timeout(120); page.touchscreen.tap(cv['x'] + 40, cv['y'] + 640); page.wait_for_timeout(500)
    e6 = page.evaluate("[WTapp.view3d().scale, WTapp.view3d().ctr.slice()]")
    page.click('#tFit'); page.wait_for_timeout(150)
    check('3D: dvojité ťuknutie mimo model len presunie stred, celé ukáže tlačidlo', e6[0] == sc6 and e6[1] != c5 and all(abs(a - b) < 1e-9 for a, b in zip(page.evaluate('WTapp.view3d().ctr'), f0)), (e6, f0))
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200)
    # --- nové meranie s GPS ---
    page.click('#btnMenu'); page.click('.sheet .btn:text-is("Merania")'); page.wait_for_timeout(200)
    page.click('.modal:last-child .btn.pri:has-text("Nové meranie")')
    page.fill('#nName', 'Vchod GPS'); page.click('#gpsGo')
    page.wait_for_function("/±6 m/.test(document.querySelector('#gpsTxt').textContent) && /3×/.test(document.querySelector('#gpsTxt').textContent)", timeout=5000)
    page.screenshot(path=f'{OUT}/21_gps.png')
    page.click('#gpsGo'); page.click('.modal:last-child .btn.pri:has-text("Vytvoriť")'); page.wait_for_timeout(300)
    gps = page.evaluate('WTapp.survey.gps')
    check('GPS: uložená najpresnejšia poloha k stanici 1', gps and gps['acc'] == 6 and gps['lat'] == 49.08123 and gps['st'] == '1' and page.evaluate('WTapp.survey.name') == 'Vchod GPS', gps)
    for k in range(3): page.evaluate('WTapp.onMeasurement({ d: 12, a: 200, i: -35 })')
    live = json.loads(page.evaluate("localStorage.getItem('webtopo.live')"))
    lg = [x for x in live['surveys'] if x['id'] == live['current']][0]['gps']
    check('GPS ide Lochu (výška nad morom)', lg and lg['lat'] == 49.08123 and abs(lg['h'] - 735.4) < 1e-6 and lg['acc'] == 6 and lg['st'] == '1', lg)
    th = page.evaluate('WT.toTherion(WTapp.survey)')
    check('GPS v .th: poznámka a fix v cs long-lat', '# GPS stanice 1 (telefón, WGS 84): 49.081230° s. š., 19.601230° v. d., 735.4 m n. m.' in th and '  cs long-lat\n  fix 1 19.60123 49.08123 735.4' in th, [l for l in th.splitlines() if 'GPS' in l or 'fix' in l or 'cs' in l])
    page.click('#btnMenu'); page.click('.sheet .btn:text-is("Vlastnosti merania")')
    check('Vlastnosti merania ukazujú GPS', '±6 m' in page.inner_text('#gpsTxt'), page.inner_text('#gpsTxt'))
    fx = page.evaluate("['#fxCs', '#fxSt', '#fxX', '#fxY', '#fxZ', '#fxXt'].map(k => { const e = document.querySelector(k); return e.value != null && e.tagName !== 'SPAN' ? e.value : e.textContent; })")
    check('GPS v tabuľke fixu (WGS 84)', fx == ['long-lat', '1', '19.60123', '49.08123', '735.4', 'Zem. dĺžka [°]'] and page.evaluate("document.querySelector('#fxBox').open"), fx)
    # šírky polí: nič nepresahuje svoj stĺpec ani okno, stĺpce rovnako široké
    lay = page.evaluate('''(() => { const sh = document.querySelector('.modal:last-child .sheet').getBoundingClientRect(), bad = [];
      for (const i of document.querySelectorAll('.modal:last-child .sh-b input, .modal:last-child .sh-b select, .modal:last-child .sh-b textarea')) {
        const r = i.getBoundingClientRect(), l = (i.closest('label') || i.parentElement).getBoundingClientRect();
        if (r.right > l.right + 0.5 || r.left < l.left - 0.5 || r.right > sh.right) bad.push(i.id); }
      for (const g of document.querySelectorAll('.modal:last-child .grid2')) { const w = [...g.children].map(c => Math.round(c.getBoundingClientRect().width)); if (Math.max(...w) - Math.min(...w) > 1) bad.push('grid ' + w); }
      return bad; })()''')
    check('Vlastnosti merania: polia sa neprekrývajú', lay == [], lay)
    check('dátum je obyčajné textové pole', page.evaluate("document.querySelector('#pDate').type") == 'text' and abs(page.evaluate("document.querySelector('#pDate').getBoundingClientRect().height - document.querySelector('#pName').getBoundingClientRect().height")) < 0.5,
          page.evaluate("['#pDate', '#pName'].map(k => document.querySelector(k).getBoundingClientRect().height)"))
    d0 = page.evaluate('WTapp.survey.date')
    page.fill('#pDate', '31.11.2026'); page.click('.modal:last-child .btn.pri:has-text("Uložiť")'); page.wait_for_timeout(200)
    check('neplatný dátum sa neuloží', page.locator('.modal').count() >= 1 and page.evaluate('WTapp.survey.date') == d0)
    page.fill('#pDate', '1. 12. 2026')
    page.click('#gpsDel')
    check('zmazanie GPS vymaže aj fix z GPS', page.evaluate("document.querySelector('#fxSt').value") == '')
    page.click('.modal:last-child .btn.pri:has-text("Uložiť")'); page.wait_for_timeout(200)
    check('GPS sa dá zmazať', page.evaluate('WTapp.survey.gps') is None and page.evaluate('WTapp.survey.fix') is None)
    check('dátum 1. 12. 2026 uložený ako 2026-12-01', page.evaluate('WTapp.survey.date') == '2026-12-01', page.evaluate('WTapp.survey.date'))
    page.click('#btnMenu'); page.click('.sheet .btn:text-is("Nastavenia")'); page.wait_for_timeout(200)
    cw = page.evaluate("[...document.querySelectorAll('.modal:last-child input[type=checkbox]')].map(e => Math.round(e.getBoundingClientRect().width))")
    check('Nastavenia: zaškrtávacie polia sa nezmenšia ani pri dlhom texte', cw and min(cw) >= 20, cw)
    page.click('.modal:last-child .sheet .x')
    page.click('#btnMenu')
    mh = page.evaluate("[...document.querySelectorAll('.modal:last-child .sh-f .btn')].map(b => b.getBoundingClientRect().height)")
    check('menu: riadky nižšie (36 px namiesto 44)', max(mh) <= 36.5 and min(mh) >= 35.5, mh)
    page.set_viewport_size({'width': 412, 'height': 380}); page.evaluate('WTapp.orient()'); page.wait_for_timeout(200)
    sc = page.evaluate('''(() => { const f = document.querySelector('.modal:last-child .sh-f'), s = f.closest('.sheet').getBoundingClientRect(), last = [...f.querySelectorAll('.btn')].pop();
      f.scrollTop = f.scrollHeight; const r = last.getBoundingClientRect();
      const b = f.closest('.sheet').querySelector('.sh-b');
      return { body: b.scrollHeight <= b.clientHeight + 1, scrolls: f.scrollHeight > f.clientHeight, fits: s.top >= 0 && s.bottom <= innerHeight + 1, lastVisible: r.bottom <= s.bottom + 1 && r.top >= f.getBoundingClientRect().top - 1 }; })()''')
    check('menu sa na nízkom displeji roluje a posledné tlačidlo sa dá zobraziť', sc['scrolls'] and sc['fits'] and sc['lastVisible'] and sc['body'], sc)
    page.set_viewport_size({'width': 412, 'height': 860}); page.wait_for_timeout(200)
    mb = page.evaluate("[...document.querySelectorAll('.modal:last-child .sh-f .btn')].map(b => b.textContent.trim())")
    check('menu: tlačidlá bez troch bodiek, O programe', not any('…' in x for x in mb) and 'O programe' in mb and 'Ako to funguje' not in mb, mb)
    page.click('.modal:last-child .btn:text-is("O programe")'); page.wait_for_timeout(150)
    hp = [l.strip() for l in page.inner_text('.modal:last-child .sh-b').split('\n') if l.strip()]
    check('O programe začína copyrightom', page.inner_text('.modal:last-child .sh-h b') == 'O programe' and hp[:2] == ['© 2026 Pavel Herich', 'Slovak Caves Administration / Slovak Speleological Society'], hp[:3])
    page.click('.modal:last-child .btn.pri')
    check('dvojité ťuknutie nezväčší stránku (touch-action)', page.evaluate("[document.documentElement, document.querySelector('#tools'), document.querySelector('#tabs button')].every(e => getComputedStyle(e).touchAction === 'manipulation')"))
    # --- Cavway X1 (Web Bluetooth, NUS, 64-bajtové pakety ako v TopoDroide) ---
    page.evaluate("__bleDev.name = 'CavwayX1-0042'")
    page.click('#devPill'); page.check('input[name=dt][value=cavway]'); page.click('.sheet .btn.pri:has-text("Pripojiť")')
    page.wait_for_function("WTapp.dev && WTapp.dev.type === 'cavway' && WTapp.dev.state === 'on'", timeout=5000); page.click('.sheet .x')
    check('Cavway: pripojený cez NUS s protokolom cavway', page.evaluate('WTapp.dev.proto') == 'cavway')
    page.evaluate('''window.__cw = (d, a, i, time, flags) => { const v = new Array(64).fill(0), mm = Math.round(d * 1000), u = x => Math.round(x * 65536 / 360) & 0xffff;
      v[0] = 1; v[1] = flags; v[2] = (mm >> 16) & 0xff; v[3] = mm & 0xff; v[4] = (mm >> 8) & 0xff;
      [[5, u(a)], [7, (Math.round(i * 65536 / 360) + 65536) & 0xffff]].forEach(([k, x]) => { v[k] = x & 0xff; v[k + 1] = x >> 8; });
      [17, 18, 19, 20].forEach((k, j) => { v[k] = (time >>> (8 * j)) & 0xff; }); v[45] = 0xff; return v; }''')
    n0, w0 = page.evaluate('WTapp.survey.shots.length'), len(page.evaluate('__ble.rx.writes'))
    for k in range(3):
        page.evaluate(f'__ble.tx.notify(__cw(12.345, 123.45, -12.5, {1764528000 + k}, 0xfe))')
        if k == 1: page.evaluate(f'__ble.tx.notify(__cw(12.345, 123.45, -12.5, {1764528000 + k}, 0xfe))')  # opakovaný paket
        page.wait_for_timeout(80)
    page.wait_for_timeout(200)
    sh = page.evaluate('WTapp.survey.shots.slice(-1)[0]')
    acks = [w[6] for w in page.evaluate('__ble.rx.writes')[w0:] if w[:5] == [0x64, 0x61, 0x74, 0x61, 0x3a] and w[5] == 1]
    check('Cavway: 3 zhodné zámery = ťah, hodnoty ako v TopoDroide', page.evaluate('WTapp.survey.shots.length') == n0 + 1 and sh['to'] and abs(sh['d'] - 12.345) < 1e-6 and abs(sh['a'] - 123.45) < 0.01 and abs(sh['i'] + 12.5) < 0.01, sh)
    check('Cavway: potvrdenie [1] | 0x55 v rámci data:, opakovaný paket bez potvrdenia', acks == [0xff, 0xff, 0xff], acks)
    n1 = page.evaluate('WTapp.survey.shots.length')
    for k in range(3):
        page.evaluate(f'__ble.tx.notify(__cw(1.5, {40 + k * 0.1}, 0, {1764528100 + k}, {0x9e if k == 0 else 0x3e}))'); page.wait_for_timeout(80)
    page.wait_for_timeout(200)
    sc = page.evaluate('WTapp.survey.shots.slice(-3)')
    check('Cavway: sken profilu = 3 bočné zámery, nie ťah', page.evaluate('WTapp.survey.shots.length') == n1 + 3 and all(x.get('scan') and not x['to'] for x in sc), [(x.get('scan'), x['to']) for x in sc])
    # --- BRIC4 (Web Bluetooth): meranie → metadáta → chyby ako v TopoDroide ---
    page.evaluate('''(() => {
      class C extends EventTarget { constructor(u, p) { super(); this.uuid = u; this.properties = p; this.writes = []; }
        async startNotifications() { return this; } async writeValueWithResponse(d) { this.writes.push(Array.from(new Uint8Array(d.buffer || d))); }
        notify(b) { const u = new Uint8Array(b); this.value = new DataView(u.buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); } }
      const id = n => '0000' + n + '-0000-1000-8000-00805f9b34fb', ni = { notify: true, indicate: true, read: true };
      window.__bric = { prim: new C(id('58d1'), ni), meta: new C(id('58d2'), ni), err: new C(id('58d3'), ni), ctrl: new C(id('58e1'), { write: true }) };
      const svcs = { [id('58d0')]: { [id('58d1')]: __bric.prim, [id('58d2')]: __bric.meta, [id('58d3')]: __bric.err }, [id('58e0')]: { [id('58e1')]: __bric.ctrl } };
      __bleDev.name = 'BRIC4_0123';
      __bleDev.gatt = { connected: false, async connect() { this.connected = true; return { async getPrimaryService(u) { if (!svcs[u]) throw new DOMException('no', 'NotFoundError'); return { uuid: u,
        async getCharacteristic(c) { if (!svcs[u][c]) throw new DOMException('no', 'NotFoundError'); return svcs[u][c]; }, async getCharacteristics() { return Object.values(svcs[u]); } }; } }; }, disconnect() { this.connected = false; } };
      window.__bp = (d, a, i, cs) => { const b = new ArrayBuffer(20), v = new DataView(b); v.setUint16(0, 2026, true); v.setUint8(2, 12); v.setUint8(3, 6); v.setUint8(4, 11); v.setUint8(5, 5); v.setUint8(6, 7); v.setUint8(7, cs);
        v.setFloat32(8, d, true); v.setFloat32(12, a, true); v.setFloat32(16, i, true); return Array.from(new Uint8Array(b)); };
      window.__bm = idx => { const b = new ArrayBuffer(20), v = new DataView(b); v.setUint32(0, idx, true); return Array.from(new Uint8Array(b)); };
      window.__be = (c1, c2) => { const b = new Array(20).fill(0); b[0] = c1; b[9] = c2; return b; };
    })()''')
    page.click('#devPill'); page.check('input[name=dt][value=bric]'); page.click('.sheet .btn.pri:has-text("Pripojiť")')
    page.wait_for_function("WTapp.dev && WTapp.dev.type === 'bric' && WTapp.dev.state === 'on'", timeout=5000)
    blog = page.evaluate("document.querySelector('#devLog').textContent"); page.click('.sheet .x')
    check('BRIC: pripojený, vlastnosti charakteristík v denníku, chýbajúci „posledný čas“ spojenie nezhodí',
          page.evaluate('WTapp.dev.proto') == 'bric' and 'BRIC meranie [read notify indicate]' in blog and 'BRIC posledný čas:' in blog, blog[-400:])
    n0 = page.evaluate('WTapp.survey.shots.length')
    page.evaluate('__bric.prim.notify(__bp(7.25, 211.5, -4.5, 1)); __bric.meta.notify(__bm(41)); __bric.err.notify(__be(0, 0))'); page.wait_for_timeout(100)
    page.evaluate('__bric.prim.notify(__bp(7.25, 211.5, -4.5, 1))'); page.wait_for_timeout(100)   # to isté meranie znova
    s1 = page.evaluate('WTapp.survey.shots.slice(-1)[0]')
    check('BRIC: meranie + metadáta + chyby = zámer, opakované meranie sa ignoruje', page.evaluate('WTapp.survey.shots.length') == n0 + 1 and abs(s1['d'] - 7.25) < 1e-5 and abs(s1['a'] - 211.5) < 1e-4 and abs(s1['i'] + 4.5) < 1e-5, s1)
    page.evaluate('__bric.prim.notify(__bp(3.5, 10, 2, 2)); __bric.meta.notify(__bm(42)); __bric.err.notify(__be(5, 0))'); page.wait_for_timeout(100)
    check('BRIC: zámer s varovaním prístroja sa zapíše a ohlási', page.evaluate('WTapp.survey.shots.length') == n0 + 2 and 'nesúlad akcelerometrov' in page.inner_text('#toast'), page.inner_text('#toast'))
    page.evaluate('__bric.prim.notify(__bp(0, 0, 0, 3)); __bric.meta.notify(__bm(43)); __bric.err.notify(__be(8, 0))'); page.wait_for_timeout(100)
    page.evaluate('__bric.prim.notify(__bp(2.75, 95, 1, 4))'); page.wait_for_timeout(300)
    n_mid = page.evaluate('WTapp.survey.shots.length')
    page.wait_for_timeout(1500)
    check('BRIC: nulová dĺžka vynechaná; bez chýb sa zámer zapíše po 1,5 s', n_mid == n0 + 2 and page.evaluate('WTapp.survey.shots.length') == n0 + 3 and abs(page.evaluate('WTapp.survey.shots.slice(-1)[0].d') - 2.75) < 1e-5, (n_mid, page.evaluate('WTapp.survey.shots.length') - n0))
    page.evaluate("WTapp.dev.command('shot')"); page.wait_for_timeout(100)
    check('BRIC: meranie z mobilu pošle príkaz shot', page.evaluate('__bric.ctrl.writes.slice(-1)[0]') == list(b'shot'), page.evaluate('__bric.ctrl.writes'))
    # --- spojenia meraní: napojenie, ďalšie spojenie (slučka), 3D, export ---
    page.click('#tabs [data-v=vData]')
    base = page.evaluate('({ id: WTapp.survey.id, name: WTapp.survey.name, cur: WTapp.survey.cur, st: [...WTapp.geo.pos.keys()] })')
    page.click('#btnMenu'); page.click('.sheet .btn:text-is("Merania")'); page.click('.sheet .btn:has-text("Nové meranie")')
    page.wait_for_selector('#atSv'); page.fill('#nName', 'Bočná vetva')
    check('napojenie: bez výberu nenapojené, bez poľa stanice', page.evaluate("document.querySelector('#atSv').value") == '' and page.locator('#atSt').is_hidden())
    page.select_option('#atSv', base['id'])
    check('napojenie: po výbere merania jeho stanice, predvolene posledná', page.evaluate("document.querySelector('#atSt').value") == base['cur'] and page.locator('#atSt').is_visible()
          and page.evaluate("[...document.querySelectorAll('#atSt option')].map(o => o.value)") == base['st'])
    page.select_option('#atSt', base['st'][1])
    page.click('.modal:last-child .btn.pri:has-text("Vytvoriť")'); page.wait_for_function("WTapp.survey.name === 'Bočná vetva'")
    check('nové meranie napojené na stanicu iného merania', page.evaluate('WTapp.survey.attach') == 'webtopo:' + base['id'] + ':' + base['st'][1], page.evaluate('WTapp.survey.attach'))
    for d, a, i in ((6, 250, 5), (4, 200, -3)):
        for k in range(3): page.evaluate(f'WTapp.onMeasurement({{ d: {d}, a: {a}, i: {i} }})')
    page.click('#tabs [data-v=v3D]'); page.wait_for_timeout(600)
    d3 = page.evaluate('''(() => { const d = WTapp.view3d().data(), l = d.cn.links[0];
      return { shown: d.shown, n: d.cn.members.length, oLegs: d.oLegs.length, links: d.cn.links.length, gap: Math.hypot(l.A[0] - l.B[0], l.A[1] - l.B[1], l.A[2] - l.B[2]), start: d.st.find(s => s[0] === WTapp.survey.start)[1] }; })()''')
    check('3D: aj spojené meranie, napojená stanica na tom istom mieste', d3['shown'] and d3['n'] == 2 and d3['oLegs'] > 0 and d3['links'] == 1 and d3['gap'] < 1e-9 and d3['start'] == [0, 0, 0], d3)
    check('3D: prepínač spojených meraní', page.is_visible('#v3Links') and page.inner_text('#v3Links') == '✓ 1 spojené meranie', page.inner_text('#v3Links'))
    page.screenshot(path=f'{OUT}/21_3d_spojene.png')
    page.click('#v3Links'); page.wait_for_timeout(150)
    check('3D: len toto meranie', not page.evaluate('WTapp.view3d().data().shown') and 'off' in page.get_attribute('#v3Links', 'class') and page.inner_text('#v3Links') == '1 spojené meranie')
    page.click('#v3Links'); page.wait_for_timeout(150)
    # ďalšie spojenie: posledná stanica vetvy = prvá stanica hlavného merania
    page.click('#tabs [data-v=vData]'); page.click('#btnMenu'); page.click('.sheet .btn:text-is("Vlastnosti merania")'); page.wait_for_selector('#atSv')
    check('Vlastnosti: napojenie predvyplnené', page.evaluate("[document.querySelector('#atSv').value, document.querySelector('#atSt').value]") == [base['id'], base['st'][1]])
    page.click('#lkBox summary'); page.click('#lkAdd')
    page.select_option('.lkrow .lkA', '3'); page.select_option('.lkrow .lkS', base['id']); page.select_option('.lkrow .lkT', base['st'][0])
    lay = page.evaluate('''(() => { const r = document.querySelector('.lkrow').getBoundingClientRect(), s = document.querySelector('.modal:last-child .sheet').getBoundingClientRect(); return r.right <= s.right && r.left >= s.left; })()''')
    check('riadok spojenia sa zmestí do okna', lay)
    page.click('.modal:last-child .btn.pri:has-text("Uložiť")'); page.wait_for_timeout(200)
    check('ďalšie spojenie uložené', page.evaluate('WTapp.survey.links') == [{'st': '3', 'ref': 'webtopo:' + base['id'] + ':' + base['st'][0]}], page.evaluate('WTapp.survey.links'))
    page.click('#tabs [data-v=v3D]'); page.wait_for_timeout(500)
    cl = page.evaluate('WTapp.view3d().data().cn.closures.map(c => [c.as, c.bs, c.len])')
    check('3D: uzáver slučky', len(cl) == 1 and cl[0][0] == '3' and cl[0][1] == base['st'][0] and cl[0][2] > 0.01, cl)
    page.screenshot(path=f'{OUT}/22_3d_uzaver.png')
    # premenovanie stanice v hlavnom meraní opraví spojenie vo vetve
    # export spojených meraní
    page.click('#tabs [data-v=vData]'); page.click('#btnMenu'); page.click('.sheet .btn:text-is("Export")'); page.wait_for_selector('.exrow')
    check('export: spojené merania', page.locator('.exrow:has-text("Balík spojených meraní")').count() == 1 and page.locator('.exrow:has-text("Therion – spojené merania")').count() == 1)
    with page.expect_download() as dl:
        page.click('.exrow:has-text("Balík spojených meraní") button[data-m=dl]')
    zl = zipfile.ZipFile(dl.value.path()); nl = zl.namelist(); fn = dl.value.suggested_filename
    root = fn[:-4]
    main = zl.read(root + '_hlavny.th').decode('utf-8')
    check('balík spojených meraní: priečinky, equate, hlavný súbor a thconfig', fn == 'Bocna_vetva_spojene.zip' and root + '.thconfig' in nl and 'Bocna_vetva/Bocna_vetva_hlavny.th' in nl
          and '    equate 1@Bocna_vetva ' + base['st'][1] + '@' in main and '    equate 3@Bocna_vetva ' + base['st'][0] + '@' in main, (fn, nl[:4], main))
    with page.expect_download() as dl:
        page.click('.exrow:has-text("Therion – spojené merania") button[data-m=dl]')
    th = open(dl.value.path(), encoding='utf-8').read()
    check('jeden .th spojených meraní', dl.value.suggested_filename == 'Bocna_vetva_spojene.th' and th.count('  survey ') == 2 and th.count('equate ') == 2, th[:300])
    page.click('.modal:last-child .sheet .x')
    # --- import z TopoDroidu: archív .zip (survey.sql + .tdr) a samostatný .tdr ---
    import struct, zipfile
    def tdr(name, typ, stations, lines, points=()):
        b = bytearray(); utf = lambda s: b.extend(struct.pack('>H', len(s.encode())) + s.encode())
        b += b'V' + struct.pack('>i', 604098) + b'S'; utf(name); b += struct.pack('>i', typ); utf('user,'); utf('user,wall,'); utf('user,')
        b += b'I' + struct.pack('>4fi', -500, -500, 500, 500, 0) + b'N' + struct.pack('>i', 0)
        for th, pts in lines:
            b += b'L'; utf(th); utf(''); b += bytes([0, 0]) + struct.pack('>5i', 0, -1, 1, 0, 0); utf('')
            b += struct.pack('>i', len(pts))
            for x, y in pts: b += struct.pack('>2f', x, y) + b'\x00'
        for th, x, y in points: b += b'P' + struct.pack('>2f', x, y); utf(th); utf(''); b += struct.pack('>f3i', 0, 0, 1, 0); utf(''); utf('')
        b += b'FD' + struct.pack('>5f', 0, 0, 0, 0, 0); utf(stations[0][0]); utf(''); utf(''); utf('')
        for nm, x, y in stations: b += b'X' + struct.pack('>2f', x, y); utf(nm); b += struct.pack('>3i', 1, 0, -1)
        return bytes(b + b'E')
    sql = ['INSERT into surveys values( 1, "Z TopoDroidu", "2026.11.30", "Pavel Herich", 0.0000, "", "1", 0, 0, 1, 1764000000 0 );']
    rows = [(1, '1', '2', 10, 90, 0, 0), (2, '', '', 10.02, 90.3, 0.1, 1), (3, '', '', 9.99, 89.8, 0, 1), (4, '2', '', 2, 0, 5, 0), (5, '2', '3', 6, 180, -10, 0), (6, '3', '', 1.5, 90, 0, 0)]
    sql += ['INSERT into shots values( 1, %d, "%s", "%s", %.3f, %.2f, %.2f, 0.00, 1.00, 1.00, 60.00, 1, 0, %d, 0, "", 0, 0, 0, 0.00, "", 0, 0, 0, 0, 0, 0, 0, 0 );' % (r[0], r[1], r[2], r[3], r[4], r[5], r[6]) for r in rows]
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200)
    zp = f'{OUT}/topodroid_test.zip'
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('manifest', '6.3.63 603063\n60\nZ TopoDroidu\n2026.12.06\n'); z.writestr('survey.sql', '\n'.join(sql) + '\n')
        z.writestr('Z TopoDroidu-1p.tdr', tdr('Z TopoDroidu-1p', 1, [('1', 100, 120), ('2', 300, 120), ('3', 300, 240)], [('wall', [(90, 100), (300, 100), (320, 240)]), ('wall', [(90, 140), (280, 140), (280, 240)])], [('sand', 200, 120)]))
        z.writestr('Z TopoDroidu-1s.tdr', tdr('Z TopoDroidu-1s', 2, [('1', 100, 120), ('2', 300, 120)], [('wall', [(100, 100), (300, 100)])]))
    page.click('#btnMenu')
    with page.expect_file_chooser() as fc:
        page.click('.sheet .btn:has-text("Import")')
    fc.value.set_files(zp)
    page.wait_for_function("WTapp.survey.name === 'Z TopoDroidu'", timeout=5000)
    tdi = page.evaluate('(() => { const s = WTapp.survey; return [s.shots.length, s.shots.filter(x => x.to).length, (s.shots[0].raw || []).length, s.sketch.plan.length, s.sketch.elev.length]; })()')
    check('import TopoDroid .zip: ťah z 3 zámerov, zámery, pôdorys aj rez', tdi == [4, 2, 3, 3, 1] and 'TopoDroid: 2 ťahov' in page.inner_text('#toast'), (tdi, page.inner_text('#toast')))
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/26_import_topodroid.png')
    tp = f'{OUT}/samostatny.tdr'
    open(tp, 'wb').write(tdr('x-2p', 1, [('3', 300, 240)], [('wall', [(300, 240), (340, 260)])]))
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(200)
    page.click('#btnMenu')
    with page.expect_file_chooser() as fc:
        page.click('.sheet .btn:has-text("Import")')
    fc.value.set_files(tp); page.wait_for_timeout(300)
    n2 = page.evaluate('WTapp.survey.sketch.plan.length'); an = page.evaluate('WTapp.survey.sketch.plan.slice(-1)[0].anc')
    page.click('#vPlan .skU'); page.wait_for_timeout(150)
    check('samostatný .tdr do otvoreného merania (ukotvený k stanici 3), krok späť ho odstráni', n2 == 4 and an == '3' and page.evaluate('WTapp.survey.sketch.plan.length') == 3, (n2, an, page.evaluate('WTapp.survey.sketch.plan.length')))
    # --- poznámky a fotky: dlhé podržanie na ploche, nástroj foto+, bod; export do Therionu a späť ---
    from PIL import Image
    import math, itertools
    jp1, jp2 = f'{OUT}/foto_a.jpg', f'{OUT}/foto_b.jpg'
    Image.new('RGB', (64, 48), (200, 120, 40)).save(jp1, 'JPEG'); Image.new('RGB', (48, 64), (40, 120, 200)).save(jp2, 'JPEG')
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(300)
    order = page.evaluate("[...document.querySelectorAll('#tools > .tb')].filter(b => b.offsetParent).map(b => b.id || b.dataset.tool)")
    skh_ = page.evaluate("[...document.querySelectorAll('#vPlan .skh button')].map(b => b.className.split(' ')[0])")
    check('ikonky rezu a foto+ hore na ploche vedľa späť a tam, dolný panel bez nich', order == ['tPen', 'pan', 'erase', 'tZin', 'tZout', 'tCenter', 'tFit'] and skh_ == ['skU', 'skR', 'skX', 'skN'], (order, skh_))
    cs_ = page.evaluate("(() => { const s = getComputedStyle(document.querySelector('#cvPlan')); return [s.webkitTouchCallout, s.userSelect || s.webkitUserSelect]; })()")
    check('náčrt: natívne podržanie vypnuté', cs_[1] == 'none' and cs_[0] in ('none', None, ''), cs_)
    cvb = page.locator('#cvPlan').bounding_box()
    spos = page.evaluate('''(() => { const v = WTapp.planView(), o = {}; for (const [n, P] of WTapp.geo.pos) o[n] = [v.sx(P.x), v.sy(P.y)]; return o; })()''')
    free = next((x, y) for x, y in itertools.product(range(40, int(cvb['width']) - 40, 20), range(80, int(cvb['height']) - 80, 20)) if all(math.hypot(x - p[0], y - p[1]) > 70 for p in spos.values()))
    page.mouse.move(cvb['x'] + free[0], cvb['y'] + free[1]); page.mouse.down(); page.wait_for_timeout(750); page.mouse.up(); page.wait_for_timeout(200)
    check('dlhé podržanie na ploche otvorí poznámku a foto', page.locator('.modal:last-child .sh-h b').inner_text() == 'Poznámka a foto', page.locator('.modal:last-child .sh-h').inner_text())
    page.fill('#nText', 'sintre\nprievan')
    with page.expect_file_chooser() as fc:
        page.click('#nGal')
    fc.value.set_files(jp1); page.wait_for_timeout(300)
    check('fotka z galérie: náhľad v okne', page.locator('#nPh .ph').count() == 1 and page.evaluate("document.querySelector('#nPh img').src.startsWith('blob:')"))
    page.click('.modal:last-child .btn.pri:has-text("Uložiť")'); page.wait_for_timeout(300)
    nt = page.evaluate('WTapp.survey.notes.map(n => [n.proj, n.text, n.photos.length, !!n.anc])')
    check('poznámka na mieste v pôdoryse, ukotvená k stanici', nt == [['plan', 'sintre\nprievan', 1, True]], nt)
    page.screenshot(path=f'{OUT}/27_poznamka_v_nacrte.png')
    ic = page.evaluate('''(() => { const v = WTapp.planView(), n = WTapp.survey.notes[0], s0 = v.v.s, st = { st: '2', proj: undefined }, r = [];
      for (const s of [10, 100]) { v.v.s = s; r.push(v.noteSize(n), v.noteSize(st)); }
      v.v.s = s0; const c = v.ctx, f = c.fillText, rr = c.roundRect, txt = []; let frames = 0;
      c.fillText = function (s, ...a) { txt.push(String(s)); return f.call(this, s, ...a); }; c.roundRect = function (...a) { frames++; return rr.apply(this, a); };
      v.render(); c.fillText = f; c.roundRect = rr; return [r, txt.filter(x => x.startsWith('sintre')), frames]; })()''')
    check('ikonka bez rámika, najviac 1 m (pri bode 0,7 m), popis len 10 znakov', ic[0] == [10, 7, 22, 15] and ic[1] == ['sintre pri…'] and ic[2] == 0, ic)
    page.mouse.click(cvb['x'] + free[0], cvb['y'] + free[1]); page.wait_for_timeout(400)
    check('ťuk na ikonku otvorí poznámku s fotkou', page.input_value('#nText') == 'sintre\nprievan' and page.evaluate("(document.querySelector('#nPh img') || {}).src || ''").startswith('blob:'))
    page.click('#nPh img'); page.wait_for_timeout(200)
    check('fotka na celú obrazovku', page.is_visible('.phview img')); page.click('.phview'); page.click('.modal:last-child .sheet .x')
    page.click('#vPlan .skN')
    check('foto+: nástroj čaká na ťuk', page.evaluate("document.querySelector('#vPlan .skN').classList.contains('on')"))
    page.mouse.click(cvb['x'] + spos['2'][0], cvb['y'] + spos['2'][1]); page.wait_for_timeout(300)
    check('foto+ a ťuk na bod: poznámka k bodu, nástroj sa vráti', 'k bodu 2' in page.inner_text('.modal:last-child .sh-h') and not page.evaluate("document.querySelector('#vPlan .skN').classList.contains('on')"), page.inner_text('.modal:last-child .sh-h'))
    page.fill('#nText', 'pod balvanom "B"')
    with page.expect_file_chooser() as fc:
        page.click('#nCam')
    check('Odfotiť otvorí fotoaparát (capture)', fc.value.element.get_attribute('capture') == 'environment')
    fc.value.set_files(jp2); page.wait_for_timeout(300)
    page.click('.modal:last-child .btn.pri:has-text("Uložiť")'); page.wait_for_timeout(300)
    page.mouse.click(cvb['x'] + spos['3'][0], cvb['y'] + spos['3'][1]); page.wait_for_timeout(300)
    check('menu bodu: v hlavičke ikonka foto+', page.locator('.modal:last-child .sh-h .nb:not(.xs)').count() == 1)
    page.click('.modal:last-child .sh-h .nb:not(.xs)'); page.wait_for_timeout(200)
    check('ikonka v menu bodu otvorí poznámku k bodu 3', 'k bodu 3' in page.inner_text('.modal:last-child .sh-h'))
    page.click('.modal:last-child .btn:has-text("Zrušiť")')
    pf = page.evaluate('[...WT.photoFiles(WTapp.survey).values()]')
    page.click('#tabs [data-v=vData]'); page.click('#btnMenu'); page.click('.sheet .btn:text-is("Export")'); page.wait_for_selector('.exrow')
    with page.expect_download() as dl:
        page.click('.exrow:has-text("Balík pre Therion") button[data-m=dl]')
    bz = dl.value.path(); zb = zipfile.ZipFile(bz); nl = zb.namelist()
    page.click('.modal:last-child .sheet .x')
    thb = [x for x in nl if x.endswith('.th') and not x.endswith('_hlavny.th')][0]
    th_ = zb.read(thb).decode(); p2 = zb.read([x for x in nl if x.endswith('_p.th2')][0]).decode()
    sz = {x: zb.getinfo(x).file_size for x in nl if x.startswith('_data/')}
    check('export: fotky v _data podľa najbližšieho bodu, popis bodu v .th, miesto v .th2 ako remark + photo',
          sorted(sz) == sorted(pf) and len(pf) == 2 and sorted(sz.values()) == sorted([os.path.getsize(jp1), os.path.getsize(jp2)])
          and 'station 2 "pod balvanom ""B"""' in th_ and 'remark -align b -text "sintre<br>prievan"' in p2 and p2.count(' photo -attr foto "_data/') == 1 and 'pod balvanom' not in p2, (nl, pf, th_[-300:], p2[-300:]))
    n_sv0 = page.evaluate('WTapp.survey.id')
    page.click('#btnMenu')
    with page.expect_file_chooser() as fc:
        page.click('.sheet .btn:has-text("Import")')
    fc.value.set_files(bz); page.wait_for_timeout(1200)
    imn = page.evaluate('WTapp.survey.notes.map(n => [n.st || n.proj, n.text, n.photos.length])')
    check('import balíka: nové meranie aj s poznámkami a fotkami', page.evaluate('WTapp.survey.id') != n_sv0 and sorted(imn) == sorted([['plan', 'sintre\nprievan', 1], ['2', 'pod balvanom "B"', 1]]) and 'fotky' in page.inner_text('#toast'), (imn, page.inner_text('#toast')))
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(300)
    page.mouse.click(cvb['x'] + free[0], cvb['y'] + free[1]); page.wait_for_timeout(400)
    check('importovaná fotka sa načíta z úložiska', page.evaluate("(document.querySelector('#nPh img') || {}).src || ''").startswith('blob:') and page.evaluate("document.querySelector('#nPh img').naturalWidth") == 64)
    page.click('.modal:last-child .btn.bad:has-text("Vymazať")'); page.wait_for_timeout(200)
    page.click('.modal:last-child .btn.bad'); page.wait_for_timeout(300)
    check('poznámka sa dá vymazať', page.evaluate('WTapp.survey.notes.length') == 1, page.evaluate('WTapp.survey.notes.length'))
    page.click('#tabs [data-v=vData]')
    # --- priečny rez: tri ťuky v pôdoryse, rez bodu z menu bodu; diktafón v poznámke ---
    page.click('#tabs [data-v=vPlan]'); page.wait_for_timeout(300)
    cvb = page.locator('#cvPlan').bounding_box()
    scr = lambda x, y: page.evaluate(f'(() => {{ const v = WTapp.planView(); return [v.sx({x}), v.sy({y})]; }})()')
    page.evaluate('(() => { const v = WTapp.planView(); v.v.s = 30; v.v.cx = 5; v.v.cy = -2; v.requestRender(); })()'); page.wait_for_timeout(150)
    n_x0 = page.evaluate('(WTapp.survey.sections || []).length')
    page.click('#vPlan .skX')
    check('rez: nástroj čaká na ťuky', page.evaluate("document.querySelector('#vPlan .skX').classList.contains('on')"))
    for (x, y) in ((4, 2.5), (4, -2.5), (4, -4.5)):
        q = scr(x, y); page.mouse.click(cvb['x'] + q[0], cvb['y'] + q[1]); page.wait_for_timeout(150)
    xg = page.evaluate('(() => { const s = WTapp.survey, x = s.sections[s.sections.length - 1]; return [s.sections.length, !!x.cut, WT.sectionGuide(s, WTapp.geo, x)]; })()')
    check('rez cez mapu: tri ťuky, rozsah z vonkajších čiar náčrtu (chodba 2 m), nástroj sa vráti',
          xg[0] == n_x0 + 1 and xg[1] and xg[2]['stn'] is None and [[round(a, 2) for a in m] for m in xg[2]['marks']] == [[-1, 0], [1, 0]]
          and not page.evaluate("document.querySelector('#vPlan .skX').classList.contains('on')"), xg)
    page.screenshot(path=f'{OUT}/28_priecny_rez.png')
    q = scr(10, 0); page.mouse.click(cvb['x'] + q[0], cvb['y'] + q[1]); page.wait_for_timeout(300)
    check('menu bodu: v hlavičke ikonka rezu aj foto+', page.locator('.modal:last-child .sh-h .nb.xs').count() == 1 and page.locator('.modal:last-child .sh-h .nb:not(.xs)').count() == 1)
    page.click('.modal:last-child .sh-h .nb.xs'); page.wait_for_timeout(150)
    q = scr(8, -4.5); page.mouse.click(cvb['x'] + q[0], cvb['y'] + q[1]); page.wait_for_timeout(200)
    xg2 = page.evaluate('(() => { const s = WTapp.survey, x = s.sections[s.sections.length - 1]; return [s.sections.length, x.st, WT.sectionGuide(s, WTapp.geo, x)]; })()')
    check('rez bodu: jeden ťuk na miesto, bod a zámery do 1,5 m', xg2[0] == n_x0 + 2 and xg2[1] == '2' and xg2[2]['stn'] == '2' and len(xg2[2]['marks']) >= 1, xg2)
    q = scr(8, -4.5); page.mouse.click(cvb['x'] + q[0], cvb['y'] + q[1]); page.wait_for_timeout(250)
    nm_ = page.evaluate('WTapp.survey.sections.map(x => WT.sectionName(x))')
    check('mená rezov podľa najbližšieho bodu s písmenom', nm_ == ['1a', '2a'], nm_)
    check('ťuk na rez otvorí jeho menu', page.inner_text('.modal:last-child .sh-h b').startswith('Rez 2a'), page.inner_text('.modal:last-child .sh-h'))
    page.click('.modal:last-child .btn.bad:has-text("Vymazať")'); page.wait_for_timeout(200)
    check('rez sa dá vymazať', page.evaluate('WTapp.survey.sections.length') == n_x0 + 1)
    # diktafón (falošný mikrofón Chromu)
    q = scr(10, 0); page.mouse.click(cvb['x'] + q[0], cvb['y'] + q[1]); page.wait_for_timeout(250)
    page.click('.modal:last-child .sh-h .nb:not(.xs)'); page.wait_for_timeout(200)
    page.click('#nRec'); page.wait_for_timeout(1300)
    check('diktafón nahráva (tlačidlo Stop s časom)', page.inner_text('#nRec').startswith('■ Stop 0:0'), page.inner_text('#nRec'))
    page.click('#nRec'); page.wait_for_timeout(500)
    check('nahrávka v okne s prehrávačom', page.locator('#nAu .au audio').count() == 1 and page.evaluate("document.querySelector('#nAu audio').src.startsWith('blob:')"))
    page.click('.modal:last-child .btn.pri:has-text("Uložiť")'); page.wait_for_timeout(400)
    au = page.evaluate('(() => { const n = WTapp.survey.notes.find(x => x.st === "2"); return [n.audio.length, n.audio[0].type, [...WT.photoFiles(WTapp.survey).values()].filter(f => /\\.(webm|ogg|m4a)$/.test(f)), WT.toTherion(WTapp.survey)]; })()')
    check('nahrávka uložená, do Therionu _data/2_1.webm a komentár v .th', au[0] == 1 and au[1].startswith('audio/') and au[2] == ['_data/2_1.webm'] and '# zvuk 2: _data/2_1.webm' in au[3], au[:3])
    page.mouse.click(cvb['x'] + q[0], cvb['y'] + q[1]); page.wait_for_timeout(250)
    page.click('.modal:last-child .sh-h .nb:not(.xs)'); page.wait_for_timeout(400)
    check('uložená nahrávka sa načíta z úložiska', page.evaluate("(document.querySelector('#nAu audio') || {}).src || ''").startswith('blob:'))
    page.click('.modal:last-child .sheet .x')
    # zoznam meraní: vymazanie otvoreného aj iného merania stačí raz
    page.click('#tabs [data-v=vData]'); page.wait_for_timeout(150)
    def svlist():
        page.click('#btnMenu'); page.click('.sheet .btn:text-is("Merania")'); page.wait_for_timeout(300)
        return page.evaluate("[...document.querySelectorAll('.svrow')].map(r => [r.dataset.id, r.classList.contains('on')])")
    L0 = svlist(); cur0 = [i for i, on in L0 if on][0]
    page.click('.svrow.on [data-a=del]'); page.wait_for_timeout(200); page.click('.modal:last-child .btn.bad:has-text("Vymazať")'); page.wait_for_timeout(600)
    L1 = page.evaluate("[...document.querySelectorAll('.svrow')].map(r => [r.dataset.id, r.classList.contains('on')])")
    db1 = page.evaluate("new Promise(res => { const q = indexedDB.open('webtopo'); q.onsuccess = () => { const r = q.result.transaction('surveys').objectStore('surveys').getAllKeys(); r.onsuccess = () => res(r.result); }; })")
    check('vymazané otvorené meranie zmizne hneď (neuloží sa znova)', len(L1) == len(L0) - 1 and cur0 not in [i for i, _ in L1] and cur0 not in db1 and page.evaluate('WTapp.survey.id') != cur0, (L0, L1, db1))
    oth = [i for i, on in L1 if not on][0]
    page.click('.svrow[data-id="' + oth + '"] [data-a=del]'); page.wait_for_timeout(200); page.click('.modal:last-child .btn.bad:has-text("Vymazať")'); page.wait_for_timeout(600)
    L2 = page.evaluate("[...document.querySelectorAll('.svrow')].map(r => r.dataset.id)")
    check('vymazané iné meranie zmizne hneď', len(L2) == len(L1) - 1 and oth not in L2, (L1, L2))
    page.click('.modal:last-child .sheet .x')
    errs = page.evaluate('window.__errors')
    bad = [c for c in console if c.startswith('error') or c.startswith('pageerror')]
    check('bez chýb v konzole', not errs and not bad, (errs, bad[:5]))
    br.close()
srv.shutdown()
failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)}/{len(results)} OK')
sys.exit(1 if failed else 0)

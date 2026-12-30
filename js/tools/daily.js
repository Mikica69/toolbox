import { h, btn, form, copy, toast, download, dropZone, accepts, working, results, icon, errorText } from '../ui.js'
import { call, base } from '../engine.js'
import { canvasOf } from '../convert.js'
import { detect } from '../formats.js'
import { script, toBlob } from '../pdf.js'

/* ---------- QR ---------- */
async function qr(root, start) {
  const { qrcode, stringToBytes } = await import('../../vendor/qrcode.js')
  qrcode.stringToBytes = s => [...new TextEncoder().encode(s)]
  const o = { what: 'link', link: 'https://', ssid: '', pass: '', enc: 'WPA', name: '', phone: '', mail: '', text: '', color: '#15110f', back: '#ffffff', shape: 'square', safe: 'M', logo: null }, c = h('canvas', { width: 1200, height: 1200, style: { width: '100%', borderRadius: '12px' } }), note = h('p.note')
  const esc = s => s.replace(/([\\;,:"])/g, '\\$1'), content = () => o.what === 'link' ? o.link.trim() : o.what === 'wifi' ? `WIFI:T:${o.enc};S:${esc(o.ssid)};${o.enc === 'nopass' ? '' : `P:${esc(o.pass)};`};` : o.what === 'contact' ? `BEGIN:VCARD\nVERSION:3.0\nN:${esc(o.name)}\nFN:${esc(o.name)}\n${o.phone ? `TEL:${o.phone}\n` : ''}${o.mail ? `EMAIL:${o.mail}\n` : ''}END:VCARD` : o.text
  const code = () => { const q = qrcode(0, o.logo ? 'H' : o.safe); q.addData(content() || ' ', 'Byte'); q.make(); return q }
  const eye = (n, x, y) => x < 7 && y < 7 || x >= n - 7 && y < 7 || x < 7 && y >= n - 7
  function draw() {
    let q; try { q = code(); note.textContent = '' } catch { note.textContent = 'That is too much for one QR code. Make it shorter.'; return }
    const n = q.getModuleCount(), g = c.getContext('2d'), s = 1200 / (n + 8); g.fillStyle = o.back; g.fillRect(0, 0, 1200, 1200); g.fillStyle = o.color
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { const X = (x + 4) * s, Y = (y + 4) * s; if (o.shape === 'square' || eye(n, x, y)) g.fillRect(X - .4, Y - .4, s + .8, s + .8); else { g.beginPath(); g.arc(X + s / 2, Y + s / 2, s * .46, 0, 7); g.fill() } }
    if (o.logo) { const z = 1200 * .2, k = z / Math.max(o.logo.width, o.logo.height); g.fillStyle = o.back; g.fillRect(600 - z * .58, 600 - z * .58, z * 1.16, z * 1.16); g.drawImage(o.logo, 600 - o.logo.width * k / 2, 600 - o.logo.height * k / 2, o.logo.width * k, o.logo.height * k) }
    const lum = v => { const [r, g2, b] = [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)); return r * .3 + g2 * .59 + b * .11 }; if (lum(o.back) - lum(o.color) < 90) note.textContent = 'These colors are too close or upside down. Many phones will not read it.'
  }
  const svg = () => { const q = code(), n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path fill="${o.back}" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="${o.color}" d="${d}"/></svg>` }
  const is = w => v => v.what === w
  root.append(h('.panel.split', h('.stack', form([{ id: 'what', name: 'What it holds', type: 'select', values: [['link', 'A link'], ['wifi', 'Wi-Fi'], ['contact', 'A contact'], ['text', 'Any text']] }, { id: 'link', name: 'Link', type: 'text', wide: true, show: is('link') }, { id: 'ssid', name: 'Network name', type: 'text', show: is('wifi') }, { id: 'pass', name: 'Password', type: 'text', show: v => v.what === 'wifi' && v.enc !== 'nopass' }, { id: 'enc', name: 'Security', type: 'select', values: [['WPA', 'WPA (nearly always)'], ['WEP', 'WEP'], ['nopass', 'None']], show: is('wifi') }, { id: 'name', name: 'Name', type: 'text', show: is('contact') }, { id: 'phone', name: 'Phone', type: 'text', show: is('contact') }, { id: 'mail', name: 'Email', type: 'text', show: is('contact') }, { id: 'text', name: 'Text', type: 'textarea', show: is('text') }, { id: 'color', name: 'Color', type: 'color' }, { id: 'back', name: 'Behind it', type: 'color' }, { id: 'shape', name: 'Shape', type: 'select', values: [['square', 'Squares'], ['dots', 'Dots']] }, { id: 'safe', name: 'Still works when dirty', type: 'select', values: [['L', 'A little'], ['M', 'Normal'], ['Q', 'Good'], ['H', 'Best']] }], o, draw), h('.bar', btn('Put a logo in the middle', async () => { const { pick } = await import('../ui.js'), [f] = await pick({ accept: accepts(['image']) }); if (f) { o.logo = await canvasOf(f, detect(f.name), {}); draw() } }), btn('No logo', () => { o.logo = null; draw() })), note), h('.stack', c, h('.bar', h('button.btn.on', { type: 'button', onclick: async () => download(await toBlob(c), 'qr.png') }, icon('down'), 'PNG'), btn('SVG', () => download(new Blob([svg()], { type: 'image/svg+xml' }), 'qr.svg'), { icon: 'down' })))))
  draw(); return { _test: { o, draw, c } }
}
function scan(root, start) {
  const panel = h('.panel'), out = h('div', { style: { marginTop: '14px' } }); root.append(panel); let stream, on = false
  const stop = () => { on = false; stream?.getTracks().forEach(t => t.stop()); stream = null }
  const show = t => { const url = /^https?:\/\//i.test(t); out.replaceChildren(h('.panel.stack', h('.out', t), h('.bar', h('button.btn.on', { type: 'button', onclick: () => copy(t) }, icon('copy'), 'Copy'), url && h('a.btn', { href: t, target: '_blank', rel: 'noreferrer noopener' }, 'Open the link')))); if (!out.isConnected) root.append(out) }
  async function read(c) { await script('vendor/jsqr.js'); for (const max of [1200, 700, 2400]) { const s = Math.min(1, max / Math.max(c.width, c.height)), d = document.createElement('canvas'); d.width = Math.max(1, c.width * s); d.height = Math.max(1, c.height * s); const g = d.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); g.drawImage(c, 0, 0, d.width, d.height); const im = g.getImageData(0, 0, d.width, d.height), r = window.jsQR(im.data, d.width, d.height); if (r) return new TextDecoder().decode(new Uint8Array(r.binaryData)) || r.data } }
  const zone = () => { panel.replaceChildren(dropZone({ title: 'Drop a picture with a QR code', accept: accepts(['image']), multiple: false, onfiles: file }), h('.bar.end', btn('Use the camera', camera))) }
  async function file([f]) { try { const t = await read(await canvasOf(f, detect(f.name), {})); t ? show(t) : (out.replaceChildren(h('p', { style: { fontWeight: 650 } }, 'No QR code was found in this picture. Try cutting closer to it.')), root.append(out)) } catch (e) { toast(errorText(e)) } }
  async function camera() { try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); const v = h('video', { srcObject: stream, muted: true, playsInline: true }); await v.play(); on = true; panel.replaceChildren(h('.stage', v), h('.bar.end', btn('Stop the camera', () => { stop(); zone() }))); const c = document.createElement('canvas'), loop = async () => { if (!on) return; c.width = v.videoWidth; c.height = v.videoHeight; if (c.width) { c.getContext('2d').drawImage(v, 0, 0); const t = await read(c); if (t && on) { stop(); zone(); return show(t) } } setTimeout(loop, 180) }; loop() } catch (e) { stop(); toast(e.name === 'NotAllowedError' ? 'The browser was not allowed to use the camera' : 'No camera was found') } }
  zone(); if (start.length) file(start); return { files: file, stop }
}

/* ---------- passwords ---------- */
const WORDS = 'river stone apple tiger cloud piano lemon rocket winter candle forest button silver marble pepper window garden orange dragon castle bridge planet yellow copper violin basket feather island magnet noodle puzzle ribbon saddle tunnel velvet walnut zipper anchor bamboo cactus desert engine falcon ginger hammer insect jacket kettle ladder meadow needle oyster pencil rabbit salmon temple umbrella valley wagon almond banana camera dolphin eagle flame glacier harbor iceberg jungle koala lantern mirror nectar ocean parrot quartz raven shadow thunder urchin vulture whale yogurt zebra amber breeze coral dusk ember frost grove hazel ivory jade kite lotus maple north olive pearl quill reef storm tulip vapor willow acorn biscuit cobalt daisy echo fossil goblin helmet indigo jigsaw kernel lizard mango nickel orbit paprika quiver ripple summit tango unicorn vortex waffle xenon yonder zenith badger cinnamon donkey elbow fiddle gadget hiccup igloo jelly karate llama muffin napkin otter pickle radish sandal turnip upbeat vanilla wizard yodel'.split(' ')
const rnd = n => { const m = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= m); return a[0] % n }
function password(root) {
  const o = { how: 'mix', len: 18, big: true, num: true, sym: true, clear: false, words: 5 }, big = h('.huge.pw'), info = h('p.note', { style: { margin: 0 } }), list = h('.stack')
  const one = () => { if (o.how === 'words') return { t: Array.from({ length: o.words }, () => { const w = WORDS[rnd(WORDS.length)]; return w[0].toUpperCase() + w.slice(1) }).join('-') + '-' + rnd(100), bits: Math.log2(WORDS.length) * o.words + Math.log2(100) }; if (o.how === 'pin') return { t: Array.from({ length: Math.min(o.len, 12) }, () => rnd(10)).join(''), bits: Math.log2(10) * Math.min(o.len, 12) }; const cl = s => o.clear ? s.replace(/[Il1O0o|]/g, '') : s, sets = [cl('abcdefghijklmnopqrstuvwxyz'), o.big && cl('ABCDEFGHIJKLMNOPQRSTUVWXYZ'), o.num && cl('0123456789'), o.sym && '!@#$%&*+-=?_'].filter(Boolean), all = sets.join(''); let t; do t = Array.from({ length: o.len }, () => all[rnd(all.length)]).join(''); while (!sets.every(s => [...t].some(c => s.includes(c)))); return { t, bits: Math.log2(all.length) * o.len } }
  const say = b => { const s = 2 ** (b - 1) / 1e11; return s < 60 ? 'seconds' : s < 86400 ? 'hours' : s < 3e7 ? 'days' : s < 3e9 ? 'years' : s < 3e13 ? 'thousands of years' : 'longer than the universe has existed' }
  const draw = () => { const p = one(); big.textContent = p.t; info.textContent = `A fast computer guessing 100 billion times a second would need: ${say(p.bits)}.`; list.replaceChildren(...Array.from({ length: 5 }, () => { const x = one().t; return h('.outrow', { style: { background: 'var(--raise)' } }, h('span.mono', x), btn('Copy', () => copy(x), { sm: true })) })) }
  root.append(h('.panel.stack', big, info, h('.bar', h('button.go', { type: 'button', onclick: () => copy(big.textContent) }, 'Copy'), btn('Another one', draw, { icon: 'turn' })), form([{ id: 'how', name: 'Type', type: 'select', values: [['mix', 'Letters and signs'], ['words', 'Words, easy to say'], ['pin', 'Only numbers']] }, { id: 'len', name: 'Length', type: 'range', min: 4, max: 64, show: v => v.how !== 'words' }, { id: 'words', name: 'Words', type: 'range', min: 3, max: 10, show: v => v.how === 'words' }, { id: 'big', name: 'Big letters', type: 'toggle', show: v => v.how === 'mix' }, { id: 'num', name: 'Numbers', type: 'toggle', show: v => v.how === 'mix' }, { id: 'sym', name: 'Signs like ! and #', type: 'toggle', show: v => v.how === 'mix' }, { id: 'clear', name: 'Nothing that looks alike (l, 1, O, 0)', type: 'toggle', show: v => v.how === 'mix' }], o, draw), h('p.note', { style: { margin: 0 } }, 'Five more:'), list)); draw()
}

/* ---------- units ---------- */
export const units = {
  Length: { mm: ['millimeters', .001], cm: ['centimeters', .01], m: ['meters', 1], km: ['kilometers', 1000], in: ['inches', .0254], ft: ['feet', .3048], yd: ['yards', .9144], mi: ['miles', 1609.344], nmi: ['sea miles', 1852] },
  Weight: { mg: ['milligrams', 1e-6], g: ['grams', .001], kg: ['kilograms', 1], t: ['tonnes', 1000], oz: ['ounces', .028349523125], lb: ['pounds', .45359237], st: ['stones', 6.35029318] },
  Heat: { C: ['Celsius', x => x, x => x], F: ['Fahrenheit', x => (x - 32) / 1.8, x => x * 1.8 + 32], K: ['Kelvin', x => x - 273.15, x => x + 273.15] },
  Area: { m2: ['square meters', 1], a: ['ares', 100], ha: ['hectares', 1e4], km2: ['square kilometers', 1e6], ft2: ['square feet', .09290304], ac: ['acres', 4046.8564224], mi2: ['square miles', 2589988.110336] },
  Volume: { ml: ['milliliters', .001], dl: ['deciliters', .1], l: ['liters', 1], m3: ['cubic meters', 1000], tsp: ['teaspoons (US)', .00492892159375], tbsp: ['tablespoons (US)', .01478676478125], cup: ['cups (US)', .2365882365], pt: ['pints (US)', .473176473], gal: ['gallons (US)', 3.785411784] },
  Speed: { kmh: ['km/h', 1 / 3.6], ms: ['meters a second', 1], mph: ['miles an hour', .44704], kn: ['knots', .514444444444] },
  Data: { b: ['bytes', 1], kb: ['KB (1000)', 1e3], mb: ['MB (1000)', 1e6], gb: ['GB (1000)', 1e9], tb: ['TB (1000)', 1e12], kib: ['KiB (1024)', 1024], mib: ['MiB (1024)', 1048576], gib: ['GiB (1024)', 1073741824], tib: ['TiB (1024)', 1099511627776], mbit: ['megabits', 125000] },
  Time: { ms: ['milliseconds', .001], s: ['seconds', 1], min: ['minutes', 60], h: ['hours', 3600], d: ['days', 86400], w: ['weeks', 604800], mo: ['months (30.44 days)', 2629746], y: ['years', 31556952] },
  Power: { w: ['watts', 1], kw: ['kilowatts', 1000], hp: ['horsepower (metric)', 735.49875], bhp: ['horsepower (UK, US)', 745.699871582] },
  Energy: { j: ['joules', 1], kj: ['kilojoules', 1000], cal: ['food calories (kcal)', 4184], wh: ['watt hours', 3600], kwh: ['kilowatt hours', 3.6e6] },
  Pressure: { pa: ['pascals', 1], bar: ['bar', 1e5], psi: ['psi', 6894.757293168], atm: ['atmospheres', 101325], mmhg: ['mmHg', 133.322387415] }
}
export const turn = (kind, from, to, x) => { const a = units[kind][from], b = units[kind][to]; return typeof a[1] === 'function' ? b[2](a[1](x)) : x * a[1] / b[1] }
const nice = x => !Number.isFinite(x) ? '' : Math.abs(x) >= 1e15 || x && Math.abs(x) < 1e-6 ? x.toExponential(4) : (+x.toPrecision(8)).toLocaleString('en', { maximumFractionDigits: 10 })
function unitTool(root) {
  let kind = 'Length', from = 'm'; const v = h('input', { value: '1', inputMode: 'decimal', style: { fontSize: '40px', fontWeight: 700, padding: '8px 16px' }, 'aria-label': 'Number' }), sel = h('select', { 'aria-label': 'Unit', style: { height: '100%' } }), tabs = h('.seg'), list = h('.unitlist')
  const draw = () => { const x = parseFloat(v.value.replace(/\s/g, '').replace(',', '.')); list.replaceChildren(...Object.entries(units[kind]).filter(([k]) => k !== from).map(([k, u]) => { const r = nice(turn(kind, from, k, x)); return h('button', { type: 'button', onclick: () => copy(r.replace(/,/g, '')), title: 'Copy' }, h('b', r || '0'), h('span', u[0])) })) }
  const set = k => { kind = k; from = { Length: 'm', Weight: 'kg', Heat: 'C', Area: 'm2', Volume: 'l', Speed: 'kmh', Data: 'gb', Time: 'h', Power: 'kw', Energy: 'cal', Pressure: 'bar' }[k]; tabs.replaceChildren(...Object.keys(units).map(n => h('button', { type: 'button', 'aria-pressed': String(n === k), onclick: () => set(n) }, n))); sel.replaceChildren(...Object.entries(units[k]).map(([id, u]) => h('option', { value: id }, u[0]))); sel.value = from; draw() }
  v.oninput = draw; sel.onchange = () => { from = sel.value; draw() }
  root.append(h('.panel.stack', tabs, h('.two', v, sel), list)); set('Length'); v.select()
}

/* ---------- timer ---------- */
function timer(root) {
  let mode = 'down', left = 300, end = 0, began = 0, saved = 0, tick, laps = [], ac
  const big = h('.huge', { style: { fontSize: 'clamp(90px, 20vw, 290px)', textAlign: 'center', lineHeight: .9 } }), bar = h('.bar', { style: { justifyContent: 'center' } }), more = h('.stack'), tabs = h('.seg'), old = document.title
  const f = (s, t) => { const hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = Math.floor(s % 60); return `${hh ? hh + ':' : ''}${hh ? String(m).padStart(2, '0') : m}:${String(x).padStart(2, '0')}${t ? '.' + Math.floor(s * 10 % 10) : ''}` }
  const now = () => mode === 'down' ? end ? Math.max(0, (end - Date.now()) / 1000) : left : (saved + (began ? Date.now() - began : 0)) / 1000
  const show = () => { const s = now(); big.textContent = mode === 'down' ? f(Math.ceil(s)) : f(s, true); if (end || began) document.title = big.textContent + ' | Toolbox'; if (mode === 'down' && end && s <= 0) ring() }
  const beep = () => { ac ??= new AudioContext(); for (let i = 0; i < 3; i++) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .22; o.frequency.value = 880; o.connect(g).connect(ac.destination); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .19); o.start(t); o.stop(t + .2) } }
  let ringing; const quiet = () => { clearInterval(ringing); ringing = 0 }
  const ring = () => { clearInterval(tick); end = 0; left = 0; big.textContent = 'Time!'; document.title = 'Time! | Toolbox'; beep(); ringing = setInterval(beep, 1400); draw() }
  const go = () => { ac ??= new AudioContext(); ac.resume(); if (mode === 'down') { if (left <= 0) return; end = Date.now() + left * 1000 } else began = Date.now(); clearInterval(tick); tick = setInterval(show, 60); draw() }
  const stop = () => { if (mode === 'down') { left = now(); end = 0 } else { saved += Date.now() - began; began = 0 } clearInterval(tick); draw(); show() }
  const put = s => { quiet(); left = s; end = 0; clearInterval(tick); draw(); show() }
  function draw() {
    tabs.replaceChildren(...[['down', 'Countdown'], ['up', 'Stopwatch']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { quiet(); if (end || began) stop(); mode = k; if (k === 'down' && !left) left = 300; draw(); show() } }, n)))
    const running = end || began
    bar.replaceChildren(...(ringing ? [h('button.go', { type: 'button', onclick: () => put(300) }, 'Quiet')] : [h('button.go', { type: 'button', onclick: running ? stop : go }, running ? 'Pause' : 'Start'), mode === 'up' && running ? btn('Lap', () => { laps.unshift(now()); draw() }) : '', mode === 'up' && !running && saved ? btn('Start over', () => { saved = 0; laps = []; draw(); show() }) : ''].filter(Boolean)))
    if (mode === 'up') more.replaceChildren(...laps.map((l, i) => h('.outrow', { style: { background: 'var(--raise)' } }, h('span', `Lap ${laps.length - i}`), h('b', f(l - (laps[i + 1] ?? 0), true)), h('small', f(l, true)))))
    else { const i = h('input', { placeholder: 'Minutes, or 1:30', style: { width: '190px' }, onkeydown: e => { if (e.key === 'Enter') use() } }), use = () => { const p = i.value.trim().replace(',', '.').split(':').map(Number); if (!i.value.trim() || p.some(Number.isNaN)) return toast('Write minutes, or like 1:30'); put(Math.min(359999, p.length === 1 ? p[0] * 60 : p.reduce((a, b) => a * 60 + b, 0))) }; more.replaceChildren(h('.bar', { style: { justifyContent: 'center' } }, [1, 3, 5, 10, 15, 25, 45, 60].map(m => btn(m + ' min', () => put(m * 60), { sm: true })), i, btn('Set', use, { sm: true }))) }
  }
  root.append(h('.panel.stack', h('.bar', { style: { justifyContent: 'center' } }, tabs), big, bar, more)); draw(); show()
  return { stop() { clearInterval(tick); quiet(); document.title = old; ac?.close() } }
}

/* ---------- invoice ---------- */
const L10N = { en: { t: 'Invoice', from: 'From', to: 'Bill to', no: 'Number', date: 'Date', due: 'Due', item: 'Description', q: 'Qty', p: 'Price', s: 'Amount', sub: 'Subtotal', tax: 'Tax', all: 'Total', note: 'Notes' }, sr: { t: 'Faktura', from: 'Od', to: 'Za', no: 'Broj', date: 'Datum', due: 'Platiti do', item: 'Opis', q: 'Količina', p: 'Cena', s: 'Iznos', sub: 'Osnovica', tax: 'PDV', all: 'Ukupno', note: 'Napomena' }, de: { t: 'Rechnung', from: 'Von', to: 'An', no: 'Nummer', date: 'Datum', due: 'Fällig am', item: 'Beschreibung', q: 'Menge', p: 'Preis', s: 'Betrag', sub: 'Zwischensumme', tax: 'MwSt.', all: 'Gesamt', note: 'Hinweis' } }
export function invoiceTypst(o, items, logo) {
  const q = s => '"' + String(s ?? '').replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"', T = L10N[o.lang], money = n => `${n.toLocaleString(o.lang === 'en' ? 'en-US' : 'de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${o.cur}`.trim(), rows = items.filter(i => i.name || +i.price), sub = rows.reduce((s, i) => s + (+i.qty || 0) * (+i.price || 0), 0), tax = sub * (+o.tax || 0) / 100, day = d => d ? d.split('-').reverse().join('.') + '.' : ''
  return `#set page(paper: "a4", margin: 2cm)
#set text(font: "Noto Sans", size: 10pt)
#let soft = luma(110)
#let label(t) = text(size: 8.5pt, fill: soft, t)
#grid(columns: (1fr, auto), align: (left + horizon, right + horizon), text(size: 30pt, weight: "bold", ${q(T.t)}), ${logo ? 'image("logo.png", height: 1.8cm, width: 6cm, fit: "contain")' : '[]'})
#v(0.8cm)
#grid(columns: (1fr, 1fr, auto), column-gutter: 1cm, row-gutter: 5pt,
  label(${q(T.from)}), label(${q(T.to)}), [],
  text(${q(o.from)}), text(${q(o.to)}),
  grid(columns: 2, column-gutter: 12pt, row-gutter: 6pt, label(${q(T.no)}), text(weight: "bold", ${q(o.no)}), label(${q(T.date)}), text(${q(day(o.date))})${o.due ? `, label(${q(T.due)}), text(${q(day(o.due))})` : ''}))
#v(0.9cm)
#table(columns: (1fr, auto, auto, auto), align: (left, right, right, right), stroke: (x, y) => if y == 0 { (bottom: 1pt + black) } else { (bottom: 0.4pt + luma(200)) }, inset: (x: 6pt, y: 8pt),
  table.header(..(${[T.item, T.q, T.p, T.s].map(q).join(', ')}).map(t => text(weight: "bold", size: 9pt, t))),
  ${rows.map(i => [i.name, i.qty, money(+i.price || 0), money((+i.qty || 0) * (+i.price || 0))].map(x => `text(${q(x)})`).join(', ')).join(',\n  ')})
#v(0.3cm)
#align(right, block(breakable: false, grid(columns: 2, column-gutter: 1.2cm, row-gutter: 9pt, align: right, ${+o.tax ? `text(fill: soft, ${q(T.sub)}), text(${q(money(sub))}), text(fill: soft, ${q(`${T.tax} ${o.tax}%`)}), text(${q(money(tax))}), ` : ''}text(size: 14pt, weight: "bold", ${q(T.all)}), text(size: 14pt, weight: "bold", ${q(money(sub + tax))}))))
${o.note.trim() ? `#v(1cm)\n#label(${q(T.note)})\n\n#text(${q(o.note)})` : ''}`
}
function invoice(root) {
  let saved = {}; try { saved = JSON.parse(localStorage.invoice ?? '{}') } catch { }
  const today = new Date().toLocaleDateString('sv'), o = { lang: 'en', from: '', to: '', no: '1', date: today, due: '', cur: 'EUR', tax: 0, note: '', ...saved, date: today }, items = [{ name: '', qty: 1, price: '' }], list = h('.stack', { style: { gap: '8px' } }), total = h('.huge', { style: { fontSize: '54px' } }), place = h('div'); let logo
  const sum = () => { const s = items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0) * (1 + (+o.tax || 0) / 100); total.textContent = `${s.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${o.cur}` }
  const rows = () => { list.replaceChildren(...items.map((it, i) => { const f = (k, p, w, t = 'text') => h('input', { value: it[k], placeholder: p, 'aria-label': p, type: t, step: 'any', style: { flex: w }, oninput: e => { it[k] = e.target.value; sum() } }); return h('.bar', { style: { flexWrap: 'nowrap' } }, f('name', 'What', '4 1 0'), f('qty', 'How many', '1 1 0', 'number'), f('price', 'Price', '1.4 1 0', 'number'), btn('', () => { items.splice(i, 1); if (!items.length) items.push({ name: '', qty: 1, price: '' }); rows() }, { icon: 'x', sm: true, title: 'Take out' })) }), btn('One more line', () => { items.push({ name: '', qty: 1, price: '' }); rows(); list.querySelectorAll('.bar')[items.length - 1].querySelector('input').focus() }, { icon: 'plus', sm: true })); sum() }
  const make = async () => { try { localStorage.invoice = JSON.stringify({ lang: o.lang, from: o.from, cur: o.cur, tax: o.tax, note: o.note, no: o.no.replace(/\d+(?!.*\d)/, n => String(+n + 1).padStart(n.length, '0')) }) } catch { } const r = await working(place, ctx => call('docs', 'typst', { source: invoiceTypst(o, items, logo), media: logo ? { 'logo.png': logo } : {} }, ctx)); if (r) place.replaceChildren(results([{ name: `${L10N[o.lang].t} ${o.no}.pdf`, blob: new Blob([r], { type: 'application/pdf' }) }])) }
  root.append(h('.panel.stack', form([{ id: 'from', name: 'From (your name, address, account)', type: 'textarea', rows: 4 }, { id: 'to', name: 'To (customer)', type: 'textarea', rows: 4 }, { id: 'no', name: 'Invoice number', type: 'text' }, { id: 'date', name: 'Date', type: 'date' }, { id: 'due', name: 'Pay by', type: 'date' }, { id: 'cur', name: 'Money', type: 'text' }, { id: 'tax', name: 'Tax (%)', type: 'number', min: 0 }, { id: 'lang', name: 'Language on the invoice', type: 'select', values: [['en', 'English'], ['sr', 'Serbian'], ['de', 'German']] }], o, sum), h('h2', { style: { margin: '8px 0 0' } }, 'What you sold'), list, form([{ id: 'note', name: 'Notes', type: 'textarea', rows: 2 }], o), h('.bar', h('button.go', { type: 'button', onclick: make }, 'Make the PDF'), btn('Add a logo', async e => { const { pick } = await import('../ui.js'), [f] = await pick({ accept: accepts(['image']) }); if (f) { logo = new Uint8Array(await (await toBlob(await canvasOf(f, detect(f.name), {}))).arrayBuffer()); toast('Logo added') } }), h('span.push'), total), h('p.note', { style: { margin: 0 } }, 'Your details and the next number are remembered on this computer only.'), place)); rows()
}
export default { qr, 'scan-qr': scan, invoice, password, units: unitTool, timer }

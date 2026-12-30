import { h, btn, form, dropZone, accepts, toast, copy, results, working, icon, download, errorText } from '../ui.js'
import { convert, canvasOf, stem, mime, pack } from '../convert.js'
import { call, mb, Cancelled } from '../engine.js'
import { detect, extOf, byId } from '../formats.js'
import { toBlob } from '../pdf.js'

const canvas = (w, h2) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h2)); return c }
const open = (f, ctx) => canvasOf(f, detect(f.name), ctx)
const each = async (files, ctx, fn) => { const out = []; for (const [i, f] of files.entries()) { if (ctx.signal?.aborted) throw new Cancelled(); ctx.say(files.length > 1 ? `Picture ${i + 1} of ${files.length}` : 'Working', files.length > 1 ? i / files.length : undefined); try { out.push(await fn(f, i)) } catch (e) { if (files.length === 1 || e.name === 'Cancelled') throw e; toast(`${f.name}: ${errorText(e)}`) } } return out }
const same = f => { const id = detect(f.name); return byId[id]?.w && !['svg', 'ico', 'cur', 'psd'].includes(id) ? id : 'png' }
export async function save(c, name, to, quality = 92) {
  if (['png', 'jpg', 'webp'].includes(to)) { if (to === 'jpg') { const d = canvas(c.width, c.height), g = d.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); g.drawImage(c, 0, 0); c = d } const b = await toBlob(c, mime(to), quality / 100); if (b.type === mime(to)) return { name: `${name}.${extOf(to)}`, blob: b } }
  return (await convert(new File([await toBlob(c)], name + '.png'), 'png', to, { quality }))[0]
}
const quality = { id: 'quality', name: 'Quality', type: 'range', min: 10, max: 100, def: 78 }
function scaled(c, w, hh) { // halves step by step, which keeps small pictures crisp
  while (c.width / 2 > w && c.height / 2 > hh) { const d = canvas(c.width / 2, c.height / 2); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); c = d }
  const d = canvas(w, hh), g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); return d
}
function stamp(g, w, hh, o) {
  const size = Math.min(w, hh) * o.size / 100; g.save(); g.font = `800 ${size}px Hanken, sans-serif`; g.fillStyle = o.color; g.globalAlpha = o.opacity / 100; g.textBaseline = 'middle'
  const tw = g.measureText(o.text).width, m = size * .7
  if (o.where === 'tile') { g.translate(w / 2, hh / 2); g.rotate(-.5); const r = Math.hypot(w, hh); for (let y = -r, k = 0; y < r; y += size * 3.2, k++) for (let x = -r + (k % 2) * (tw / 2 + size); x < r; x += tw + size * 2) g.fillText(o.text, x, y) }
  else { const x = o.where.includes('left') ? m : o.where.includes('right') ? w - tw - m : (w - tw) / 2, y = o.where.includes('top') ? m + size / 2 : o.where.includes('bottom') ? hh - m - size / 2 : hh / 2; g.fillText(o.text, x, y) }
  g.restore()
}

/* ---------- photo details ---------- */
const TAGS = { 0x10F: 'Camera brand', 0x110: 'Camera', 0x131: 'Program', 0x132: 'Changed on', 0x13B: 'Author', 0x8298: 'Copyright', 0x9003: 'Taken on', 0x829A: 'Shutter', 0x829D: 'Aperture', 0x8827: 'ISO', 0x920A: 'Zoom length', 0xA434: 'Lens', 0xA430: 'Owner', 0xA431: 'Serial number', 0x10E: 'Description' }
export function readExif(b) {
  if (b[0] === 0x45 && b[1] === 0x78) b = b.subarray(6)
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), le = d.getUint16(0) === 0x4949, out = {}, gps = {}, u2 = o => d.getUint16(o, le), u4 = o => d.getUint32(o, le)
  const walk = (at, into, gp) => {
    if (!at || at + 2 > b.length) return
    for (let i = 0, n = u2(at); i < n; i++) {
      const o = at + 2 + i * 12; if (o + 12 > b.length) return
      const tag = u2(o), type = u2(o + 2), count = u4(o + 4), len = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8][type] * count, p = len > 4 ? u4(o + 8) : o + 8
      if (!(len >= 0) || p + len > b.length) continue
      const val = type === 2 ? new TextDecoder().decode(b.subarray(p, p + count)).replace(/\0.*$/s, '').trim() : type === 3 ? u2(p) : type === 4 ? u4(p) : type === 5 || type === 10 ? Array.from({ length: count }, (_, k) => u4(p + k * 8) / (u4(p + k * 8 + 4) || 1)) : null
      if (tag === 0x8769) walk(val, into); else if (tag === 0x8825) walk(val, gps, true); else if (gp) gps[tag] = val; else if (TAGS[tag] && val !== null && val !== '') into[TAGS[tag]] = val; else if (tag === 0x112) out.turn = val
    }
  }
  walk(u4(4), out)
  if (out.Shutter) { const s = out.Shutter[0]; out.Shutter = s < 1 ? `1/${Math.round(1 / s)} s` : `${s} s` }
  if (out.Aperture) out.Aperture = 'f/' + +out.Aperture[0].toFixed(1); if (out['Zoom length']) out['Zoom length'] = +out['Zoom length'][0].toFixed(1) + ' mm'
  for (const k of ['Taken on', 'Changed on']) if (out[k]) out[k] = out[k].replace(/^(\d+):(\d+):(\d+)/, '$3.$2.$1.')
  if (gps[2]?.length === 3 && gps[4]?.length === 3) { const deg = (a, ref) => (a[0] + a[1] / 60 + a[2] / 3600) * (/[SW]/.test(ref) ? -1 : 1); out.place = [deg(gps[2], gps[1]), deg(gps[4], gps[3])] }
  return out
}
export function cleanJpg(b) { // drops the details without touching the picture itself
  const parts = [b.subarray(0, 2)]; let i = 2, turn = 0
  while (i < b.length && b[i] === 0xFF) { const m = b[i + 1]; if (m === 0xDA) { parts.push(b.subarray(i)); break } const n = b[i + 2] * 256 + b[i + 3], seg = b.subarray(i, i + 2 + n); if (m === 0xE1 && seg[4] === 0x45 && seg[5] === 0x78) { try { turn = readExif(seg.subarray(4)).turn ?? 0 } catch { } } if (!(m === 0xE1 || m === 0xED || m === 0xFE || m === 0xEC || m > 0xE2 && m < 0xEE)) parts.push(seg); i += 2 + n }
  if (turn > 1) parts.splice(1, 0, new Uint8Array([0xFF, 0xE1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0])) // keeps it the right way up
  return new Blob(parts, { type: 'image/jpeg' })
}
function cleanPng(b) { const parts = [b.subarray(0, 8)], d = new DataView(b.buffer, b.byteOffset); let i = 8; while (i < b.length) { const n = d.getUint32(i), t = String.fromCharCode(...b.subarray(i + 4, i + 8)); if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(t)) parts.push(b.subarray(i, i + 12 + n)); i += 12 + n } return new Blob(parts, { type: 'image/png' }) }

/* ---------- the picture editor ---------- */
function look(c, a) { // brightness, contrast, color and warmth, all at once
  if (!a.light && !a.contrast && !a.color && !a.warm && !a.gray) return c
  const o = canvas(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0); const im = g.getImageData(0, 0, o.width, o.height), d = im.data, k = (100 + +a.contrast) / 100, l = a.light * 1.3, s = a.gray ? 0 : (100 + +a.color) / 100, w = a.warm * .5
  for (let i = 0; i < d.length; i += 4) { const r = (d[i] - 128) * k + 128 + l + w, q = (d[i + 1] - 128) * k + 128 + l, b = (d[i + 2] - 128) * k + 128 + l - w, y = r * .299 + q * .587 + b * .114; d[i] = y + (r - y) * s; d[i + 1] = y + (q - y) * s; d[i + 2] = y + (b - y) * s }
  g.putImageData(im, 0, 0); return o
}
function editor(root, start) {
  const panel = h('.panel'); root.append(panel)
  let pic, name = 'picture', from = 'png', undo = [], redo = [], tool = 'crop', crop = null, small, k = 1
  const adj = { light: 0, contrast: 0, color: 0, warm: 0, gray: false }, o = { shape: 'free', color: '#ff5a36', width: 8, text: '', size: 8, px: 14, to: 'same' }
  const view = h('canvas', { style: { touchAction: 'none', cursor: 'crosshair' } }), stage = h('.stage', view), side = h('.stack')
  const zone = () => panel.replaceChildren(dropZone({ title: 'Drop a picture here', accept: accepts(['image']), multiple: false, onfiles: load }))
  async function load([f]) { try { panel.replaceChildren(h('p.note', 'Opening')); pic = await open(f, {}); name = stem(f.name); from = same(f); undo = []; redo = []; reset(); build() } catch (e) { zone(); panel.append(h('p.bad', errorText(e))) } }
  const reset = () => Object.assign(adj, { light: 0, contrast: 0, color: 0, warm: 0, gray: false })
  const keep = () => { undo.push(pic); if (undo.length > (pic.width * pic.height > 8e6 ? 6 : 20)) undo.shift(); redo = [] }
  const put = c => { keep(); pic = c; crop = null; fresh() }
  const bake = () => { const c = look(pic, adj); if (c !== pic) { keep(); pic = c; reset() } }
  const copyPic = () => { const c = canvas(pic.width, pic.height); c.getContext('2d').drawImage(pic, 0, 0); return c }
  function fresh() { k = Math.min(1, 1400 / Math.max(pic.width, pic.height)); small = canvas(pic.width * k, pic.height * k); const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, small.width, small.height); view.width = small.width; view.height = small.height; draw(); info.textContent = `${pic.width} × ${pic.height} px` }
  const info = h('span.note')
  function draw(extra) {
    const g = view.getContext('2d'); g.clearRect(0, 0, view.width, view.height); g.drawImage(look(small, adj), 0, 0); extra?.(g)
    if (tool === 'crop' && crop) { const { x, y, w, h: hh } = crop; g.fillStyle = 'rgba(14,11,10,.66)'; g.beginPath(); g.rect(0, 0, view.width, view.height); g.rect(x, y, w, hh); g.fill('evenodd'); g.strokeStyle = '#ffc72e'; g.lineWidth = 2 * view.width / (view.clientWidth || view.width); g.strokeRect(x, y, w, hh); g.globalAlpha = .4; for (const t of [1 / 3, 2 / 3]) { g.strokeRect(x + w * t, y, 0, hh); g.strokeRect(x, y + hh * t, w, 0) } g.globalAlpha = 1 }
  }
  const ratio = () => ({ '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:5': .8, '3:2': 1.5, '4:3': 4 / 3, '3:4': .75 })[o.shape]
  const presets = () => { const r = ratio(); if (!r) { crop = null } else { let w = view.width, hh = w / r; if (hh > view.height) { hh = view.height; w = hh * r } crop = { x: (view.width - w) / 2, y: (view.height - hh) / 2, w, h: hh } } draw() }
  view.onpointerdown = e => {
    const R = view.getBoundingClientRect(), at = v => [(v.clientX - R.left) / R.width * view.width, (v.clientY - R.top) / R.height * view.height], p = at(e); view.setPointerCapture(e.pointerId)
    let move, done
    if (tool === 'crop') {
      const c = crop && { ...crop }, near = 16 * view.width / R.width, r = ratio(), inside = c && p[0] > c.x - near && p[0] < c.x + c.w + near && p[1] > c.y - near && p[1] < c.y + c.h + near
      const l = c && Math.abs(p[0] - c.x) < near, rr = c && Math.abs(p[0] - c.x - c.w) < near, t = c && Math.abs(p[1] - c.y) < near, b = c && Math.abs(p[1] - c.y - c.h) < near
      if (inside && !(l || rr || t || b)) move = q => { crop = { ...c, x: Math.max(0, Math.min(view.width - c.w, c.x + q[0] - p[0])), y: Math.max(0, Math.min(view.height - c.h, c.y + q[1] - p[1])) }; draw() }
      else {
        const box = inside ? { x0: c.x, y0: c.y, x1: c.x + c.w, y1: c.y + c.h } : { x0: p[0], y0: p[1], x1: p[0], y1: p[1] }, fresh2 = !inside
        move = q => { const n = { ...box }, X = Math.max(0, Math.min(view.width, q[0])), Y = Math.max(0, Math.min(view.height, q[1])); if (fresh2 || rr) n.x1 = X; else if (l) n.x0 = X; if (fresh2 || b) n.y1 = Y; else if (t) n.y0 = Y; let x = Math.min(n.x0, n.x1), y = Math.min(n.y0, n.y1), w = Math.abs(n.x1 - n.x0), hh = Math.abs(n.y1 - n.y0); if (r) { if ((t || b) && !l && !rr && !fresh2) w = hh * r; else hh = w / r; if (y + hh > view.height) { hh = view.height - y; w = hh * r } if (x + w > view.width) { w = view.width - x; hh = w / r } } crop = { x, y, w, h: hh }; draw() }
        done = () => { if (crop && (crop.w < 4 || crop.h < 4)) { crop = null; draw() } }
      }
    } else if (tool === 'draw') {
      const pts = [p], line = (g, s) => { g.strokeStyle = o.color; g.lineWidth = o.width * view.width / 900 * s; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); if (pts.length === 1) g.lineTo(p[0] * s + .1, p[1] * s); g.stroke() }
      move = q => { pts.push(q); draw(g => line(g, 1)) }; done = () => { bake(); const c = copyPic(); line(c.getContext('2d'), 1 / k); put(c) }
    } else if (tool === 'hide') {
      let q1 = p; const rect = () => [Math.min(p[0], q1[0]), Math.min(p[1], q1[1]), Math.abs(p[0] - q1[0]), Math.abs(p[1] - q1[1])]
      move = q => { q1 = q; draw(g => { g.strokeStyle = '#ffc72e'; g.lineWidth = 2; g.strokeRect(...rect()) }) }
      done = () => { const [x, y, w, hh] = rect().map(v => Math.round(v / k)); if (w < 4 || hh < 4) return draw(); bake(); const c = copyPic(), g = c.getContext('2d'), n = Math.max(1, Math.round(Math.max(w, hh) / Math.max(4, 34 - o.px))), t = canvas(Math.ceil(w / n), Math.ceil(hh / n)); t.getContext('2d').drawImage(pic, x, y, w, hh, 0, 0, t.width, t.height); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, t.width, t.height, x, y, w, hh); put(c) }
    } else if (tool === 'text') { if (!o.text.trim()) return toast('Write the words on the side first'); done = () => { bake(); const c = copyPic(), g = c.getContext('2d'), s = Math.min(c.width, c.height) * o.size / 100; g.font = `800 ${s}px Hanken, sans-serif`; g.fillStyle = o.color; g.textBaseline = 'middle'; g.textAlign = 'center'; o.text.split('\n').forEach((l, i) => g.fillText(l, p[0] / k, p[1] / k + i * s * 1.15)); put(c) } }
    const mv = v => move?.(at(v)), up = v => { view.removeEventListener('pointermove', mv); view.removeEventListener('pointerup', up); done?.() }
    view.addEventListener('pointermove', mv); view.addEventListener('pointerup', up)
  }
  const turn = (d, fx, fy) => { bake(); const q = d % 180 !== 0, c = canvas(q ? pic.height : pic.width, q ? pic.width : pic.height), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(d * Math.PI / 180); g.scale(fx ? -1 : 1, fy ? -1 : 1); g.drawImage(pic, -pic.width / 2, -pic.height / 2); put(c) }
  function panelFor() {
    if (tool === 'crop') return [form([{ id: 'shape', name: 'Shape', type: 'select', values: [['free', 'Any'], ['1:1', 'Square'], ['4:5', '4:5, Instagram'], ['9:16', '9:16, story'], ['16:9', '16:9'], ['4:3', '4:3'], ['3:4', '3:4'], ['3:2', '3:2']] }], o, presets), h('p.note', 'Drag over the picture to choose the part to keep.'), btn('Crop', () => { if (!crop) return toast('Drag over the picture first'); bake(); const c = canvas(crop.w / k, crop.h / k); c.getContext('2d').drawImage(pic, -crop.x / k, -crop.y / k); put(c) })]
    if (tool === 'turn') return [h('.bar', btn('Left', () => turn(270)), btn('Right', () => turn(90)), btn('Mirror', () => turn(0, true)), btn('Upside down', () => turn(0, false, true)))]
    if (tool === 'look') return [form([['light', 'Brightness'], ['contrast', 'Contrast'], ['color', 'Color'], ['warm', 'Warmth']].map(([id, n]) => ({ id, name: n, type: 'range', min: -100, max: 100 })).concat({ id: 'gray', name: 'Black and white', type: 'toggle' }), adj, () => draw()), btn('Back to normal', () => { reset(); show(); draw() })]
    if (tool === 'text') return [form([{ id: 'text', name: 'Words', type: 'textarea', rows: 2 }, { id: 'size', name: 'Size', type: 'range', min: 1, max: 40 }, { id: 'color', name: 'Color', type: 'color' }], o), h('p.note', 'Then click on the picture where they should go.')]
    if (tool === 'draw') return [form([{ id: 'width', name: 'Thickness', type: 'range', min: 1, max: 60 }, { id: 'color', name: 'Color', type: 'color' }], o)]
    if (tool === 'hide') return [form([{ id: 'px', name: 'How strong', type: 'range', min: 2, max: 30 }], o), h('p.note', 'Drag over a face, a name or a number plate.')]
    const v = { w: pic.width, h: pic.height, lock: true }, r = pic.width / pic.height, f = form([{ id: 'w', name: 'Width', type: 'number', min: 1 }, { id: 'h', name: 'Height', type: 'number', min: 1 }, { id: 'lock', name: 'Keep the shape', type: 'toggle' }], v, id => { const [a, b] = f.querySelectorAll('input'); if (v.lock && id === 'w' && v.w) b.value = v.h = Math.round(v.w / r); if (v.lock && id === 'h' && v.h) a.value = v.w = Math.round(v.h * r) })
    return [f, btn('Resize', () => { if (!(v.w > 0 && v.h > 0) || v.w * v.h > 1.6e8) return toast('That size does not work'); bake(); put(scaled(pic, v.w, v.h)); show() })]
  }
  const tabs = h('.seg'), body = h('.stack')
  function show() { tabs.replaceChildren(...[['crop', 'Crop'], ['turn', 'Turn'], ['look', 'Colors'], ['text', 'Text'], ['draw', 'Draw'], ['hide', 'Blur out'], ['size', 'Size']].map(([id, n]) => h('button', { type: 'button', 'aria-pressed': String(tool === id), onclick: () => { tool = id; show(); draw() } }, n))); body.replaceChildren(...panelFor()) }
  function step(a, b) { if (!a.length) return; b.push(pic); pic = a.pop(); crop = null; reset(); fresh(); show() }
  function build() {
    side.replaceChildren(tabs, body, h('hr', { style: { border: 0, borderTop: '2px solid var(--line)', width: '100%', margin: 0 } }), form([{ id: 'to', name: 'Save as', type: 'select', values: [['same', from.toUpperCase() + ', like now'], ...['png', 'jpg', 'webp', 'avif', 'pdf'].filter(x => x !== from).map(x => [x, x.toUpperCase()])] }], o), h('.bar', h('button.btn.on', { type: 'button', onclick: async () => { bake(); fresh(); try { const f = await save(pic, name + ' edited', o.to === 'same' ? from : o.to); download(f.blob, f.name); toast('Saved to your downloads') } catch (e) { toast(errorText(e)) } } }, icon('down'), 'Save'), btn('Undo', () => step(undo, redo), { icon: 'undo' }), btn('Redo', () => step(redo, undo), { icon: 'redo' })), h('.bar', info, h('span.push'), btn('Another picture', zone, { sm: true })))
    panel.replaceChildren(h('.split', stage, side)); show(); fresh()
  }
  const keys = e => { if (!panel.isConnected) return removeEventListener('keydown', keys); if ((e.ctrlKey || e.metaKey) && !e.target.closest?.('input,textarea')) { if (e.key === 'z') { e.preventDefault(); step(undo, redo) } if (e.key === 'y') { e.preventDefault(); step(redo, undo) } } }
  addEventListener('keydown', keys)
  start?.length ? load(start) : zone()
  return { files: load, _test: () => pic }
}

export default {
  'edit-image': editor,
  'compress-image': {
    kinds: ['image'], multiple: true, button: 'Shrink',
    options: [{ id: 'to', name: 'Save as', type: 'select', def: 'same', values: [['same', 'Same type as now'], ['webp', 'WebP, smaller'], ['avif', 'AVIF, smallest'], ['jpg', 'JPG']] }, quality, { id: 'max', name: 'Longest side', type: 'select', def: '', values: [['', 'Same as now'], ['3840', '3840 px'], ['1920', '1920 px'], ['1280', '1280 px'], ['800', '800 px']] }, { id: 'kb', name: 'Must be under (KB)', type: 'number', def: '', min: 5, hint: 'No limit' }],
    run: (files, o, ctx) => each(files, ctx, async f => {
      const id = detect(f.name); let to = o.to === 'same' ? same(f) : o.to, c = await open(f, ctx), blob, q = +o.quality
      if (o.max && Math.max(c.width, c.height) > +o.max) { const s = o.max / Math.max(c.width, c.height); c = scaled(c, c.width * s, c.height * s) }
      const make = async () => to === 'png' ? new Blob([await call('image', 'fewer', { data: new Uint8Array(await (await toBlob(c)).arrayBuffer()), colors: Math.max(8, Math.round(q / 100 * 256)) }, ctx)], { type: 'image/png' }) : (await save(c, 'x', to, q)).blob
      blob = await make()
      for (let i = 0; o.kb && blob.size > o.kb * 1000 && i < 9; i++) { if (q > 35) q -= 14; else { c = scaled(c, c.width * .8, c.height * .8) } blob = await make() }
      const less = Math.round(100 - blob.size / f.size * 100)
      if (blob.size >= f.size && to === id && !o.max) return { name: f.name, blob: f, note: 'Already as small as it gets at this quality' }
      return { name: `${stem(f.name)} small.${extOf(to)}`, blob, note: `${mb(f.size)} before${files.length > 1 && less > 0 ? `, ${less}% smaller` : ''}${o.kb && blob.size > o.kb * 1000 ? '. It could not get under your limit' : ''}` }
    })
  },
  'resize-image': {
    kinds: ['image'], multiple: true, button: 'Resize',
    options: [{ id: 'by', name: 'By', type: 'select', def: 'side', values: [['side', 'Longest side'], ['percent', 'Percent'], ['box', 'Exact width and height']] }, { id: 'side', name: 'Longest side (px)', type: 'number', def: 1920, min: 1, show: v => v.by === 'side' }, { id: 'percent', name: 'Percent', type: 'range', min: 1, max: 400, def: 50, show2: v => v + '%', show: v => v.by === 'percent' }, { id: 'w', name: 'Width (px)', type: 'number', def: 1080, min: 1, show: v => v.by === 'box' }, { id: 'h', name: 'Height (px)', type: 'number', def: 1080, min: 1, show: v => v.by === 'box' }, { id: 'fit', name: 'If the shape is different', type: 'select', def: 'crop', values: [['crop', 'Cut the edges'], ['pad', 'Add white edges'], ['stretch', 'Stretch it']], show: v => v.by === 'box' }],
    run: (files, o, ctx) => each(files, ctx, async f => {
      const c = await open(f, ctx), to = same(f); let out
      if (o.by === 'box') { const w = +o.w, hh = +o.h; if (!(w > 0 && hh > 0)) throw new Error('Write a width and a height'); if (o.fit === 'stretch') out = scaled(c, w, hh); else { const s = (o.fit === 'crop' ? Math.max : Math.min)(w / c.width, hh / c.height), t = scaled(c, c.width * s, c.height * s); out = canvas(w, hh); const g = out.getContext('2d'); if (o.fit === 'pad') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh) } g.drawImage(t, (w - t.width) / 2, (hh - t.height) / 2) } }
      else { const s = o.by === 'percent' ? o.percent / 100 : o.side / Math.max(c.width, c.height); if (!(s > 0) || c.width * s * c.height * s > 1.6e8) throw new Error('That size does not work'); out = scaled(c, c.width * s, c.height * s) }
      return { ...await save(out, `${stem(f.name)} ${out.width}x${out.height}`, to), note: `${out.width} × ${out.height} px` }
    })
  },
  'watermark-image': {
    kinds: ['image'], multiple: true, button: 'Stamp them',
    options: [{ id: 'text', name: 'Words', type: 'text', def: '', hint: '© Your name' }, { id: 'where', name: 'Where', type: 'select', def: 'bottom-right', values: [['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['bottom', 'Bottom, middle'], ['top-right', 'Top right'], ['top-left', 'Top left'], ['middle', 'Middle'], ['tile', 'All over']] }, { id: 'size', name: 'Size', type: 'range', min: 1, max: 40, def: 6 }, { id: 'opacity', name: 'Strength', type: 'range', min: 5, max: 100, def: 60, show2: v => v + '%' }, { id: 'color', name: 'Color', type: 'color', def: '#ffffff' }],
    run(files, o, ctx) { if (!o.text.trim()) throw new Error('Write the words first'); return each(files, ctx, async f => { const c = await open(f, ctx); stamp(c.getContext('2d'), c.width, c.height, o); return save(c, stem(f.name) + ' stamped', same(f)) }) }
  },
  'text-image': {
    kinds: ['image'], multiple: true, button: 'Read the text', options: [{ id: 'lang', name: 'Language of the words', type: 'lang', def: 'eng' }],
    async run(files, o, ctx) {
      const { readText } = await import('../ocr.js'), parts = await each(files, ctx, async f => (await readText(await open(f, ctx), o.lang, ctx)).text), text = parts.filter(Boolean).join('\n\n')
      if (!text) throw new Error('No words were found. A bigger or sharper picture can help.')
      const t = h('textarea', { rows: 12, value: text, 'aria-label': 'Text' })
      return h('.stack', t, h('.bar', h('button.btn.on', { type: 'button', onclick: () => copy(t.value) }, icon('copy'), 'Copy'), btn('Save as text', () => download(new Blob([t.value], { type: 'text/plain' }), 'text.txt'), { icon: 'down' })))
    }
  },
  'join-image': {
    kinds: ['image'], multiple: true, order: true, min: 2, button: 'Join',
    options: [{ id: 'how', name: 'How', type: 'select', def: 'row', values: [['row', 'Side by side'], ['col', 'Under each other'], ['grid', 'Grid']] }, { id: 'cols', name: 'Pictures in a row', type: 'number', def: 3, min: 1, max: 20, show: v => v.how === 'grid' }, { id: 'gap', name: 'Space between', type: 'range', min: 0, max: 100, def: 0 }, { id: 'color', name: 'Color behind', type: 'color', def: '#ffffff' }],
    async run(files, o, ctx) {
      const all = await each(files, ctx, f => open(f, ctx)), gap = +o.gap; let boxes = [], W, H
      if (o.how === 'grid') { const n = Math.max(1, Math.min(all.length, Math.round(o.cols || 1))), s = Math.min(1200, Math.max(...all.map(c => Math.min(c.width, c.height)))); all.forEach((c, i) => boxes.push([c, gap + i % n * (s + gap), gap + Math.floor(i / n) * (s + gap), s, s])); W = n * (s + gap) + gap; H = Math.ceil(all.length / n) * (s + gap) + gap }
      else { const row = o.how === 'row', s = Math.min(3000, Math.max(...all.map(c => row ? c.height : c.width))); let at = gap; for (const c of all) { const w = row ? c.width * s / c.height : s, hh = row ? s : c.height * s / c.width; boxes.push([c, row ? at : gap, row ? gap : at, w, hh]); at += (row ? w : hh) + gap } W = row ? at : s + 2 * gap; H = row ? s + 2 * gap : at }
      const z = Math.min(1, 16000 / Math.max(W, H), Math.sqrt(1.4e8 / (W * H))), out = canvas(W * z, H * z), g = out.getContext('2d'); g.scale(z, z); g.fillStyle = o.color; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'
      for (const [c, x, y, w, hh] of boxes) { const s = Math.max(w / c.width, hh / c.height), sw = w / s, sh = hh / s; g.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, x, y, w, hh) }
      return [await save(out, 'joined', all.length && files.every(f => detect(f.name) === 'jpg') ? 'jpg' : 'png')]
    }
  },
  'gif-image': {
    kinds: ['image'], multiple: true, order: true, min: 2, button: 'Make the GIF',
    options: [{ id: 'delay', name: 'Each picture shows for', type: 'range', min: 5, max: 300, step: 5, def: 50, show2: v => (v / 100).toFixed(2) + ' s' }, { id: 'max', name: 'Width', type: 'select', def: '640', values: [['320', '320 px'], ['480', '480 px'], ['640', '640 px'], ['1000', '1000 px']] }, { id: 'once', name: 'Play only once', type: 'toggle', def: false }],
    async run(files, o, ctx) {
      const all = await each(files, ctx, f => open(f, ctx)), w = Math.min(+o.max, all[0].width), hh = Math.round(w * all[0].height / all[0].width), frames = []
      for (const c of all) { const d = canvas(w, hh), g = d.getContext('2d'), s = Math.min(w / c.width, hh / c.height); g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); g.imageSmoothingQuality = 'high'; g.drawImage(c, (w - c.width * s) / 2, (hh - c.height * s) / 2, c.width * s, c.height * s); frames.push(new Uint8Array(await (await toBlob(d)).arrayBuffer())) }
      return [{ name: 'animation.gif', blob: new Blob([await call('image', 'gif', { frames, delay: +o.delay, loop: o.once ? 1 : 0 }, ctx)], { type: 'image/gif' }) }]
    }
  },
  favicon: {
    kinds: ['image'], button: 'Make the icons', options: [{ id: 'back', name: 'Fill see-through parts', type: 'toggle', def: false }, { id: 'color', name: 'Color', type: 'color', def: '#ffffff', show: v => v.back }],
    async run([f], o, ctx) {
      const c = await open(f, ctx), s = Math.max(c.width, c.height), sq = canvas(s, s), g = sq.getContext('2d'); if (o.back) { g.fillStyle = o.color; g.fillRect(0, 0, s, s) } g.drawImage(c, (s - c.width) / 2, (s - c.height) / 2)
      const out = [], ico = await convert(new File([await toBlob(scaled(sq, 256, 256))], 'favicon.png'), 'png', 'ico', {}, ctx); out.push(ico[0])
      for (const [n, name] of [[16, 'favicon-16.png'], [32, 'favicon-32.png'], [180, 'apple-touch-icon.png'], [192, 'icon-192.png'], [512, 'icon-512.png']]) out.push({ name, blob: await toBlob(scaled(sq, n, n)) })
      const code = '<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">'
      return h('.stack', results(out, { zipName: 'favicon' }), h('div', h('p', 'Put this between ', h('code', '<head>'), ' and ', h('code', '</head>'), ':'), h('.out.mono', code)), h('.bar', btn('Copy the code', () => copy(code), { icon: 'copy' })))
    }
  },
  'photo-info': {
    kinds: ['image'], button: 'Remove all details', note: 'Photos can carry the exact place where they were taken.',
    async preview([f]) {
      const r = await call('image', 'exif', { data: new Uint8Array(await f.arrayBuffer()), from: detect(f.name) }), x = r.exif ? readExif(r.exif) : {}, { place, turn, ...rest } = x, rows = Object.entries(rest)
      return h('div', { style: { marginBottom: '18px' } }, h('table.plain', h('tr', h('th', 'Size'), h('td', `${r.width} × ${r.height} px, ${mb(f.size)}`)), rows.map(([a, b]) => h('tr', h('th', a), h('td', Array.isArray(b) ? b.join(', ') : String(b)))), place && h('tr', h('th', 'Place'), h('td', `${place[0].toFixed(5)}, ${place[1].toFixed(5)} `, h('a', { href: `https://www.openstreetmap.org/?mlat=${place[0].toFixed(5)}&mlon=${place[1].toFixed(5)}#map=15/${place[0].toFixed(5)}/${place[1].toFixed(5)}`, target: '_blank', rel: 'noreferrer' }, 'Open the map')))), !rows.length && !place && h('p.note', { style: { marginTop: '10px' } }, 'No camera, date or place is written in this picture.'))
    },
    async run([f], o, ctx) { const id = detect(f.name), b = new Uint8Array(await f.arrayBuffer()); if (id === 'jpg') return [{ name: f.name, blob: cleanJpg(b) }]; if (id === 'png') return [{ name: f.name, blob: cleanPng(b) }]; const r = await call('image', 'strip', { data: b, from: byId[id].w || id === 'heic' ? id : 'png' }, ctx); return [{ name: `${stem(f.name)}.${extOf(r.to)}`, blob: new Blob([r.data], { type: mime(r.to) }) }] }
  },
  palette: {
    kinds: ['image'], button: 'Find the colors', options: [{ id: 'n', name: 'How many', type: 'range', min: 3, max: 12, def: 6 }],
    async run([f], o, ctx) {
      const c = await open(f, ctx), s = Math.min(1, 160 / Math.max(c.width, c.height)), t = canvas(c.width * s, c.height * s), g = t.getContext('2d'); g.drawImage(c, 0, 0, t.width, t.height)
      const d = g.getImageData(0, 0, t.width, t.height).data, px = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) px.push([d[i], d[i + 1], d[i + 2]])
      if (!px.length) throw new Error('This picture is empty')
      let mid = [px[0]]; while (mid.length < +o.n) { let best = null, far = 0; for (let i = 0; i < px.length; i += 3) { const m = Math.min(...mid.map(q => (q[0] - px[i][0]) ** 2 + (q[1] - px[i][1]) ** 2 + (q[2] - px[i][2]) ** 2)); if (m > far) { far = m; best = px[i] } } if (!best) break; mid.push(best) }
      let count; for (let r = 0; r < 14; r++) { const sum = mid.map(() => [0, 0, 0, 0]); for (const p of px) { let b = 0, bd = 1e9; mid.forEach((q, i) => { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e < bd) { bd = e; b = i } }); const x = sum[b]; x[0] += p[0]; x[1] += p[1]; x[2] += p[2]; x[3]++ } count = sum.map(x => x[3]); mid = mid.map((q, i) => count[i] ? sum[i].slice(0, 3).map(v => v / count[i]) : q) }
      const list = mid.map((m, i) => ({ hex: '#' + m.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), n: count[i], dark: m[0] * .299 + m[1] * .587 + m[2] * .114 < 140 })).filter(x => x.n).sort((a, b) => b.n - a.n)
      return h('.stack', h('.swatches', list.map(x => h('button', { type: 'button', style: { background: x.hex, color: x.dark ? '#fff' : '#111', flexGrow: 1 + x.n / px.length * 4 }, onclick: () => copy(x.hex), title: 'Copy' }, h('b', x.hex), h('small', Math.round(x.n / px.length * 100) + '%')))), h('.bar', btn('Copy all', () => copy(list.map(x => x.hex).join('\n')), { icon: 'copy' })))
    }
  }
}

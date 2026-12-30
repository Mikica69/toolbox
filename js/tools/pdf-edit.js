// The PDF editor. Everything you add is kept as simple shapes and only written into the file when you save.
import { h, btn, iconBtn, icon, dropZone, pick, toast, download, working, errorText } from '../ui.js'
import { base } from '../engine.js'
import { openPdf, loadPdf, savePdf, pdfLib, drawPage, toBlob, unicodeFont, pieces, linesOf, PasswordNeeded } from '../pdf.js'
import { stem, canvasOf, convert } from '../convert.js'
import { detect, byId } from '../formats.js'

const NS = 'http://www.w3.org/2000/svg'
const s = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v !== undefined) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...kids); return e }
const faces = { sans: ['NotoSans', 'NotoSans_400Regular', 'NotoSans_700Bold'], serif: ['NotoSerif', 'NotoSerif_400Regular', 'NotoSerif_700Bold'], hand: ['NotoSerif', 'NotoSerif_400Regular_Italic', 'NotoSerif_700Bold_Italic'], mono: ['NotoSansMono', 'NotoSansMono_400Regular', 'NotoSansMono_400Regular'] }
let fontsReady
const loadFonts = () => fontsReady ??= Promise.all(['NotoSans_400Regular', 'NotoSans_700Bold', 'NotoSerif_400Regular', 'NotoSerif_700Bold', 'NotoSerif_400Regular_Italic', 'NotoSerif_700Bold_Italic', 'NotoSansMono_400Regular'].map(async f => { const face = new FontFace('ed-' + f, `url(${base}vendor/fonts/${f}.ttf)`); await face.load(); document.fonts.add(face) }))
const family = it => 'ed-' + faces[it.font ?? 'sans'][it.bold ? 2 : 1]
const pen = document.createElement('canvas').getContext('2d')
const measure = it => { pen.font = `100px "${family(it)}"`; return Math.max(...it.text.split('\n').map(l => pen.measureText(l).width)) / 100 * it.size }
const LH = 1.3, ASC = 1.0 // line height and how far the letters' base is from the top, in letter sizes
const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)

/* Shapes as path commands, used both on screen and in the file. */
function shape(it) {
  if (it.type === 'draw' || it.type === 'mark') { const p = it.pts; if (p.length < 3) return [['M', p[0]], ['L', p[1] ?? [p[0][0] + .1, p[0][1]]]]; const o = [['M', p[0]]]; for (let i = 1; i < p.length - 1; i++) o.push(['Q', p[i], [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]]); o.push(['L', p.at(-1)]); return o }
  if (it.type === 'line' || it.type === 'arrow') { const [a, b] = it.pts, o = [['M', a], ['L', b]]; if (it.type === 'arrow') { const t = Math.atan2(b[1] - a[1], b[0] - a[0]), l = 7 + it.width * 3; for (const d of [2.6, -2.6]) o.push(['M', b], ['L', [b[0] + Math.cos(t + d) * l, b[1] + Math.sin(t + d) * l]]) } return o }
  const { x, y, w, h: H } = it
  if (it.type === 'round') { const k = .5523, cx = x + w / 2, cy = y + H / 2, a = w / 2, b = H / 2; return [['M', [cx + a, cy]], ['C', [cx + a, cy + b * k], [cx + a * k, cy + b], [cx, cy + b]], ['C', [cx - a * k, cy + b], [cx - a, cy + b * k], [cx - a, cy]], ['C', [cx - a, cy - b * k], [cx - a * k, cy - b], [cx, cy - b]], ['C', [cx + a * k, cy - b], [cx + a, cy - b * k], [cx + a, cy]], ['Z']] }
  return [['M', [x, y]], ['L', [x + w, y]], ['L', [x + w, y + H]], ['L', [x, y + H]], ['Z']]
}
const path = (it, map = p => p) => shape(it).map(([c, ...p]) => c + p.map(q => map(q).map(n => +n.toFixed(2)).join(' ')).join(' ')).join('')
const lined = new Set(['draw', 'mark', 'line', 'arrow'])
function bounds(it) {
  if (it.pts) { const xs = it.pts.map(p => p[0]), ys = it.pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } }
  if (it.type === 'text') { const w = Math.max(8, measure(it)), hh = it.text.split('\n').length * it.size * LH; return { x: it.x, y: it.y, w: Math.max(w, it.under?.w ?? 0), h: hh } }
  return it
}
const TOOLS = [['select', 'Move'], ['text', 'Add text'], ['change', 'Change text'], ['draw', 'Draw'], ['mark', 'Highlight'], ['sign', 'Sign'], ['picture', 'Picture'], ['cover', 'Cover up'], ['redact', 'Black out'], ['box', 'Box'], ['round', 'Circle'], ['line', 'Line'], ['arrow', 'Arrow']]

export default function editor(root, start, mode) {
  let sources = [], pages = [], images = {}, tool = 'select', sel = null, zoom = 1, undo = [], redo = [], name = 'document', desk, side, toolbar, props, views = [], ids = 0, formCount = 0
  const style = { color: '#15110f', size: 16, width: 2.5, font: 'sans', bold: false }, markColor = { v: '#ffd84d' }
  const panel = h('.panel'); root.append(panel)
  const zone = () => panel.replaceChildren(dropZone({ title: 'Drop a PDF here', accept: '.pdf,' + Object.values(byId).filter(f => f.kind === 'image' && f.r).map(f => '.' + f.ext[0]).join(','), onfiles: open, note: mode === 'redact' ? 'Pages with something blacked out are saved as pictures, so the hidden words are really gone.' : 'Change words, write, draw, sign, and move or delete pages.' }), errors)
  const errors = h('div', { style: { marginTop: '14px' } })

  async function source(file, password) {
    const blob = detect(file.name) === 'pdf' ? file : (await convert(file, detect(file.name), 'pdf', {}, {}))[0].blob
    try { const js = await openPdf(blob, password); return { blob, js, password } }
    catch (e) { if (!(e instanceof PasswordNeeded)) throw e; const p = prompt(`${file.name}\n${e.message}:`); if (p === null) throw new Error('This PDF needs its password'); return source(file, p) }
  }
  async function open(files, at) {
    const ok = files.filter(f => ['pdf', 'image'].includes(byId[detect(f.name)]?.kind))
    if (!ok.length) return toast('The editor opens PDF files and pictures')
    errors.replaceChildren(h('p.note', 'Opening'))
    try {
      await loadFonts()
      if (pages.length) keep()
      const made = []
      for (const f of ok) { const src = await source(f), k = sources.push(src) - 1; if (k === 0) { name = stem(f.name); countForm() } for (let n = 1; n <= src.js.numPages; n++) { const p = await src.js.getPage(n), v = p.getViewport({ scale: 1 }); made.push({ id: ++ids, src: k, n, w: v.width, h: v.height, own: p.rotate, turn: 0, items: [] }) } }
      const first = !pages.length
      pages.splice(at ?? pages.length, 0, ...made)
      errors.replaceChildren()
      if (first) build(); else refresh()
    } catch (e) { console.error(e); pages.length ? toast(errorText(e)) : errors.replaceChildren(h('p.bad', errorText(e))) }
  }
  async function countForm() { try { const d = await loadPdf(sources[0].blob, sources[0].password); formCount = d.getForm().getFields().filter(f => !/Signature|Button/.test(f.constructor.name) || f.constructor.name.includes('Radio')).length; if (toolbar) drawTools() } catch { formCount = 0 } }

  /* ----- undo ----- */
  const snap = () => JSON.stringify(pages)
  const keep = () => { undo.push(snap()); if (undo.length > 120) undo.shift(); redo = [] }
  const back = (a, b) => { if (!a.length) return; b.push(snap()); pages = JSON.parse(a.pop()); sel = null; refresh() }

  /* ----- layout ----- */
  function build() {
    panel.replaceWith(ed)
    ed.replaceChildren(toolbar = h('.tools'), side = h('.side'), desk = h('.desk', { tabindex: 0 }))
    const wide = Math.max(...pages.map(p => p.w))
    zoom = Math.min(1.6, Math.max(.3, (desk.clientWidth - 40) / wide))
    if (mode === 'redact') tool = 'redact'
    refresh(); addEventListener('keydown', keys)
    ed.scrollIntoView({ block: 'start' })
    if (mode === 'sign') sign()
  }
  const ed = h('.panel.ed')
  function drawTools() {
    toolbar.replaceChildren(...TOOLS.map(([id, t]) => h('button.btn', { type: 'button', 'aria-pressed': String(tool === id), class: tool === id ? 'on' : '', onclick: () => { if (id === 'sign') return sign(); if (id === 'picture') return addPicture(); tool = id; sel = null; drawTools(); drawAll() } }, t)),
      h('span.push'), ...(formCount > 0 ? [btn('Fill in form', fillForm)] : []), iconBtn('undo', 'Undo (Ctrl Z)', () => back(undo, redo)), iconBtn('redo', 'Redo (Ctrl Y)', () => back(redo, undo)), btn('−', () => setZoom(zoom / 1.2), { title: 'Smaller' }), btn('+', () => setZoom(zoom * 1.2), { title: 'Bigger' }), h('button.btn.on', { type: 'button', onclick: save }, icon('down'), 'Save PDF'), props = h('.props'))
    drawProps()
  }
  function drawProps() {
    const it = sel && find(sel)?.it, k = it?.type ?? tool, target = it ?? style, change = (p, v) => { if (it) { if (!drawProps.t) keep(); clearTimeout(drawProps.t); drawProps.t = setTimeout(() => drawProps.t = 0, 700); it[p] = v } if (!it || it.type !== 'mark' && it.type !== 'cover') style[p] = v; if (k === 'mark' && p === 'color') { markColor.v = v; style.color = style.color === v ? '#15110f' : style.color } drawAll() }
    const out = []
    if (['text', 'draw', 'mark', 'box', 'round', 'line', 'arrow', 'cover'].includes(k)) out.push(h('input', { type: 'color', title: 'Color', 'aria-label': 'Color', value: it?.color ?? (k === 'mark' ? markColor.v : k === 'cover' ? '#ffffff' : style.color), oninput: e => change('color', e.target.value) }))
    if (k === 'text') out.push(h('input', { type: 'number', title: 'Letter size', 'aria-label': 'Letter size', min: 4, max: 300, value: Math.round(target.size * 10) / 10, oninput: e => +e.target.value >= 3 && change('size', +e.target.value) }), (() => { const x = h('select', { 'aria-label': 'Letters', onchange: e => change('font', e.target.value) }, [['sans', 'Plain'], ['serif', 'Book'], ['hand', 'Slanted'], ['mono', 'Typewriter']].map(([a, b]) => h('option', { value: a }, b))); x.value = target.font ?? 'sans'; return x })(), h('button.btn', { type: 'button', class: target.bold ? 'on' : '', onclick: () => { change('bold', !target.bold); drawProps() } }, 'Bold'))
    if (['draw', 'box', 'round', 'line', 'arrow'].includes(k)) out.push(h('input', { type: 'range', title: 'Thickness', 'aria-label': 'Thickness', min: .5, max: 20, step: .5, value: target.width, style: { width: '110px' }, oninput: e => change('width', +e.target.value) }))
    if (it) out.push(iconBtn('copy', 'Duplicate', () => { keep(); const f = find(sel), c = { ...structuredClone(it), id: ++ids }; delete c.under; move(c, 14, 14); f.p.items.push(c); sel = c.id; drawAll() }), iconBtn('trash', 'Delete', remove))
    if (tool === 'change' && !it) out.push(h('span.note', 'Click a line of text'))
    props.replaceChildren(...out)
  }
  function setZoom(z) { zoom = Math.max(.2, Math.min(4, z)); refresh() }
  function refresh() { drawTools(); drawSide(); drawDesk() }

  const matrix = p => ({ 0: '', 90: `matrix(0 1 -1 0 ${p.h} 0)`, 180: `matrix(-1 0 0 -1 ${p.w} ${p.h})`, 270: `matrix(0 -1 1 0 0 ${p.w})` })[p.turn]
  const size = p => p.turn % 180 ? [p.h, p.w] : [p.w, p.h]
  const paint = async (p, canvas, scale) => { if (p.src < 0) { canvas.width = canvas.height = 1; canvas.getContext('2d').fillStyle = '#fff'; canvas.getContext('2d').fillRect(0, 0, 1, 1); return } const page = await sources[p.src].js.getPage(p.n); await drawPage(page, scale, { canvas, rotation: (p.own + p.turn) % 360, intent: 'display' }) }

  let held = null
  function drawSide() {
    const keepAt = side.scrollTop
    side.replaceChildren(...pages.map((p, i) => {
      const [w, hh] = size(p), c = h('canvas'), k = Math.min(118 / w, 150 / hh), over = s('svg', { viewBox: `0 0 ${w} ${hh}`, class: 'over2' })
      c.style.width = w * k + 'px'; c.style.height = hh * k + 'px'; p.over = undefined
      const t = h('.thumb', { draggable: true, title: `Page ${i + 1}`, onclick: () => views[i]?.el.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, h('.pic', c, over), h('small', i + 1), h('.bar', iconBtn('turn', 'Turn', e => { e.stopPropagation(); keep(); p.turn = (p.turn + 90) % 360; refresh() }), iconBtn('copy', 'Duplicate page', e => { e.stopPropagation(); keep(); const n = structuredClone(p); n.id = ++ids; n.items.forEach(x => x.id = ++ids); pages.splice(i + 1, 0, n); refresh() }), iconBtn('trash', 'Delete page', e => { e.stopPropagation(); if (pages.length < 2) return toast('A PDF needs at least one page'); keep(); pages.splice(i, 1); refresh() })))
      t.ondragstart = e => { held = i; e.dataTransfer.effectAllowed = 'move' }; t.ondragend = () => held = null
      t.ondragover = e => { if (held !== null) { e.preventDefault(); t.classList.add('over') } }; t.ondragleave = () => t.classList.remove('over')
      t.ondrop = e => { if (held === null) return; e.preventDefault(); e.stopPropagation(); keep(); const [x] = pages.splice(held, 1); pages.splice(i, 0, x); held = null; refresh() }
      seen.observe(t); t.show = () => { paint(p, c, k * 1.5); t.fill() }; t.fill = () => over.replaceChildren(s('g', { transform: matrix(p) }, ...p.items.map(it => node(it))))
      p.thumb = undefined; thumbs.set(p.id, t)
      return t
    }), btn('Add files', async () => { const f = await pick({ multiple: true, accept: '.pdf,.png,.jpg,.jpeg,.webp' }); if (f.length) open(f) }, { icon: 'plus', sm: true }), btn('Blank page', () => { keep(); const l = pages.at(-1); pages.push({ id: ++ids, src: -1, n: 0, w: l.w, h: l.h, own: 0, turn: 0, items: [] }); refresh() }, { icon: 'plus', sm: true }))
    side.scrollTop = keepAt
  }
  const thumbs = new Map()
  const seen = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); e.target.show?.() } }), { rootMargin: '300px' })
  function drawDesk() {
    const mid = desk.scrollTop / Math.max(1, desk.scrollHeight)
    views = pages.map(p => {
      const [w, hh] = size(p), svg = s('svg', { viewBox: `0 0 ${w} ${hh}` }), c = h('canvas'), el = h('.pg', { style: { width: w * zoom + 'px', height: hh * zoom + 'px' } }, c, svg)
      el.show = () => paint(p, c, zoom * Math.min(2, devicePixelRatio || 1)).catch(() => { })
      const v = { p, el, svg, c }
      wire(v); seen.observe(el); return v
    })
    desk.replaceChildren(...views.map(v => v.el)); desk.scrollTop = mid * desk.scrollHeight
    drawAll()
  }

  /* ----- drawing the added things ----- */
  function node(it, live) {
    if (it.type === 'text') {
      const g = s('g', { class: 'it', 'data-id': it.id })
      if (it.under) g.append(s('rect', { x: it.under.x, y: it.under.y, width: it.under.w, height: it.under.h, fill: it.under.color }))
      if (it.id !== editing || !live) g.append(s('text', { fill: it.color, 'font-size': it.size, 'font-family': family(it), 'xml:space': 'preserve', style: 'white-space:pre' }, ...it.text.split('\n').map((l, i) => s('tspan', { x: it.x, y: it.y + it.size * (ASC + i * LH) }, l || ' '))))
      const b = bounds(it); g.append(s('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: 'transparent' }))
      return g
    }
    if (it.type === 'picture') return s('image', { class: 'it', 'data-id': it.id, x: it.x, y: it.y, width: it.w, height: it.h, href: images[it.img].url, preserveAspectRatio: 'none' })
    const solid = it.type === 'cover' || it.type === 'redact'
    return s('path', { class: 'it', 'data-id': it.id, d: path(it), fill: solid ? it.type === 'redact' ? '#000' : it.color : 'none', stroke: solid ? 'none' : it.color, 'stroke-width': it.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'all', style: it.type === 'mark' ? 'mix-blend-mode:multiply' : '' })
  }
  let editing = null, stopTyping = () => { }
  function drawAll() { views.forEach(drawOne); thumbs.forEach((t, id) => { if (!pages.some(p => p.id === id)) thumbs.delete(id) }) }
  function drawOne(v) {
    const { p, svg, el } = v, g = s('g', { transform: matrix(p) })
    el.className = 'pg t-' + tool
    g.append(...p.items.map(it => node(it, true)))
    if (tool === 'change') lines(v, g)
    const it = p.items.find(i => i.id === sel)
    if (it && editing !== it.id) { const b = bounds(it), k = 1 / zoom, r = 6 * k; g.append(s('rect', { class: 'sel', x: b.x - 3 * k, y: b.y - 3 * k, width: b.w + 6 * k, height: b.h + 6 * k, 'stroke-width': 1.5 * k, 'pointer-events': 'none' }), s('circle', { class: 'grip', cx: b.x + b.w + 3 * k, cy: b.y + b.h + 3 * k, r, 'stroke-width': 1.5 * k, style: 'cursor:nwse-resize' })) }
    svg.replaceChildren(g)
    if (editing && p.items.some(i => i.id === editing)) typeBox(v, g)
    const t = thumbs.get(p.id); if (t?.fill && t.querySelector('canvas').width > 1) t.fill()
  }
  async function lines(v, g) {
    const { p } = v; if (p.src < 0) return
    const src = sources[p.src]; src.lines ??= {}
    const list = src.lines[p.n] ??= linesOf((await pieces(await src.js.getPage(p.n))).items)
    if (!g.isConnected && !v.svg.contains(g)) return
    if (!list.length && !v.told) { v.told = true; if (views[0] === v) toast('This page is a picture, so its words can only be covered and written over') }
    for (const l of list) g.append(s('rect', { class: 'line', x: l.x - 1, y: l.y - l.size * .95, width: l.right - l.x + 2, height: l.size * 1.25, onpointerdown: e => { e.stopPropagation(); e.preventDefault(); changeLine(v, l) } }))
  }
  function changeLine(v, l) {
    // Look at the page to find the paper color and the ink color.
    const { p, c } = v, map = ([x, y]) => p.turn === 90 ? [p.h - y, x] : p.turn === 180 ? [p.w - x, p.h - y] : p.turn === 270 ? [y, p.w - x] : [x, y], [W] = size(p), k = c.width / W, count = {}
    const a = map([l.x - 1, l.y - l.size * .9]), b = map([l.right + 1, l.y + l.size * .22]), x0 = Math.max(0, Math.round(Math.min(a[0], b[0]) * k)), y0 = Math.max(0, Math.round(Math.min(a[1], b[1]) * k)), ww = Math.max(1, Math.round(Math.abs(a[0] - b[0]) * k)), hh = Math.max(1, Math.round(Math.abs(a[1] - b[1]) * k))
    const d = c.getContext('2d').getImageData(x0, y0, ww, hh).data, hx = i => '#' + [0, 1, 2].map(j => d[i + j].toString(16).padStart(2, '0')).join('')
    for (let i = 0; i < d.length; i += 4) { const q = hx(i); count[q] = (count[q] ?? 0) + 1 }
    const paper = Object.entries(count).sort((m, n) => n[1] - m[1])[0][0], far = q => rgbOf(q).reduce((t, x, i) => t + Math.abs(x - rgbOf(paper)[i]), 0), ink = Object.keys(count).filter(q => count[q] > 1).sort((m, n) => far(n) - far(m))[0] ?? '#000000'
    keep()
    const it = { id: ++ids, type: 'text', x: l.x, y: l.y - l.size * ASC, size: l.size, color: far(ink) > .3 ? ink : '#000000', font: l.items?.mono ? 'mono' : 'sans', bold: !!l.runs[0]?.bold, text: l.text.trimEnd(), under: { x: l.x - 1, y: l.y - l.size * .95, w: l.right - l.x + 2, h: l.size * 1.25, color: paper } }
    p.items.push(it); tool = 'select'; sel = editing = it.id; drawTools(); drawAll()
  }
  function typeBox(v, g) {
    const it = v.p.items.find(i => i.id === editing), f = s('foreignObject', { x: it.x, y: it.y, width: 10, height: 10 }), t = h('textarea', { value: it.text, spellcheck: false, 'aria-label': 'Text' })
    Object.assign(t.style, { fontFamily: family(it), fontSize: it.size + 'px', color: it.color })
    // The browser puts the first line a bit lower or higher than the file will; line it up.
    const fit = () => { it.text = t.value; const b = bounds(it); f.setAttribute('width', b.w + it.size); f.setAttribute('height', b.h + it.size * .3) }
    pen.font = `100px "${family(it)}"`; const m = pen.measureText('x'), up = (LH - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 100) / 2 + m.fontBoundingBoxAscent / 100
    f.setAttribute('y', it.y + (ASC - up) * it.size)
    t.oninput = fit; fit(); f.append(t); g.append(f)
    t.onpointerdown = e => e.stopPropagation(); t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') t.blur() }
    t.onblur = stopTyping = () => { if (editing !== it.id) return; editing = null; if (!it.text.trim() && !it.under) { v.p.items = v.p.items.filter(i => i !== it); sel = null } drawProps(); drawOne(v) }
    setTimeout(() => { t.focus(); it.under ? t.select() : t.setSelectionRange(t.value.length, t.value.length) })
  }

  /* ----- mouse and touch ----- */
  const find = id => { for (const p of pages) { const it = p.items.find(i => i.id === id); if (it) return { p, it } } }
  const move = (it, dx, dy) => { if (it.pts) it.pts = it.pts.map(([x, y]) => [x + dx, y + dy]); else { it.x += dx; it.y += dy } }
  function wire(v) {
    const { p, svg } = v
    const at = e => { const r = svg.getBoundingClientRect(), [w, hh] = size(p), x = (e.clientX - r.left) / r.width * w, y = (e.clientY - r.top) / r.height * hh; return p.turn === 90 ? [y, p.h - x] : p.turn === 180 ? [p.w - x, p.h - y] : p.turn === 270 ? [p.w - y, x] : [x, y] }
    svg.addEventListener('pointerdown', e => {
      if (e.button) return
      if (editing) { document.activeElement?.blur?.(); stopTyping(); if (tool === 'text') tool = 'select', drawTools(); return }
      const q = at(e), id = +e.target.closest?.('[data-id]')?.getAttribute('data-id') || null, grip = e.target.classList.contains('grip')
      let run
      if (tool === 'select' || grip) {
        if (!id && !grip) { if (sel) { sel = null; drawProps(); drawAll() } return }
        const it = grip ? find(sel).it : p.items.find(i => i.id === id), was = structuredClone(it), b = { ...bounds(it) }; let kept = false
        if (sel !== it.id) { sel = it.id; drawProps(); drawAll() }
        run = r => {
          if (!kept) { if (Math.hypot(r[0] - q[0], r[1] - q[1]) * zoom < 3) return; keep(); kept = true }
          Object.assign(it, structuredClone(was))
          if (!grip) move(it, r[0] - q[0], r[1] - q[1])
          else {
            let kx = Math.max(.05, (b.w + r[0] - q[0]) / Math.max(1, b.w)), ky = Math.max(.05, (b.h + r[1] - q[1]) / Math.max(1, b.h))
            if (it.type === 'text') it.size = Math.max(3, was.size * Math.max(kx, ky)); else { if (it.type === 'picture') kx = ky = Math.max(kx, ky); if (it.pts) it.pts = was.pts.map(([x, y]) => [b.x + (x - b.x) * (b.w < 1 ? 1 : kx), b.y + (y - b.y) * (b.h < 1 ? 1 : ky)]); else { it.w = was.w * kx; it.h = was.h * ky } }
          }
          drawOne(v)
        }
      } else if (tool === 'text') { e.preventDefault(); keep(); const it = { id: ++ids, type: 'text', x: q[0], y: q[1] - style.size * .7, text: '', size: style.size, color: style.color, font: style.font, bold: style.bold }; p.items.push(it); tool = 'select'; sel = editing = it.id; drawTools(); drawAll(); return }
      else if (tool === 'change') return
      else {
        keep()
        const it = { id: ++ids, type: tool, color: tool === 'mark' ? markColor.v : tool === 'cover' ? '#ffffff' : style.color, width: tool === 'mark' ? 14 : style.width }
        if (lined.has(tool)) it.pts = [q, q]; else Object.assign(it, { x: q[0], y: q[1], w: 0, h: 0 })
        p.items.push(it)
        run = (r, end) => {
          if (it.type === 'draw') it.pts.push(r); else if (it.pts) it.pts = [q, e.shiftKey || it.type === 'mark' && Math.abs(r[1] - q[1]) < 12 ? [r[0], q[1]] : r]; else Object.assign(it, { x: Math.min(q[0], r[0]), y: Math.min(q[1], r[1]), w: Math.abs(r[0] - q[0]), h: Math.abs(r[1] - q[1]) })
          if (end && !it.pts && (it.w < 2 || it.h < 2)) { p.items.pop(); undo.pop() }
          drawOne(v)
        }
      }
      svg.setPointerCapture(e.pointerId)
      const mv = ev => { for (const c of ev.getCoalescedEvents?.().length && tool === 'draw' ? ev.getCoalescedEvents() : [ev]) run(at(c)) }, up = ev => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up); run(at(ev), true); drawProps() }
      svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up)
    })
    svg.addEventListener('dblclick', e => { const id = +e.target.closest?.('[data-id]')?.getAttribute('data-id'), it = p.items.find(i => i.id === id); if (it?.type === 'text') { keep(); sel = editing = it.id; drawAll() } })
  }
  function remove() { if (!sel) return; const f = find(sel); keep(); f.p.items = f.p.items.filter(i => i.id !== sel); sel = null; drawProps(); drawAll() }
  function keys(e) {
    if (!ed.isConnected) return removeEventListener('keydown', keys)
    if (e.target.closest?.('input, textarea, select, dialog')) return
    const k = e.key.toLowerCase()
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo) }
    else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); back(redo, undo) }
    else if (sel && (k === 'delete' || k === 'backspace')) { e.preventDefault(); remove() }
    else if (k === 'escape') { sel = null; tool = 'select'; drawTools(); drawAll() }
    else if (sel && k.startsWith('arrow')) { e.preventDefault(); keep(); const d = e.shiftKey ? 10 : 1; move(find(sel).it, k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0); drawAll() }
  }

  /* ----- pictures and signatures ----- */
  function current() { const r = desk.getBoundingClientRect(), m = r.top + r.height * .4; return views.find(v => { const b = v.el.getBoundingClientRect(); return b.bottom > m }) ?? views[0] }
  async function place(blob, wide) {
    const c = await canvasOf(blob, 'png'), id = 'i' + ++ids
    images[id] = { url: c.toDataURL('image/png'), blob: await toBlob(c) }
    const v = current(), { p } = v, w = Math.min(wide ?? p.w * .5, p.w * .8), hh = w * c.height / c.width
    keep(); const r = desk.getBoundingClientRect(), b = v.el.getBoundingClientRect(), midY = Math.min(p.h - hh / 2 - 10, Math.max(hh / 2, (r.top + r.height * .55 - b.top) / zoom))
    const it = { id: ++ids, type: 'picture', img: id, x: (p.w - w) / 2, y: p.turn ? (p.h - hh) / 2 : midY - hh / 2, w, h: hh }
    p.items.push(it); sel = it.id; tool = 'select'; drawTools(); drawAll()
  }
  async function addPicture() { const [f] = await pick({ accept: 'image/*,.heic,.heif,.psd,.tif,.tiff' }); if (f) try { await place(await toBlob(await canvasOf(f, detect(f.name), {}))) } catch (e) { toast(errorText(e)) } }
  function sign() {
    const c = h('canvas', { width: 1400, height: 500, style: { width: '100%', background: '#fff', borderRadius: '10px', touchAction: 'none', cursor: 'crosshair', display: 'block' } }), g = c.getContext('2d'); let any = false, color = '#10205c'
    g.lineCap = g.lineJoin = 'round'
    const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1400, (e.clientY - r.top) / r.height * 500] }
    let last = null, wid = 8
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); last = pos(e); any = true }
    c.onpointermove = e => { if (!last) return; for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const q = pos(x), d = Math.hypot(q[0] - last[0], q[1] - last[1]); wid += (Math.max(4, 11 - d * .16) - wid) * .3; g.strokeStyle = color; g.lineWidth = wid; g.beginPath(); g.moveTo(...last); g.lineTo(...q); g.stroke(); last = q } }
    c.onpointerup = () => last = null
    const typed = h('input', { placeholder: 'Or type your name', oninput: () => { g.clearRect(0, 0, 1400, 500); any = !!typed.value.trim(); let z = 260; do { g.font = `${z}px "ed-NotoSerif_400Regular_Italic"`; z -= 8 } while (g.measureText(typed.value).width > 1300); g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(typed.value, 50, 250) } })
    const done = async () => {
      if (!any) return toast('Draw your name first')
      const d = g.getImageData(0, 0, 1400, 500).data; let x0 = 1400, y0 = 500, x1 = 0, y1 = 0
      for (let y = 0; y < 500; y++) for (let x = 0; x < 1400; x++) if (d[(y * 1400 + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      const o = h('canvas', { width: x1 - x0 + 9, height: y1 - y0 + 9 }); o.width = x1 - x0 + 9; o.height = y1 - y0 + 9; o.getContext('2d').drawImage(c, 4 - x0, 4 - y0); dlg.close(); place(await toBlob(o), 170)
    }
    const dlg = h('dialog', { 'aria-label': 'Your signature' }, h('.head', h('h2', { style: { font: '900 34px/1 var(--show)', margin: 0, textTransform: 'uppercase', flex: 1 } }, 'Your signature'), iconBtn('x', 'Close', () => dlg.close())), h('.body.stack', c, h('.bar', h('div', { style: { flex: '1 1 220px' } }, typed), h('.seg', [['#10205c', 'Blue'], ['#111111', 'Black']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === color), onclick: e => { color = v; [...e.target.parentNode.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.target))); if (typed.value) return typed.dispatchEvent(new Event('input')); g.globalCompositeOperation = 'source-in'; g.fillStyle = v; g.fillRect(0, 0, 1400, 500); g.globalCompositeOperation = 'source-over' } }, t)))), h('.bar', h('button.btn.on', { type: 'button', onclick: done }, 'Put it on the page'), btn('Clear', () => { g.clearRect(0, 0, 1400, 500); typed.value = ''; any = false }), btn('Use a picture of it', () => { dlg.close(); addPicture() }))))
    document.body.append(dlg); dlg.onclose = () => dlg.remove(); dlg.showModal()
  }

  /* ----- forms inside the PDF ----- */
  async function fillForm() {
    const src = sources[0], doc = await loadPdf(src.blob, src.password), L = await pdfLib(), fm = doc.getForm(), rows = []
    for (const f of fm.getFields()) {
      const t = f.getName().split('.').at(-1).replace(/\[\d+\]/g, '').replace(/[_-]+/g, ' ')
      if (f instanceof L.PDFTextField) { const long = f.isMultiline(), i = h(long ? 'textarea' : 'input', { value: f.getText() ?? '' }); rows.push([t, i, () => f.setText(i.value)]) }
      else if (f instanceof L.PDFCheckBox) { const i = h('input', { type: 'checkbox', checked: f.isChecked() }); rows.push([t, i, () => i.checked ? f.check() : f.uncheck(), true]) }
      else if (f instanceof L.PDFDropdown || f instanceof L.PDFRadioGroup || f instanceof L.PDFOptionList) { const i = h('select', h('option', { value: '' }, 'Nothing'), f.getOptions().map(o => h('option', { value: o }, o))); const now = f.getSelected(); i.value = (Array.isArray(now) ? now[0] : now) ?? ''; rows.push([t, i, () => i.value ? f.select(i.value) : f.clear?.()]) }
    }
    const lock = h('input', { type: 'checkbox' }), dlg = h('dialog', { 'aria-label': 'Fill in the form' }, h('.head', h('h2', { style: { font: '900 34px/1 var(--show)', margin: 0, textTransform: 'uppercase', flex: 1 } }, 'Fill in the form'), iconBtn('x', 'Close', () => dlg.close())), h('.body.stack', rows.map(([t, i, , tick]) => tick ? h('label.check', i, t) : h('label.f', h('span', t), i)), h('label.check', lock, 'Lock the answers so they can’t be changed'), h('.bar', h('button.btn.on', { type: 'button', onclick: async e => {
      e.target.disabled = true
      try { rows.forEach(r => { try { r[2]() } catch (x) { console.warn(x) } }); fm.updateFieldAppearances(await unicodeFont(doc)); if (lock.checked) { fm.flatten(); formCount = 0 } src.blob = await savePdf(doc); src.js.loadingTask.destroy(); src.password = undefined; src.js = await openPdf(src.blob); src.lines = {}; dlg.close(); refresh() } catch (x) { console.error(x); toast(errorText(x)); e.target.disabled = false }
    } }, 'Fill in'))))
    document.body.append(dlg); dlg.onclose = () => dlg.remove(); dlg.showModal()
  }

  /* ----- saving ----- */
  async function build2(say) {
    const L = await pdfLib(), { PDFDocument, rgb, degrees, BlendMode, LineCapStyle } = L
    const same = sources.length === 1 && pages.length === sources[0].js.numPages && pages.every((p, i) => p.src === 0 && p.n === i + 1) && !pages.some(p => p.items.some(i => i.type === 'redact'))
    const docs = [], doc = same ? await loadPdf(sources[0].blob, sources[0].password) : await PDFDocument.create(), fonts = {}, pics = {}
    const font = async it => { const f = faces[it.font ?? 'sans'][it.bold ? 2 : 1]; return fonts[f] ??= await unicodeFont(doc, f) }
    for (const [i, p] of pages.entries()) {
      say(`Page ${i + 1} of ${pages.length}`, i / pages.length)
      const black = p.items.filter(x => x.type === 'redact')
      let page, map, r = 0
      if (p.src >= 0 && !black.length) {
        page = same ? doc.getPage(i) : doc.addPage((await doc.copyPages(docs[p.src] ??= await loadPdf(sources[p.src].blob, sources[p.src].password), [p.n - 1]))[0])
        const vp = (await sources[p.src].js.getPage(p.n)).getViewport({ scale: 1 })
        map = q => vp.convertToPdfPoint(...q); r = p.own; if (p.turn) page.setRotation(degrees((p.own + p.turn) % 360))
      } else {
        page = doc.addPage([p.w, p.h]); map = ([x, y]) => [x, p.h - y]
        if (p.src >= 0) { const c = await drawPage(await sources[p.src].js.getPage(p.n), 200 / 72), g = c.getContext('2d'), k = c.width / p.w; g.fillStyle = '#000'; for (const b of black) g.fillRect(b.x * k, b.y * k, b.w * k, b.h * k); const im = await doc.embedJpg(await (await toBlob(c, 'image/jpeg', .9)).arrayBuffer()); page.drawImage(im, { x: 0, y: 0, width: p.w, height: p.h }) }
        if (p.turn) page.setRotation(degrees(p.turn))
      }
      const flip = q => { const [x, y] = map(q); return [x, -y] }
      for (const it of p.items) {
        const col = it.color && rgb(...rgbOf(it.color))
        if (it.type === 'redact') { if (p.src < 0) page.drawSvgPath(path(it, flip), { x: 0, y: 0, color: rgb(0, 0, 0) }) }
        else if (it.type === 'cover') page.drawSvgPath(path(it, flip), { x: 0, y: 0, color: col })
        else if (it.type === 'picture') { const im = pics[it.img] ??= await doc.embedPng(await images[it.img].blob.arrayBuffer()), [x, y] = map([it.x, it.y + it.h]); page.drawImage(im, { x, y, width: it.w, height: it.h, rotate: degrees(r) }) }
        else if (it.type === 'text') {
          if (it.under) page.drawSvgPath(path({ type: 'box', ...it.under }, flip), { x: 0, y: 0, color: rgb(...rgbOf(it.under.color)) })
          const f = await font(it); it.text.split('\n').forEach((l, n) => { if (!l.trim()) return; const [x, y] = map([it.x, it.y + it.size * (ASC + n * LH)]); page.drawText(l, { x, y, size: it.size, font: f, color: col, rotate: degrees(r) }) })
        } else page.drawSvgPath(path(it, flip), { x: 0, y: 0, borderColor: col, borderWidth: it.width, borderLineCap: LineCapStyle.Round, ...(it.type === 'mark' ? { blendMode: BlendMode.Multiply } : {}) })
      }
    }
    return savePdf(doc)
  }
  async function save() {
    document.activeElement?.blur?.(); stopTyping()
    const dlg = h('dialog', { 'aria-label': 'Saving' }), box = h('.body.stack', { style: { paddingTop: '16px' } }); dlg.append(box); document.body.append(dlg); dlg.onclose = () => dlg.remove(); dlg.showModal()
    const blob = await working(box, ctx => build2(ctx.say))
    if (blob) { download(blob, name + ' edited.pdf'); dlg.close(); toast('Saved to your downloads') } else box.append(btn('Close', () => dlg.close()))
  }
  start?.length ? (zone(), open(start)) : zone()
  const warn = e => { if (undo.length) e.preventDefault() }
  addEventListener('beforeunload', warn)
  return { files: f => open(f), stop() { removeEventListener('keydown', keys); removeEventListener('beforeunload', warn); seen.disconnect(); sources.forEach(x => x.js.loadingTask.destroy()) }, _test: { build: () => build2(() => { }), state: () => ({ pages, sources, images }) } }
}

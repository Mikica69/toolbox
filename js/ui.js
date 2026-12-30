// Small building blocks for the pages.
import { mb, Cancelled } from './engine.js'
import { byId, detect, label, color } from './formats.js'

export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div')
  if (cls.length) e.className = cls.join(' ')
  if (props !== null && props !== undefined && (props.constructor !== Object || props instanceof Node)) { kids.unshift(props); props = null }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? e.style.setProperty(a, b) : e.style[a] = b
    else if (k === 'class') e.className += ' ' + v
    else if (k in e && !['list', 'form', 'width', 'height'].includes(k) || k === 'value') e[k] = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  e.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false).map(k => k instanceof Node ? k : String(k)))
  return e
}
const paths = {
  x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', down: 'M12 4v11m-5-4.5 5 5 5-5M5 20h14', up: 'M12 19V6m-6 5.5 6-6 6 6', left: 'M19 12H6m5.5-6-6 6 6 6', right: 'M5 12h13m-5.5-6 6 6-6 6', turn: 'M19.5 12a7.5 7.5 0 1 1-2.3-5.400M19.5 3v5h-5', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', undo: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9', redo: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h5', play: 'M8 5v14l11-7z', stop: 'M6 6h12v12H6z', send: 'M4 12h13m-6-6 6 6-6 6M20 5v14'
}
export const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<path d="${paths[n]}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`; return s }
export const btn = (text, onclick, o = {}) => h('button.btn' + (o.sm ? '.sm' : ''), { type: 'button', onclick, disabled: o.disabled, title: o.title }, o.icon && icon(o.icon), text)
export const iconBtn = (i, title, onclick) => h('button.btn.sm.ico', { type: 'button', onclick, title, 'aria-label': title }, icon(i))
export const go = (text, onclick) => h('button.go', { type: 'button', onclick }, text)

let toastEl, toastT
export function toast(text) { toastEl?.remove(); clearTimeout(toastT); toastEl = h('.toast', { role: 'status' }, text); document.body.append(toastEl); toastT = setTimeout(() => toastEl.remove(), 2400) }
export async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied') } catch { toast('The browser did not allow copying') } }
export function download(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name.split('/').at(-1) }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
export const errorText = e => e?.message || 'Something went wrong'

export function pick({ accept, multiple } = {}) { return new Promise(yes => { const i = h('input', { type: 'file', accept: accept ?? '', multiple: !!multiple, style: { display: 'none' } }); i.onchange = () => { yes([...i.files]); i.remove() }; i.oncancel = () => { yes([]); i.remove() }; document.body.append(i); i.click() }) }
// Folders can be dropped too.
export async function dropped(e) {
  const items = [...(e.dataTransfer?.items ?? [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean)
  if (!items.some(i => i.isDirectory)) return [...(e.dataTransfer?.files ?? [])]
  const out = []
  const walk = async en => {
    if (en.isFile) { const f = await new Promise((y, n) => en.file(y, n)); f.path = en.fullPath.slice(1); out.push(f) }
    else { const r = en.createReader(); for (;;) { const b = await new Promise((y, n) => r.readEntries(y, n)); if (!b.length) break; for (const x of b) await walk(x) } }
  }
  for (const i of items) await walk(i)
  return out
}

/* A list of choices. def: { id, name, type, values, def, min, max, step, hint, show(values) } */
export function form(defs, values, onchange = () => { }) {
  const box = h('.form'), show = []
  const refresh = () => show.forEach(([el, fn]) => el.hidden = !fn(values))
  const set = (id, v) => { values[id] = v; refresh(); onchange(id, v) }
  for (const d of defs) {
    if (values[d.id] === undefined) values[d.id] = d.def
    const v = values[d.id]
    let el
    if (d.type === 'toggle') el = h('label.check', h('input', { type: 'checkbox', checked: !!v, onchange: e => set(d.id, e.target.checked) }), d.name)
    else {
      let input, side
      if (d.type === 'select' || d.type === 'lang') {
        const vals = d.type === 'lang' ? [['eng', 'English'], ['srp_latn', 'Serbian (Latin)'], ['srp', 'Serbian (Cyrillic)'], ['srp_latn+eng', 'Serbian and English'], ['deu', 'German'], ['fra', 'French'], ['spa', 'Spanish'], ['ita', 'Italian']] : d.values
        if (d.type === 'lang') { try { values[d.id] = localStorage.lang || v } catch { } }
        input = h('select', { onchange: e => { if (d.type === 'lang') try { localStorage.lang = e.target.value } catch { } set(d.id, e.target.value) } }, vals.map(([a, b]) => h('option', { value: a }, b))); input.value = values[d.id]
      } else if (d.type === 'range') { side = h('output', (d.show2 ?? (x => x))(v)); input = h('input', { type: 'range', min: d.min, max: d.max, step: d.step ?? 1, value: v, oninput: e => { side.textContent = (d.show2 ?? (x => x))(+e.target.value); set(d.id, +e.target.value) } }) }
      else if (d.type === 'textarea') input = h('textarea', { rows: d.rows ?? 4, value: v ?? '', placeholder: d.hint ?? '', oninput: e => set(d.id, e.target.value) })
      else input = h('input', { type: d.type ?? 'text', value: v ?? '', min: d.min, max: d.max, step: d.step ?? (d.type === 'number' ? 'any' : undefined), placeholder: d.hint ?? '', autocomplete: d.type === 'password' ? 'new-password' : 'off', oninput: e => set(d.id, d.type === 'number' ? e.target.value === '' ? '' : +e.target.value : e.target.value) })
      el = h('label.f' + (d.wide || d.type === 'textarea' ? '.wide' : ''), h('span', d.name, side), input)
    }
    if (d.show) show.push([el, d.show])
    box.append(el)
  }
  refresh()
  return box
}

export function dropZone({ title = 'Drop files here', note, accept, multiple = true, onfiles }) {
  const z = h('.drop', { tabindex: 0, role: 'button' }, h('b', title), h('span.go', multiple ? 'Choose files' : 'Choose a file'), note && h('p.note', note))
  const ask = async () => { const f = await pick({ accept, multiple }); if (f.length) onfiles(f) }
  z.onclick = ask; z.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ask() } }
  return z
}
export function meter() {
  const bar = h('i'), box = h('.meter.wait', { role: 'progressbar' }, bar), text = h('span.note', { 'aria-live': 'polite' }, 'Starting')
  return { box, text, set(t, part) { if (t) text.textContent = t; if (part === undefined && t) { box.classList.add('wait'); bar.style.width = '' } else if (part !== undefined) { box.classList.remove('wait'); bar.style.width = Math.round(part * 100) + '%' } } }
}
// Runs work with a progress bar and a way out. Gives undefined when it was stopped or failed.
export async function working(place, fn) {
  const m = meter(), stop = new AbortController()
  const box = h('.stack', h('.bar', m.text, h('span.push'), btn('Stop', () => stop.abort(), { sm: true })), m.box)
  place.replaceChildren(box)
  try { const r = await fn({ say: m.set, signal: stop.signal }); box.remove(); return r }
  catch (e) { if (e?.name === 'Cancelled' || e instanceof Cancelled) box.replaceWith(h('p.note', 'Stopped')); else { console.error(e); box.replaceWith(h('p.bad', { role: 'alert' }, errorText(e))) } }
}

let send = () => { }
export const onSend = fn => send = fn // set by main.js: opens "use this in another tool"
const viewable = /^image\/(png|jpeg|webp|gif|svg|avif|bmp|x-icon)/
export function resultCard(f, before) {
  const id = detect(f.name), t = f.blob.type
  let see
  if (viewable.test(t) && f.blob.size < 60e6) see = h('.see', h('img', { src: URL.createObjectURL(f.blob), alt: '' }))
  else if (/^video\/(mp4|webm|quicktime|ogg)/.test(t)) see = h('.see', { style: { background: '#0e0b0a' } }, h('video', { src: URL.createObjectURL(f.blob), controls: true, preload: 'metadata' }))
  else see = h('.see.plain', { style: { '--k': color(id) } }, id ? label(id) : 'File')
  const less = before && f.blob.size < before ? `, ${Math.round(100 - f.blob.size / before * 100)}% smaller` : ''
  return h('.card', see, h('.txt', h('div', h('b', f.name), ' ', h('small', mb(f.blob.size) + less)), /^audio\//.test(t) && h('audio', { src: URL.createObjectURL(f.blob), controls: true }), f.note && h('small', f.note),
    h('.bar', h('button.btn.on.sm', { type: 'button', onclick: () => download(f.blob, f.name) }, icon('down'), 'Download'), btn('Use in…', () => send([f]), { sm: true, title: 'Open this file in another tool' }))))
}
export async function saveAll(files, name = 'toolbox') {
  const { pack } = await import('./convert.js')
  download(new Blob([await pack(files, 'zip')], { type: 'application/zip' }), name + '.zip')
}
export function results(files, { before, zipName } = {}) {
  const most = 60
  return h('.stack', files.length > 1 && h('.bar', h('button.btn.on', { type: 'button', onclick: () => saveAll(files, zipName) }, icon('down'), `Download all ${files.length} as a zip`)), h('.results', files.slice(0, most).map(f => resultCard(f, files.length === 1 ? before : 0))), files.length > most && h('p.note', `Showing the first ${most}. The zip has all of them.`))
}
export const accepts = kinds => kinds ? kinds.flatMap(k => byId[k] ? byId[k].ext : Object.values(byId).filter(f => f.kind === k && f.r).flatMap(f => f.ext)).filter(Boolean).map(e => '.' + e).join(',') : ''
export const fits = (file, kinds) => { if (!kinds) return true; const id = detect(file.name); return !!id && (kinds.includes(id) || kinds.includes(byId[id].kind)) }

/* Most tools: files in, a few choices, files out. */
export function fileTool(root, t, start = []) {
  let files = []
  const values = {}, body = h('.panel'), out = h('div', { 'aria-live': 'polite' })
  root.append(body)
  const zone = () => { body.replaceChildren(dropZone({ title: t.drop ?? (t.multiple ? 'Drop files here' : 'Drop a file here'), note: t.note, accept: accepts(t.kinds), multiple: !!t.multiple, onfiles: add })) }
  async function add(list) {
    const good = list.filter(f => fits(f, t.kinds))
    if (good.length < list.length) toast(good.length ? 'Some files are not the right type and were left out' : 'This tool needs a different type of file')
    if (!good.length) return
    files = t.multiple ? [...files, ...good] : [good[0]]
    await draw()
  }
  async function draw() {
    out.replaceChildren()
    if (!files.length) return zone()
    let extra = null
    if (t.preview) { body.replaceChildren(h('p.note', 'Opening')); try { extra = await t.preview(files, values, draw) } catch (e) { body.replaceChildren(h('p.bad', errorText(e)), btn('Choose another file', () => { files = []; draw() })); return } }
    const list = h('ul.files', files.map((f, i) => row(f, i))), defs = typeof t.options === 'function' ? t.options(files, values) : t.options ?? []
    const run = go(t.button ?? 'Start', async () => {
      if (t.min && files.length < t.min) return toast(`Add at least ${t.min} files`)
      run.disabled = true
      const r = await working(out, ctx => t.run(files, values, ctx))
      run.disabled = false
      if (r) out.replaceChildren(r instanceof Node ? r : results(r, { before: files.length === 1 ? files[0].size : 0, zipName: t.id }))
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    body.replaceChildren(...[!(extra && t.hideList) && list, extra, defs.length && form(defs, values, (id, v) => t.onchange?.(id, v, values)), h('.bar.end', run, t.multiple ? btn('Add more', async () => add(await pick({ accept: accepts(t.kinds), multiple: true })), { icon: 'plus' }) : btn('Choose another', async () => { const f = await pick({ accept: accepts(t.kinds) }); if (f.length) { files = []; add(f) } }), btn('Clear', () => { files = []; for (const k in values) delete values[k]; draw() })), h('div', { style: { height: '18px' } }), out].filter(Boolean))
  }
  let held = null
  function row(f, i) {
    const id = detect(f.name)
    const move = d => { const [x] = files.splice(i, 1); files.splice(i + d, 0, x); draw() }
    const li = h('li.file', { draggable: !!t.order && files.length > 1 }, h('span.tag', { style: { '--k': color(id) } }, id ? label(id) : 'File'), h('.who', h('b', f.name), h('small', mb(f.size))), h('.do', t.order && files.length > 1 && [i > 0 && iconBtn('up', 'Move up', () => move(-1)), i < files.length - 1 && iconBtn('down', 'Move down', () => move(1))], iconBtn('x', 'Take out', () => { files.splice(i, 1); draw() })))
    if (t.order) { li.ondragstart = () => { held = i; li.classList.add('drag') }; li.ondragend = () => { li.classList.remove('drag'); held = null }; li.ondragover = e => { if (held !== null) { e.preventDefault(); e.stopPropagation() } }; li.ondrop = e => { if (held === null) return; e.preventDefault(); e.stopPropagation(); const [x] = files.splice(held, 1); files.splice(i, 0, x); held = null; draw() } }
    return li
  }
  start.length ? add(start) : zone()
  return { files: add }
}
export const once = fn => { let r; return () => r ??= fn() }

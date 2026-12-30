import { h, btn, iconBtn, icon, go, toast, pick, dropped, form, fileTool, onSend, meter, download, saveAll, errorText, accepts } from './ui.js'
import { formats, byId, kinds, color, label, detect, targets, suggest, pairs } from './formats.js'
import { tools, toolById } from './tools.js'
import { mb } from './engine.js'
import { hero } from './hero.js'

const view = document.getElementById('view'), root = document.documentElement
let leave = null, takeFiles = null, waiting = []
const paint = c => { root.style.setProperty('--page', c); document.querySelector('meta[name=theme-color]').content = c }

/* ---------- finding things ---------- */
const alias = { word: 'docx', excel: 'xlsx', powerpoint: 'pptx', slides: 'pptx', jpeg: 'jpg', photo: 'jpg', iphone: 'heic', text: 'txt', markdown: 'md', ebook: 'epub', kindle: 'epub', latex: 'tex', tif: 'tiff', yml: 'yaml', subtitles: 'srt', tar: 'tar', icon: 'ico', website: 'html', image: 'png', picture: 'png', music: 'mp3', video: 'mp4', sheet: 'xlsx' }
const asFormat = w => byId[w] ? w : alias[w] ?? formats.find(f => f.ext.includes(w))?.id
function search(q) {
  const words = q.toLowerCase().replace(/[^\p{L}\p{N}. ]/gu, ' ').split(/\s+/).filter(w => w && !['to', 'into', 'as', 'a', 'the', 'convert', 'converter', 'in', 'u'].includes(w)), hits = []
  if (!words.length) return tools.map(t => ({ t, s: 1 }))
  const fs = words.map(asFormat).filter(Boolean)
  if (fs.length >= 2 && targets(fs[0]).includes(fs[1])) hits.push({ c: [fs[0], fs[1]], s: 99 })
  else if (fs.length === 1 && words.length === 1) { const f = fs[0]; if (byId[f].r) for (const t of [suggest(f), ...targets(f)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 5)) hits.push({ c: [f, t], s: 6 }); if (byId[f].w && !byId[f].r) hits.push({ c: ['pdf', f], s: 6 }) }
  for (const t of tools) { const name = t.name.toLowerCase(), all = `${name} ${t.about} ${t.words} ${kinds[t.kind].name}`.toLowerCase(); if (words.every(w => all.includes(w))) hits.push({ t, s: 5 + words.reduce((n, w) => n + (name.startsWith(w) ? 5 : name.includes(w) ? 3 : 0), 0) }) }
  return hits.sort((a, b) => b.s - a.s)
}
function pop(content, label2) { const d = h('dialog', { 'aria-label': label2 }, content); document.body.append(d); d.onclick = e => { if (e.target === d) d.close() }; d.onclose = () => d.remove(); d.showModal(); return d }
export function openSearch(files) {
  let on = 0, items = []
  const list = h('.hits'), input = h('input', { placeholder: files ? 'Use this file in…' : 'Try "pdf to word" or "shrink"', 'aria-label': 'Search', autocomplete: 'off' })
  const id = files && detect(files[0].name), kind = byId[id]?.kind
  const draw = () => {
    items = search(input.value)
    if (files) items = [...(input.value ? items : [{ conv: 1 }, ...items])].filter(x => x.conv || x.c?.[0] === id || x.t?.takes && (x.t.takes.includes('any') || x.t.takes.includes(kind)))
    items = items.slice(0, 60); on = 0
    list.replaceChildren(...items.map((x, i) => { const c = x.c ? color(x.c[1]) : kinds[x.t?.kind ?? kind ?? 'any'].color; return h('a.hit' + (i ? '' : '.on'), { href: x.c ? `#/${x.c[0]}-to-${x.c[1]}` : x.conv ? '#/convert' : '#/' + x.t.id, onclick: () => { if (files) waiting = files.map(f => f instanceof File ? f : new File([f.blob], f.name.split('/').at(-1), { type: f.blob.type })); d.close(); if (files && location.hash === (x.conv ? '#/convert' : '#/' + x.t?.id)) route() } }, h('span.tag', { style: { '--k': c } }, x.c ? label(x.c[1]) : x.conv ? 'Convert' : kinds[x.t.kind].name), h('span', h('b', x.c ? `${label(x.c[0])} to ${label(x.c[1])}` : x.conv ? 'Convert to another format' : x.t.name), h('small', x.c ? byId[x.c[1]].about : x.conv ? 'Any format that fits' : x.t.about))) }))
    if (!items.length) list.append(h('p.note', 'Nothing with those words. Try a format like "png" or an action like "merge".'))
  }
  input.oninput = draw
  input.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list.children[on]?.classList.remove('on'); on = Math.max(0, Math.min(items.length - 1, on + (e.key === 'ArrowDown' ? 1 : -1))); list.children[on]?.classList.add('on'); list.children[on]?.scrollIntoView({ block: 'nearest' }) } else if (e.key === 'Enter') { e.preventDefault(); list.children[on]?.click?.() } }
  const d = pop([h('.head', input, iconBtn('x', 'Close', () => d.close())), h('.body', list)], 'Search')
  draw(); input.focus()
}
onSend(openSearch)
// Shows formats by family and gives the chosen one.
export function pickFormat(title, ids, done) {
  const box = h('.kinds'), input = h('input', { placeholder: title, 'aria-label': title, autocomplete: 'off' })
  const draw = () => {
    const q = input.value.toLowerCase().trim(), ok = ids.filter(i => !q || i.includes(q) || label(i).toLowerCase().includes(q) || byId[i].about.toLowerCase().includes(q) || byId[i].ext.some(e => e.startsWith(q)) || alias[q] === i)
    box.replaceChildren(...[...new Set(ok.map(i => byId[i].kind))].map(k => h('section', h('h3', kinds[k].name), h('.chips', ok.filter(i => byId[i].kind === k).map(i => h('button.tag', { type: 'button', style: { '--k': kinds[k].color }, title: byId[i].about, onclick: () => { d.close(); done(i) } }, label(i)))))))
    if (!ok.length) box.append(h('p.note', 'No format like that here.'))
  }
  input.oninput = draw; input.onkeydown = e => { if (e.key === 'Enter') box.querySelector('.tag')?.click() }
  const d = pop([h('.head', input, iconBtn('x', 'Close', () => d.close())), h('.body', box)], title)
  draw(); input.focus()
}

/* ---------- pages ---------- */
const title = t => document.title = t ? `${t} | Toolbox` : 'Toolbox: turn any file into any other'
function directory(open) {
  const order = ['pdf', 'image', 'video', 'audio', 'archive', 'data', 'any'], names = { data: 'Text', archive: 'Files', image: 'Pictures' }
  return h('section.dir', h(open ? 'h1.big' : 'h2.big', 'All the tools'), h('.posters', order.map(k => h('section.poster', { style: { '--k': kinds[k].color } }, h('h2', names[k] ?? kinds[k].name), h('ul', k === 'pdf' && [['pdf-to-docx', 'PDF to Word', 'Text you can change again'], ['docx-to-pdf', 'Word to PDF', 'Looks the same everywhere']].map(([a, b, c]) => h('li', h('a', { href: '#/' + a }, h('b', b), h('span', c)))), tools.filter(t => t.kind === k).map(t => h('li', h('a', { href: '#/' + t.id }, h('b', t.name), h('span', t.about)))))))))
}
function home() {
  title(); paint(color('pdf'))
  const hr = hero({ pickFormat, choose: async (from, to) => { const f = await pick({ multiple: true }); if (f.length) { waiting = f; prefer = to; location.hash = '#/convert' } }, open: (from, to) => location.hash = `#/${from}-to-${to}`, paint, count: pairs() })
  view.replaceChildren(hr.el, directory())
  hr.start()
  takeFiles = f => { waiting = f; prefer = hr.to(); location.hash = '#/convert' }
  leave = hr.stop
}
let prefer = null

function converter(from, to) {
  const wantTo = to ?? prefer; prefer = null
  const heading = from ? `${label(from)} to ${label(to)}` : 'Convert anything'
  title(heading); paint(color(to ?? wantTo ?? 'pdf'))
  let rows = [], busy = false
  const options = {}, body = h('.panel')
  view.replaceChildren(h('.page', h('h1.big', heading), h('p.about', from ? about(from, to) : `Drop in any mix of files and pick what each one should become. ${formats.filter(f => f.r).length} formats go in, ${formats.filter(f => f.w).length} come out.`), body, from && h('p', { style: { margin: '22px 0 0', fontWeight: 600 } }, 'Also from ' + label(from) + ': ', [...new Set([suggest(from), ...targets(from)])].filter(x => x !== to).slice(0, 12).flatMap((x, i) => [i ? ', ' : '', h('a', { href: `#/${from}-to-${x}` }, label(x))]))))
  const key = r => (r.from ?? '?') + '>' + r.to
  function add(files) {
    for (const f of files) { const id = detect(f.name), t = targets(id); rows.push({ file: f, from: id, to: wantTo && t.includes(wantTo) ? wantTo : suggest(id), state: '' }) }
    draw()
  }
  function draw() {
    if (!rows.length) return body.replaceChildren(dropBox())
    const groups = [...new Set(rows.map(key))], left = rows.some(r => !r.done)
    body.replaceChildren(h('ul.files', rows.map(row)),
      ...groups.map(g => { const [a, b] = g.split('>'), defs = optionsNow?.(a === '?' ? null : a, b) ?? []; if (canJoin(g)) defs.unshift({ id: 'join', name: 'Put them all in one PDF', type: 'toggle', def: byId[a]?.kind === 'image' }); return defs.length ? h('section', { style: { margin: '22px 0' } }, groups.length > 1 && h('h2', `${a === '?' ? 'Other' : label(a)} to ${label(b)}`), form(defs, options[g] ??= {}, () => { rows.forEach(r => { if (key(r) === g) { r.done = null; r.state = '' } }); again() })) : null }).filter(Boolean),
      h('.bar.end', Object.assign(go(busy ? 'Working' : left ? 'Convert' : 'Done', run), { disabled: busy || !left }), rows.some(r => r.done) && rows.reduce((n, r) => n + (r.done?.length ?? 0), 0) > 1 && h('button.btn.on', { type: 'button', onclick: () => saveAll(rows.flatMap(r => r.done ?? []), 'converted') }, icon('down'), 'Download all'), !busy && btn('Add files', async () => add(await pick({ multiple: true })), { icon: 'plus' }), !busy && btn('Clear', () => { rows = []; draw() }), busy && btn('Stop', () => busy.abort())))
  }
  const again = () => { const b = body.querySelector('.go'); if (b && !busy) { b.disabled = false; b.textContent = 'Convert' } }
  const canJoin = g => g.endsWith('>pdf') && !g.startsWith('?') && rows.filter(r => r.to === 'pdf').length > 1 && key(rows.find(r => r.to === 'pdf')) === g
  function row(r) {
    return r.el = h('li.file', h('span.tag', { style: { '--k': color(r.from) } }, r.from ? label(r.from) : 'File'), h('.who', h('b', r.file.name), h('small' + (r.bad ? '.bad' : ''), r.bad ?? (r.state || mb(r.file.size) + (r.from ? '' : ', a type that can only be packed')))), h('.do', h('span.arrow', 'to'), h('button.tag', { type: 'button', style: { '--k': color(r.to) }, disabled: !!busy, onclick: () => pickFormat(`Turn ${r.from ? label(r.from) : 'it'} into…`, targets(r.from), t => { const same = rows.filter(x => x.from === r.from && x.to === r.to && !x.done); (same.length > 1 ? same : [r]).forEach(x => { x.to = t; x.done = x.bad = null; x.state = '' }); paint(color(t)); draw() }) }, label(r.to)), !busy && iconBtn('x', 'Take out', () => { rows = rows.filter(x => x !== r); draw() })),
      r.meter?.box, r.done && h('ul.outs', r.done.slice(0, 40).map(f => h('li.outrow', h('span', f.name), h('small', mb(f.blob.size)), btn('Use in…', () => openSearch([f]), { sm: true }), h('button.btn.on.sm', { type: 'button', onclick: () => download(f.blob, f.name) }, icon('down'), 'Download'))), r.done.length > 40 && h('li.note', `and ${r.done.length - 40} more in "Download all"`)))
  }
  async function run() {
    const { convert } = await import('./convert.js'), stop = busy = new AbortController(), join = rows.filter(r => r.to === 'pdf'), all = join.length > 1 && options[key(join[0])]?.join
    for (const r of rows) {
      if (r.done || stop.signal.aborted) continue
      r.bad = null; r.meter = meter(); draw()
      const small = () => r.el.querySelector('.who small')
      try { r.done = await convert(r.file, r.from, r.to, { ...options[key(r)] }, { signal: stop.signal, say: (t, p) => { r.meter.set(t, p); if (t) { r.state = t; const s = small(); if (s) s.textContent = t } } }); r.state = `${mb(r.file.size)}, done` }
      catch (e) { r.state = ''; if (e.name === 'Cancelled') r.state = 'Stopped'; else { console.error(e); r.bad = errorText(e) } }
      r.meter = null
    }
    if (all && join.every(r => r.done)) {
      try { const { pdfLib, loadPdf, savePdf } = await import('./pdf.js'), out = await (await pdfLib()).PDFDocument.create(); for (const r of join) for (const f of r.done) { const d = await loadPdf(f.blob); (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p)) } const blob = await savePdf(out); join.forEach((r, i) => { if (i) r.done = []; r.state = i ? 'Went into the first one' : 'All together' }); join[0].done = [{ name: 'together.pdf', blob }] } catch (e) { toast(errorText(e)) }
    }
    busy = false; draw()
  }
  const dropBox = () => { const z = h('.drop', { tabindex: 0, role: 'button' }, h('b', from ? `Drop ${label(from)} files here` : 'Drop files here'), h('span.go', 'Choose files'), h('p.note', 'They stay on your computer. Nothing is uploaded.')); const ask = async () => { const f = await pick({ multiple: true, accept: from ? accepts([from]) : '' }); if (f.length) add(f) }; z.onclick = ask; z.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ask() } }; return z }
  let optionsNow = null
  import('./convert.js').then(m => { optionsNow = m.optionsFor; if (rows.length) draw() })
  takeFiles = add
  leave = () => busy?.abort?.()
  const w = waiting; waiting = []
  w.length ? add(w) : draw()
}
const about = (a, b) => {
  const x = byId[a], y = byId[b]
  if (a === 'pdf' && y.kind === 'doc') return `Gets the text, headings, tables and pictures out of a PDF and builds a new file from them. Scanned pages are read too. The layout can differ from the original.`
  if (b === 'pdf' && x.kind === 'doc') return `Makes a clean PDF with text you can select. Fancy layouts, like text boxes and columns, can come out simpler than in the original.`
  return `${x.about} in, ${y.about.toLowerCase().replace(/^(\w)/, m => m)} out. Free, for as many files as you like.`
}
async function toolPage(t) {
  title(t.name); paint(kinds[t.kind].color)
  const box = h('div'); view.replaceChildren(h('.page', h('h1.big', t.name), h('p.about', t.about + '.'), box))
  const files = waiting; waiting = []
  try {
    const m = await import(`./tools/${t.file}.js`), it = m.default[t.id]
    if (view.querySelector('.page')?.lastChild !== box) return
    const api = typeof it === 'function' ? await it(box, files) : fileTool(box, { id: t.id, kinds: t.takes?.includes('any') ? null : t.takes, ...it }, files)
    takeFiles = api?.files ?? null; leave = api?.stop ?? null
  } catch (e) { console.error(e); box.replaceChildren(h('.panel', h('p.bad', 'This tool could not be loaded. Check your connection and reload the page.'))) }
}
async function licenses() {
  title('Built with'); paint(color('zip'))
  const list = h('table.plain', h('tr', h('th', 'Project'), h('th', 'License')))
  view.replaceChildren(h('.page', h('h1.big', 'Built with'), h('p.about', 'Toolbox stands on these free projects.'), h('.panel', list, h('p', { style: { marginTop: '16px' } }, h('a', { href: 'vendor/LICENSES.txt' }, 'Full license texts')))))
  for (const r of await (await fetch('vendor/licenses.json')).json()) list.append(h('tr', h('td', h('a', { href: r.url }, r.name), ' ' + r.version), h('td', r.license)))
}
function route() {
  leave?.(); leave = takeFiles = null
  document.querySelectorAll('dialog').forEach(d => d.close())
  const p = decodeURIComponent(location.hash.replace(/^#\/?/, '')), m = /^(\w+)-to-(\w+)$/.exec(p)
  scrollTo(0, 0)
  if (!p) home()
  else if (p === 'tools') { title('All tools'); paint(color('pdf')); view.replaceChildren(directory(true)) }
  else if (p === 'convert') converter()
  else if (p === 'licenses') licenses()
  else if (toolById[p]) toolPage(toolById[p])
  else if (m && byId[m[1]] && targets(m[1]).includes(m[2])) converter(m[1], m[2])
  else view.replaceChildren(h('.page', h('h1.big', 'Not here'), h('p.about', 'This page does not exist.'), h('a.go', { href: '#/' }, 'To the start')))
}
addEventListener('hashchange', route)

/* ---------- drop anywhere, search anywhere ---------- */
const cover = document.getElementById('cover')
let depth = 0
const isFiles = e => e.dataTransfer?.types.includes('Files')
addEventListener('dragenter', e => { if (isFiles(e)) { depth++; cover.hidden = false } })
addEventListener('dragleave', e => { if (isFiles(e) && --depth <= 0) { depth = 0; cover.hidden = true } })
addEventListener('dragover', e => { if (isFiles(e)) e.preventDefault() })
addEventListener('drop', async e => { if (!isFiles(e)) return; e.preventDefault(); depth = 0; cover.hidden = true; const f = await dropped(e); if (!f.length) return; if (takeFiles) takeFiles(f); else { waiting = f; location.hash = '#/convert' } })
addEventListener('paste', e => { if (e.target.closest?.('input, textarea, [contenteditable]')) return; const f = [...(e.clipboardData?.files ?? [])]; if (f.length) { e.preventDefault(); if (takeFiles) takeFiles(f); else { waiting = f; location.hash = '#/convert' } } })
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) openSearch() } })
document.getElementById('find').onclick = () => openSearch()
route()
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { }) // works without it too

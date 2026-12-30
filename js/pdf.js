// Reading and writing PDF files.
import { base, Cancelled } from './engine.js'

let reader
export const pdfjs = () => reader ??= import('../vendor/pdfjs/pdf.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = base + 'vendor/pdfjs/pdf.worker.mjs'; return m })
export const PasswordNeeded = class extends Error { constructor(wrong) { super(wrong ? 'That password is wrong' : 'This PDF needs a password'); this.name = 'PasswordNeeded' } }

export async function openPdf(data, password) {
  const lib = await pdfjs()
  const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data.slice()
  try {
    return await lib.getDocument({ data: bytes, password, cMapUrl: base + 'vendor/pdfjs/cmaps/', standardFontDataUrl: base + 'vendor/pdfjs/standard_fonts/', wasmUrl: base + 'vendor/pdfjs/wasm/', iccUrl: base + 'vendor/pdfjs/iccs/', isEvalSupported: false, fontExtraProperties: true }).promise
  } catch (e) {
    if (e?.name === 'PasswordException') throw new PasswordNeeded(e.code === 2)
    throw new Error('This PDF could not be opened. It may be damaged.')
  }
}
export async function drawPage(page, scale, { background = '#ffffff', canvas = document.createElement('canvas'), rotation, intent = 'print', forms = true } = {}) {
  const lib = await pdfjs()
  const view = page.getViewport({ scale, ...(rotation === undefined ? {} : { rotation }) }), most = Math.sqrt(120e6 / (view.width * view.height))
  const vp = most < 1 ? page.getViewport({ scale: scale * most, ...(rotation === undefined ? {} : { rotation }) }) : view
  canvas.width = Math.max(1, Math.round(vp.width)); canvas.height = Math.max(1, Math.round(vp.height))
  await page.render({ canvas, viewport: vp, background, intent, annotationMode: forms ? lib.AnnotationMode.ENABLE : lib.AnnotationMode.DISABLE }).promise
  return canvas
}
export const toBlob = (canvas, type = 'image/png', quality = 0.9) => new Promise((yes, no) => canvas.toBlob(b => b ? yes(b) : no(new Error('This picture is too big for the browser')), type, quality))

// "1-3, 7, 9-" becomes [1,2,3,7,9,10...]
export function pageList(text, count) {
  if (!text?.trim()) return Array.from({ length: count }, (_, i) => i + 1)
  const out = []
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d*)(-|–)?(\d*)$/.exec(part)
    if (!m || !m[1] && !m[3]) throw new Error(`"${part}" is not a page. Write pages like 1-3, 7`)
    const a = m[1] ? +m[1] : 1, b = m[2] ? m[3] ? +m[3] : count : a
    if (a < 1 || b < 1 || a > count || b > count) throw new Error(`This PDF has ${count} ${count === 1 ? 'page' : 'pages'}, so "${part}" is not there`)
    if (a <= b) for (let i = a; i <= b; i++) out.push(i); else for (let i = a; i >= b; i--) out.push(i)
  }
  return out
}

/* ---------- reading the words and guessing the layout ---------- */
const median = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function pieces(page, wantImages) {
  const vp = page.getViewport({ scale: 1 }), content = await page.getTextContent(), lib = await pdfjs()
  let ops = null
  try { ops = await page.getOperatorList() } catch { }
  const fonts = {}
  for (const n of Object.keys(content.styles)) {
    let name = ''
    try { name = page.commonObjs.has(n) ? page.commonObjs.get(n)?.name ?? '' : '' } catch { }
    fonts[n] = { bold: /bold|black|heavy|semibold|demi/i.test(name), italic: /italic|oblique/i.test(name), mono: /mono|courier|consol/i.test(name + content.styles[n].fontFamily) }
  }
  const items = []
  for (const it of content.items) {
    if (!it.str || !it.str.trim() && it.width < 0.1) continue
    const t = lib.Util.transform(vp.transform, it.transform), size = Math.hypot(t[2], t[3])
    if (Math.abs(t[1]) > Math.abs(t[0]) || !size) continue // sideways text would only make a mess
    items.push({ text: it.str, x: t[4], y: t[5], w: it.width, size, ...fonts[it.fontName] })
  }
  const images = []
  if (wantImages && ops) {
    const O = lib.OPS, stack = []
    let m = [1, 0, 0, 1, 0, 0]
    for (let i = 0; i < ops.fnArray.length; i++) {
      const f = ops.fnArray[i], a = ops.argsArray[i]
      if (f === O.save) stack.push(m)
      else if (f === O.restore) m = stack.pop() ?? m
      else if (f === O.transform) m = lib.Util.transform(m, a)
      else if (f === O.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = lib.Util.transform(m, a[0]) }
      else if (f === O.paintFormXObjectEnd) m = stack.pop() ?? m
      else if (f === O.paintImageXObject) {
        const t = lib.Util.transform(vp.transform, m), w = Math.hypot(t[0], t[1]), h = Math.hypot(t[2], t[3])
        if (w < 14 || h < 14) continue
        const xs = [t[4], t[4] + t[0], t[4] + t[2], t[4] + t[0] + t[2]], ys = [t[5], t[5] + t[1], t[5] + t[3], t[5] + t[1] + t[3]]
        images.push({ id: a[0], x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) })
      }
    }
  }
  return { items, images, width: vp.width, height: vp.height }
}
export async function imageOf(page, id) {
  const store = id.startsWith('g_') ? page.commonObjs : page.objs
  const o = await Promise.race([new Promise(r => { try { store.get(id, r) } catch { r(null) } }), new Promise(r => setTimeout(r, 4000, null))])
  if (!o) return null
  const c = document.createElement('canvas'); c.width = o.width; c.height = o.height
  const g = c.getContext('2d')
  if (o.bitmap) g.drawImage(o.bitmap, 0, 0)
  else if (o.data) {
    const n = o.width * o.height, d = g.createImageData(o.width, o.height), s = o.data
    if (s.length >= n * 4) d.data.set(s.subarray(0, n * 4))
    else if (s.length >= n * 3) for (let i = 0; i < n; i++) { d.data[i * 4] = s[i * 3]; d.data[i * 4 + 1] = s[i * 3 + 1]; d.data[i * 4 + 2] = s[i * 3 + 2]; d.data[i * 4 + 3] = 255 }
    else { const row = (o.width + 7) >> 3; for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const v = s[y * row + (x >> 3)] >> (7 - (x & 7)) & 1 ? 255 : 0, i = (y * o.width + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 } }
    g.putImageData(d, 0, 0)
  } else return null
  return c
}

// Words on one height become a line; big gaps split it into cells.
export function linesOf(items) {
  const rows = []
  for (const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const r = rows.findLast(r => Math.abs(r.y - it.y) < Math.min(r.size, it.size) * 0.45)
    if (r) { r.items.push(it); r.size = Math.max(r.size, it.size) } else rows.push({ y: it.y, size: it.size, items: [it] })
  }
  const segs = []
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x)
    let s = null
    for (const it of r.items) {
      const gap = s ? it.x - s.right : 0
      if (!s || gap > Math.max(it.size, s.size) || !it.text.trim() && it.w > it.size) { if (!it.text.trim()) { if (s) s.closed = true; continue } s = { y: r.y, x: it.x, right: it.x, size: 0, runs: [], text: '' }; segs.push(s) }
      if (gap > it.size * 0.17 && s.text && !s.text.endsWith(' ') && !it.text.startsWith(' ')) { s.text += ' '; s.runs.at(-1).text += ' ' }
      s.text += it.text; s.right = Math.max(s.right, it.x + it.w); if (it.text.trim()) s.size = Math.max(s.size, it.size)
      const last = s.runs.at(-1)
      if (last && last.bold === it.bold && last.italic === it.italic) last.text += it.text; else s.runs.push({ text: it.text, bold: it.bold, italic: it.italic })
    }
  }
  return segs.filter(s => s.text.trim())
}
// Newspaper columns: read the left one first, then the right one.
function readingOrder(segs, width) {
  if (segs.length < 10) return [segs]
  let best = null
  for (let x = width * 0.3; x <= width * 0.7; x += width / 100) {
    const cross = segs.filter(s => s.x < x - 1 && s.right > x + 1).length, left = segs.filter(s => s.right <= x + 1), right = segs.filter(s => s.x >= x - 1)
    if (cross > segs.length * 0.25 || left.length < 5 || right.length < 5 || median(left.map(s => s.text.length)) < 18 || median(right.map(s => s.text.length)) < 18) continue
    if (!best || cross < best.cross || cross === best.cross && Math.abs(x - width / 2) < Math.abs(best.x - width / 2)) best = { x, cross }
  }
  if (!best) return [segs]
  const out = []
  let l = [], r = [], wide = []
  const flush = () => { if (l.length) out.push(l); if (r.length) out.push(r); l = []; r = [] }
  for (const s of segs) if (s.x < best.x - 1 && s.right > best.x + 1) { flush(); wide.push(s) } else { if (wide.length) { out.push(wide); wide = [] } (s.right <= best.x + 1 ? l : r).push(s) }
  flush(); if (wide.length) out.push(wide)
  return out
}
const rowsOf = segs => { const rows = []; for (const s of segs) { const r = rows.at(-1); if (r && Math.abs(r[0].y - s.y) < s.size * 0.45) r.push(s); else rows.push([s]) } return rows }
function columnsOf(rows) {
  const spans = rows.flat().map(s => [s.x, s.right]).sort((a, b) => a[0] - b[0]), cols = []
  for (const [a, b] of spans) { const c = cols.at(-1); if (c && a < c[1] - 1) c[1] = Math.max(c[1], b); else cols.push([a, b]) }
  return cols
}
const cells = (row, cols) => { const out = cols.map(() => []); for (const s of row) { let i = cols.findIndex(c => s.x < c[1] - 0.5 && s.right > c[0]); out[i < 0 ? 0 : i].push(s) } return out }
const runsHtml = runs => runs.map(r => { let t = esc(r.text); if (!t.trim()) return t; if (r.italic) t = `<em>${t}</em>`; if (r.bold) t = `<strong>${t}</strong>`; return t }).join('')
const bullet = /^\s*[•●○◦▪■‣⁃·\uF0B7]\s*/

function layout(blocks, body, heads, wideText) {
  const out = []
  let para = null, list = false
  const end = () => { if (para) { const lv = heads.indexOf(Math.round(para.size)); const tag = para.li ? 'li' : lv >= 0 && para.text.length < 200 ? 'h' + (lv + 1) : 'p'; if (tag === 'li' && !list) { out.push({ y: para.y, html: '<ul>' }); list = true } if (tag !== 'li' && list) { out.push({ y: para.y, html: '</ul>' }); list = false } out.push({ y: para.y, html: `<${tag}>${tag[0] === 'h' ? esc(para.text.trim()) : runsHtml(para.runs)}</${tag}>`, text: para.text.trim(), tag }) } para = null }
  const rows = rowsOf(blocks)
  for (let i = 0; i < rows.length; i++) {
    // A table: a few rows in a line that all have more than one cell, sitting under each other.
    let n = i
    while (n < rows.length && (rows[n].length > 1 || n > i && n + 1 < rows.length && rows[n + 1].length > 1 && rows[n][0].x > rows[i][0].x) && (n === i || rows[n][0].y - rows[n - 1][0].y < Math.max(rows[n][0].size, 8) * 4)) n++
    if (n - i >= 2) {
      const part = rows.slice(i, n), cols = columnsOf(part)
      if (cols.length > 1) {
        end(); if (list) { out.push({ y: part[0][0].y, html: '</ul>' }); list = false }
        const data = part.map(r => cells(r, cols))
        out.push({ y: part[0][0].y, table: data.map(r => r.map(c => c.map(s => s.text.trim()).join(' '))), html: '<table>' + data.map((r, k) => '<tr>' + r.map(c => { const t = k ? 'td' : 'th'; return `<${t}>${k ? c.map(s => runsHtml(s.runs)).join(' ') : esc(c.map(s => s.text.trim()).join(' '))}</${t}>` }).join('') + '</tr>').join('') + '</table>' })
        i = n - 1; continue
      }
    }
    for (const s of rows[i].length > 1 ? [{ ...rows[i][0], right: rows[i].at(-1).right, text: rows[i].map(s => s.text.trim()).join('   '), runs: rows[i].flatMap((s, k) => k ? [{ text: '   ' }, ...s.runs] : s.runs) }] : rows[i]) {
      const li = bullet.test(s.text), gap = para ? s.y - para.last : 0
      const runs = s.runs.map(r => ({ ...r }))
      if (li) { let cut = bullet.exec(s.text)[0].length; for (const r of runs) { const k = Math.min(cut, r.text.length); r.text = r.text.slice(k); cut -= k } }
      const joins = para && !li && Math.abs(s.size - para.size) < 0.8 && gap > 0 && gap < para.size * 1.75 && (para.gap ? gap < para.gap * 1.25 : true) && (para.li || Math.abs(s.x - para.x) < s.size * 1.2 || para.lines === 1) && (para.right > wideText * 0.8 || heads.includes(Math.round(s.size)) || /^[\p{Ll}\d(,]/u.test(s.text) && para.right > wideText * 0.55) && !/^\s*(\d+[.)]|[a-z]\))\s/.test(s.text)
      if (joins) {
        const last = para.runs.at(-1)
        if (/\p{L}-$/u.test(last.text) && /^\p{Ll}/u.test(s.text)) { last.text = last.text.slice(0, -1); para.text = para.text.slice(0, -1) } else { last.text = last.text.trimEnd() + ' '; para.text = para.text.trimEnd() + ' ' }
        para.runs.push(...runs); para.text += s.text; para.gap ||= gap; para.last = s.y; para.right = s.right; para.lines++; if (para.lines === 2) para.x = s.x
      } else { end(); para = { y: s.y, last: s.y, x: s.x, right: s.right, size: s.size, runs, text: li ? s.text.replace(bullet, '') : s.text, li, lines: 1, gap: 0 } }
    }
  }
  end(); if (list) out.push({ y: 1e9, html: '</ul>' })
  return out
}

// Words found in a picture, placed as if they were text on a page of `width` points.
function wordItems(words, scale) {
  words = words.filter(w => !/^[|_]+$/.test(w.text.trim()))
  const sizes = words.map(w => (w.base.y1 - w.base.y0) * scale * 0.88), body = median(sizes)
  return words.map((w, i) => ({ text: w.text, x: w.x0 * scale, y: w.base.y1 * scale, w: (w.x1 - w.x0) * scale, size: sizes[i] < body * 1.3 ? body : sizes[i], bold: false, italic: false }))
}
export function wordsToHtml(words, width) {
  const p = { segs: linesOf(wordItems(words, 595 / width)), width: 595 }
  if (!p.segs.length) return ''
  const body = median(p.segs.map(s => s.size)), heads = [...new Set(p.segs.map(s => Math.round(s.size)))].filter(s => s > body * 1.3).sort((a, b) => b - a).slice(0, 3)
  return readingOrder(p.segs, 595).flatMap(b => layout(b, body, heads, Math.max(...b.map(s => s.right)))).map(b => b.html).join('\n')
}

// Turns a PDF into web page code that the document engine can turn into anything.
export async function pdfToHtml(doc, { pages, images = true, ocr, ctx = {} } = {}) {
  const list = pages ?? pageList('', doc.numPages), all = []
  for (const n of list) {
    if (ctx.signal?.aborted) throw new Cancelled()
    ctx.say?.(`Reading page ${n} of ${doc.numPages}`, all.length / list.length)
    const page = await doc.getPage(n), p = await pieces(page, images)
    p.n = n; p.segs = linesOf(p.items)
    p.scanned = p.segs.reduce((s, x) => s + x.text.trim().length, 0) < 8
    if (images && !p.scanned) for (const im of p.images) { const c = await imageOf(page, im.id); if (c) { const alpha = c.width * c.height < 4e6 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v < 250); im.src = c.toDataURL(alpha ? 'image/png' : 'image/jpeg', 0.88) } }
    if (p.scanned && ocr) {
      const blank = page.getAnnotations ? !(await page.getOperatorList()).fnArray.length : false
      if (!blank) { const words = await ocr(await drawPage(page, 200 / 72), n); p.items = wordItems(words, 72 / 200); p.segs = linesOf(p.items) }
    }
    page.cleanup()
    all.push(p)
  }
  const count = {}
  for (const p of all) for (const s of p.segs) count[Math.round(s.size)] = (count[Math.round(s.size)] ?? 0) + s.text.length
  const body = +(Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11)
  const heads = Object.keys(count).map(Number).filter(s => s > body * 1.15).sort((a, b) => b - a).slice(0, 4)
  let html = ''
  const tables = []
  for (const p of all) {
    const out = readingOrder(p.segs, p.width).map(b => layout(b, body, heads, Math.max(...b.map(s => s.right))))
    for (const im of p.images.filter(i => i.src)) { const block = out.findLast(b => b[0] && b[0].y <= im.y + 2) ?? out[0]; const node = { y: im.y, html: `<p><img src="${im.src}" width="${Math.round(im.w * 96 / 72)}" height="${Math.round(im.h * 96 / 72)}"></p>` }; if (!block) out.push([node]); else { let k = block.findIndex(b => b.y > im.y); if (k < 0) k = block.length; while (k > 0 && k < block.length && (block[k].tag === 'li' || block[k].html === '</ul>')) k++; block.splice(k, 0, node) } }
    html += out.flat().map(b => b.html).join('\n') + '\n'
    const rows = rowsOf(p.segs), cols = columnsOf(rows.filter(r => r.length > 1))
    tables.push({ name: 'Page ' + p.n, rows: rows.map(r => r.length === 1 && !cols.some(c => r[0].x < c[1] && r[0].right > c[0] && r[0].right - r[0].x < (c[1] - c[0]) * 1.3) || !cols.length ? r.map(s => s.text.trim()) : cells(r, cols).map(c => c.map(s => s.text.trim()).join(' '))) })
  }
  return { html, tables, scanned: all.some(p => p.scanned), empty: !html.trim() }
}

/* ---------- writing ---------- */
let writer
export const pdfLib = () => writer ??= import('../vendor/pdf-lib.js')
export async function loadPdf(data, password) {
  const { PDFDocument } = await pdfLib()
  const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data
  try { return await PDFDocument.load(bytes, { password, updateMetadata: false, throwOnInvalidObject: false }) }
  catch (e) { if (/encrypt|password/i.test(e.message)) throw new PasswordNeeded(!!password); throw new Error('This PDF could not be opened. It may be damaged.') }
}
export const savePdf = async (doc, options) => new Blob([await doc.save(options)], { type: 'application/pdf' })
const scripts = {}
export const script = path => scripts[path] ??= new Promise((yes, no) => { const s = document.createElement('script'); s.src = base + path; s.onload = yes; s.onerror = () => { delete scripts[path]; no(new Error('Part of the site could not be loaded. Check your connection.')) }; document.head.append(s) })
export async function unicodeFont(doc, file = 'NotoSans_400Regular') {
  await script('vendor/fontkit.js')
  doc.registerFontkit(window.fontkit)
  return doc.embedFont(await (await fetch(`${base}vendor/fonts/${file}.ttf`)).arrayBuffer(), { subset: true })
}
// pictures: [{ blob }] with jpg or png inside
export async function picturesToPdf(pictures, { paper = 'fit', margin = 0 } = {}) {
  const { PDFDocument } = await pdfLib(), doc = await PDFDocument.create()
  for (const p of pictures) {
    const b = new Uint8Array(await p.arrayBuffer()), im = b[0] === 0xFF ? await doc.embedJpg(b) : await doc.embedPng(b)
    const m = margin * 28.35
    if (paper === 'fit') { const k = 72 / 96, page = doc.addPage([im.width * k + 2 * m, im.height * k + 2 * m]); page.drawImage(im, { x: m, y: m, width: im.width * k, height: im.height * k }); continue }
    let [w, h] = paper === 'letter' ? [612, 792] : [595.28, 841.89]
    if (im.width > im.height) [w, h] = [h, w]
    const s = Math.min((w - 2 * m) / im.width, (h - 2 * m) / im.height), page = doc.addPage([w, h])
    page.drawImage(im, { x: (w - im.width * s) / 2, y: (h - im.height * s) / 2, width: im.width * s, height: im.height * s })
  }
  return savePdf(doc)
}

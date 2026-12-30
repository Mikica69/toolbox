import { h, form, btn, toast, results } from '../ui.js'
import { openPdf, loadPdf, savePdf, pdfLib, drawPage, toBlob, pageList, picturesToPdf, unicodeFont, pieces, imageOf, PasswordNeeded } from '../pdf.js'
import { convert, stem, canvasOf } from '../convert.js'
import { detect } from '../formats.js'
import { Cancelled } from '../engine.js'
import editor from './pdf-edit.js'

const pages = { id: 'pages', name: 'Pages', type: 'text', def: '', hint: 'All, or like 1-3, 7' }
const out = (blob, file, add) => [{ name: `${stem(file.name)}${add}.pdf`, blob }]
const stopped = ctx => { if (ctx.signal?.aborted) throw new Cancelled() }
const asPdf = async (f, ctx) => detect(f.name) === 'pdf' ? f : (await convert(f, detect(f.name), 'pdf', {}, ctx))[0].blob
// Small pictures of the pages, so you can see which is which.
async function strip([file], values, redraw) {
  let doc
  try { doc = await openPdf(file, values.password) } catch (e) { if (!(e instanceof PasswordNeeded)) throw e; const i = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Password' }); return h('form.bar', { onsubmit: ev => { ev.preventDefault(); values.password = i.value; redraw() }, style: { marginBottom: '18px' } }, h('p.note', { style: { margin: 0 } }, e.message), h('div', { style: { width: '260px' } }, i), h('button.btn.on', 'Open')) }
  const box = h('.pages'), n = doc.numPages, most = Math.min(n, 60)
  ;(async () => { for (let i = 1; i <= most; i++) { const p = await doc.getPage(i), c = await drawPage(p, 120 / p.getViewport({ scale: 1 }).width, { intent: 'display' }); box.append(h('figure', c, h('figcaption', i))) } if (n > most) box.append(h('p.note', `and ${n - most} more`)); doc.loadingTask.destroy() })()
  return h('div', h('p.note', `${n} ${n === 1 ? 'page' : 'pages'}`), box)
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)
const spots = [['bottom', 'Bottom, middle'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top', 'Top, middle'], ['top-right', 'Top right'], ['top-left', 'Top left']]

// Where a point of the page as you see it sits inside the file, whatever way the page is turned.
export function seen(page) {
  const { x, y, width: w, height: H } = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360
  return { r, w: r % 180 ? H : w, h: r % 180 ? w : H, at: (a, b) => r === 90 ? [x + b, y + a] : r === 180 ? [x + w - a, y + b] : r === 270 ? [x + w - b, y + H - a] : [x + a, y + H - b] }
}

function unpredict(d, cols, colors, bits) { // undoes the PNG filters some programs put on pictures
  const bpp = Math.max(1, colors * bits >> 3), row = Math.ceil(cols * colors * bits / 8), n = Math.floor(d.length / (row + 1)), o = new Uint8Array(row * n)
  for (let y = 0; y < n; y++) { const f = d[y * (row + 1)]; for (let x = 0; x < row; x++) { const v = d[y * (row + 1) + 1 + x], a = x >= bpp ? o[y * row + x - bpp] : 0, b = y ? o[(y - 1) * row + x] : 0, c = x >= bpp && y ? o[(y - 1) * row + x - bpp] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = a + b >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c } o[y * row + x] = v + p } }
  return o
}
async function squeeze(file, { level = 'good', password }, ctx) {
  if (level === 'pictures') {
    const doc = await openPdf(file, password), list = [], { PDFDocument } = await pdfLib(), made = await PDFDocument.create()
    for (let i = 1; i <= doc.numPages; i++) { stopped(ctx); ctx.say(`Page ${i} of ${doc.numPages}`, i / doc.numPages); const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), c = await drawPage(p, 110 / 72), im = await made.embedJpg(await (await toBlob(c, 'image/jpeg', .6)).arrayBuffer()); made.addPage([v.width, v.height]).drawImage(im, { x: 0, y: 0, width: v.width, height: v.height }) }
    doc.loadingTask.destroy(); return savePdf(made)
  }
  const { PDFName, PDFRawStream, PDFNumber, PDFArray, PDFDict, decodePDFRawStream } = await pdfLib(), doc = await loadPdf(file, password), N = PDFName.of, max = level === 'small' ? 1000 : 1800, q = level === 'small' ? .55 : .74
  const all = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Image'))
  let i = 0
  for (const [ref, o] of all) {
    stopped(ctx); ctx.say(`Picture ${++i} of ${all.length}`, i / all.length)
    try {
      const d = o.dict, g = k => d.lookup(N(k)), w = g('Width')?.asNumber(), hh = g('Height')?.asNumber(), was = o.contents.length
      if (was < 12000 || g('ImageMask') || g('Decode') || !w || !hh) continue
      let f = g('Filter'); if (f instanceof PDFArray) { if (f.size() !== 1) continue; f = f.lookup(0) }
      let cs = g('ColorSpace'), n = 0
      if (cs === N('DeviceRGB')) n = 3; else if (cs === N('DeviceGray')) n = 1; else if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) n = cs.lookup(1).dict.lookup(N('N')).asNumber(); else if (cs instanceof PDFArray && cs.lookup(0) === N('CalRGB')) n = 3
      if (n !== 3 && n !== 1) continue
      let bmp
      if (f === N('DCTDecode')) bmp = await createImageBitmap(new Blob([o.contents], { type: 'image/jpeg' }))
      else if (f === N('FlateDecode') && g('BitsPerComponent')?.asNumber() === 8) {
        let raw = decodePDFRawStream(o).decode(); const pr = g('DecodeParms')
        if (pr instanceof PDFDict && (pr.lookup(N('Predictor'))?.asNumber() ?? 1) >= 10) raw = unpredict(raw, w, n, 8); else if (pr instanceof PDFDict && pr.lookup(N('Predictor'))?.asNumber() === 2) continue
        if (raw.length < w * hh * n) continue
        const im = new ImageData(w, hh); for (let a = 0, b = 0; a < w * hh; a++, b += n) { im.data[a * 4] = raw[b]; im.data[a * 4 + 1] = raw[n === 3 ? b + 1 : b]; im.data[a * 4 + 2] = raw[n === 3 ? b + 2 : b]; im.data[a * 4 + 3] = 255 }
        bmp = await createImageBitmap(im)
      } else continue
      const s = Math.min(1, max / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(hh * s))
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
      const data = new Uint8Array(await (await toBlob(c, 'image/jpeg', q)).arrayBuffer())
      if (data.length > was * .92) continue
      const nd = d.clone(doc.context); nd.set(N('Width'), PDFNumber.of(c.width)); nd.set(N('Height'), PDFNumber.of(c.height)); nd.set(N('Filter'), N('DCTDecode')); nd.set(N('ColorSpace'), N('DeviceRGB')); nd.set(N('BitsPerComponent'), PDFNumber.of(8)); nd.delete(N('DecodeParms')); nd.set(N('Length'), PDFNumber.of(data.length))
      doc.context.assign(ref, PDFRawStream.of(nd, data))
    } catch (e) { if (e instanceof Cancelled) throw e }
  }
  return savePdf(doc, { useObjectStreams: true })
}

export default {
  'edit-pdf': (box, files) => editor(box, files),
  'sign-pdf': (box, files) => editor(box, files, 'sign'),
  'redact-pdf': (box, files) => editor(box, files, 'redact'),
  'merge-pdf': {
    kinds: ['pdf', 'image'], multiple: true, order: true, min: 2, button: 'Merge', drop: 'Drop PDFs here', note: 'Pictures work too. Drag to change the order.',
    async run(files, o, ctx) {
      const doc = await (await pdfLib()).PDFDocument.create()
      for (const [i, f] of files.entries()) { ctx.say(`Adding ${f.name}`, i / files.length); let d; try { d = await loadPdf(await asPdf(f, ctx)) } catch (e) { throw new Error(`${f.name}: ${e.message}`) } (await doc.copyPages(d, d.getPageIndices())).forEach(p => doc.addPage(p)) }
      return [{ name: 'merged.pdf', blob: await savePdf(doc) }]
    }
  },
  'split-pdf': {
    kinds: ['pdf'], preview: strip, button: 'Split',
    options: [{ id: 'how', name: 'How', type: 'select', def: 'each', values: [['each', 'Every page on its own'], ['every', 'Every few pages'], ['parts', 'Parts I choose'], ['take', 'Take some pages out into one file']] }, { id: 'n', name: 'Pages in each file', type: 'number', def: 2, min: 1, show: v => v.how === 'every' }, { id: 'parts', name: 'Parts, one file for each', type: 'text', def: '', hint: '1-3, 4-6, 7', show: v => v.how === 'parts' }, { ...pages, show: v => v.how === 'take', hint: '1-3, 7' }],
    async run([f], o, ctx) {
      const d = await loadPdf(f, o.password), n = d.getPageCount(), { PDFDocument } = await pdfLib(), size = Math.max(1, Math.floor(o.n || 1))
      if (o.how === 'parts' && !o.parts.trim() || o.how === 'take' && !o.pages.trim()) throw new Error('Write which pages first, like 1-3, 7')
      const groups = o.how === 'each' ? Array.from({ length: n }, (_, i) => [i + 1]) : o.how === 'every' ? Array.from({ length: Math.ceil(n / size) }, (_, i) => Array.from({ length: Math.min(size, n - i * size) }, (_, k) => i * size + k + 1)) : o.how === 'parts' ? o.parts.split(/[,;]+/).filter(p => p.trim()).map(p => pageList(p, n)) : [pageList(o.pages, n)]
      const made = []
      for (const [i, g] of groups.entries()) { stopped(ctx); ctx.say(`File ${i + 1} of ${groups.length}`, i / groups.length); const x = await PDFDocument.create(); (await x.copyPages(d, g.map(p => p - 1))).forEach(p => x.addPage(p)); made.push({ name: `${stem(f.name)} ${g.length > 1 ? `${g[0]}-${g.at(-1)}` : g[0]}.pdf`, blob: await savePdf(x) }) }
      return made
    }
  },
  'compress-pdf': {
    kinds: ['pdf'], multiple: true, button: 'Shrink',
    options: [{ id: 'level', name: 'How much', type: 'select', def: 'good', values: [['good', 'Smaller, still sharp'], ['small', 'Much smaller, softer pictures'], ['pictures', 'Smallest: pages become pictures']] }],
    async run(files, o, ctx) {
      const r = []
      for (const f of files) { const b = await squeeze(f, o, ctx), less = Math.round(100 - b.size / f.size * 100); r.push(less > 0 ? { name: stem(f.name) + ' small.pdf', blob: b, note: files.length > 1 ? `${less}% smaller` : '' } : { name: f.name, blob: f, note: 'This one is already as small as it gets here' }) }
      return r
    }
  },
  'ocr-pdf': {
    kinds: ['pdf', 'image'], button: 'Read the text', note: 'The page looks the same afterwards, but you can search it and copy from it.',
    options: [{ id: 'lang', name: 'Language', type: 'lang', def: 'eng' }, { id: 'make', name: 'Make', type: 'select', def: 'pdf', values: [['pdf', 'A searchable PDF'], ['txt', 'A text file'], ['docx', 'A Word document']] }],
    async run([f], o, ctx) {
      const id = detect(f.name), { readText } = await import('../ocr.js')
      const blob = await asPdf(f, ctx), js = await openPdf(blob), doc = await loadPdf(blob), font = await unicodeFont(doc), text = []
      if (o.make === 'docx') return convert(id === 'pdf' ? f : new File([blob], stem(f.name) + '.pdf'), 'pdf', 'docx', { lang: o.lang, pictures: 'no' }, ctx)
      for (let i = 1; i <= js.numPages; i++) {
        const base = `Page ${i} of ${js.numPages}`, c = await drawPage(await js.getPage(i), 200 / 72), page = doc.getPage(i - 1), s = seen(page), k = s.w / c.width
        const { words, text: t } = await readText(c, o.lang, { signal: ctx.signal, say: (m, p) => ctx.say(m ?? base, p) })
        text.push(t)
        const { degrees } = await pdfLib()
        for (const w of words) { const wide = font.widthOfTextAtSize(w.text, 1); if (!wide || !w.text.trim()) continue; const [x, y] = s.at(w.x0 * k, (w.base.y1 - (w.base.y1 - w.base.y0) * .22) * k); page.drawText(w.text, { x, y, size: Math.min((w.x1 - w.x0) * k / wide, (w.base.y1 - w.base.y0) * k * 1.6), font, opacity: 0, rotate: degrees(s.r) }) }
      }
      js.loadingTask.destroy()
      if (!text.join('').trim()) throw new Error('No words were found. Check the language, or try a sharper scan.')
      return o.make === 'txt' ? [{ name: stem(f.name) + '.txt', blob: new Blob([text.join('\n\n') + '\n'], { type: 'text/plain' }) }] : out(await savePdf(doc), f, ' searchable')
    }
  },
  'protect-pdf': {
    kinds: ['pdf'], button: 'Lock it', note: 'If you forget the password, nobody can open the file, and neither can this site.',
    options: [{ id: 'a', name: 'Password', type: 'password', def: '' }, { id: 'b', name: 'Password again', type: 'password', def: '' }, { id: 'print', name: 'Allow printing', type: 'toggle', def: true }, { id: 'copy', name: 'Allow copying text', type: 'toggle', def: true }],
    async run([f], o) {
      if (!o.a) throw new Error('Write a password first')
      if (o.a !== o.b) throw new Error('The two passwords are not the same')
      const d = await loadPdf(f), owner = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36)).join('')
      d.encrypt({ userPassword: o.a, ownerPassword: o.print && o.copy ? o.a : owner, permissions: { printing: o.print ? 'highResolution' : false, copying: !!o.copy, modifying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true } })
      return out(await savePdf(d), f, ' locked')
    }
  },
  'unlock-pdf': {
    kinds: ['pdf'], button: 'Unlock it', options: [{ id: 'password', name: 'The password, if it asks for one', type: 'password', def: '' }],
    async run([f], o) {
      await (await openPdf(f, o.password)).loadingTask.destroy() // checks the password
      const d = await loadPdf(f, o.password || ''), { PDFDocument } = await pdfLib(), x = await PDFDocument.create()
      ;(await x.copyPages(d, d.getPageIndices())).forEach(p => x.addPage(p))
      return out(await savePdf(x), f, ' unlocked')
    }
  },
  'watermark-pdf': {
    kinds: ['pdf'], button: 'Stamp it',
    options: [{ id: 'text', name: 'Words', type: 'text', def: 'DRAFT' }, { id: 'how', name: 'Where', type: 'select', def: 'cross', values: [['cross', 'Across the middle'], ['flat', 'Straight in the middle'], ['tile', 'All over the page']] }, { id: 'color', name: 'Color', type: 'color', def: '#d93a1c' }, { id: 'opacity', name: 'Strength', type: 'range', min: 5, max: 100, def: 22, show2: v => v + '%' }, { id: 'size', name: 'Size', type: 'range', min: 10, max: 100, def: 70, show2: v => v + '%' }, pages],
    async run([f], o) {
      if (!o.text.trim()) throw new Error('Write the words first')
      const d = await loadPdf(f), font = await unicodeFont(d, 'NotoSans_700Bold'), { rgb, degrees } = await pdfLib(), color = rgb(...hex(o.color))
      for (const n of pageList(o.pages, d.getPageCount())) {
        const page = d.getPage(n - 1), s = seen(page), one = font.widthOfTextAtSize(o.text, 1), a = o.how === 'flat' ? 0 : Math.atan2(s.h, s.w), room = o.how === 'tile' ? s.w * .45 : o.how === 'flat' ? s.w * .9 : Math.hypot(s.w, s.h) * .8
        const size = room / one * o.size / 100, w = one * size, put = (cx, cy) => { const [x, y] = s.at(cx - Math.cos(a) * w / 2 + Math.sin(a) * size * .35, cy + Math.sin(a) * w / 2 + Math.cos(a) * size * .35); page.drawText(o.text, { x, y, size, font, color, opacity: o.opacity / 100, rotate: degrees(s.r + a * 180 / Math.PI) }) }
        if (o.how === 'tile') for (let y = s.h * .08, k = 0; y < s.h * 1.05; y += Math.max(size * 3, w * .75), k++) for (let x = k % 2 ? 0 : s.w * .25; x < s.w * 1.1; x += w * 1.05 + 30) put(x, y); else put(s.w / 2, s.h / 2)
      }
      return out(await savePdf(d), f, ' watermark')
    }
  },
  'number-pdf': {
    kinds: ['pdf'], button: 'Add numbers',
    options: [{ id: 'where', name: 'Where', type: 'select', values: spots, def: 'bottom' }, { id: 'look', name: 'Look', type: 'select', def: '1', values: [['1', '1'], ['- 1 -', '- 1 -'], ['1 / n', '1 / 10'], ['Page 1', 'Page 1'], ['Page 1 of n', 'Page 1 of 10'], ['Strana 1', 'Strana 1']] }, { id: 'start', name: 'First number', type: 'number', def: 1 }, { id: 'size', name: 'Letter size', type: 'number', def: 11, min: 5, max: 60 }, pages],
    async run([f], o) {
      const d = await loadPdf(f), font = await unicodeFont(d), { rgb, degrees } = await pdfLib(), list = pageList(o.pages, d.getPageCount()), size = o.size || 11
      list.forEach((n, i) => { const page = d.getPage(n - 1), s = seen(page), t = o.look.replace('n', list.length + (+o.start || 1) - 1).replace('1', (Number.isFinite(+o.start) ? +o.start : 1) + i), w = font.widthOfTextAtSize(t, size), [x, y] = s.at(o.where.endsWith('left') ? 36 : o.where.endsWith('right') ? s.w - 36 - w : (s.w - w) / 2, o.where.startsWith('top') ? 24 + size : s.h - 24); page.drawText(t, { x, y, size, font, color: rgb(.1, .1, .1), rotate: degrees(s.r) }) })
      return out(await savePdf(d), f, ' numbered')
    }
  },
  'pictures-pdf': {
    kinds: ['pdf'], button: 'Get the pictures', options: [pages, { id: 'min', name: 'Leave out anything smaller than', type: 'select', def: '32', values: [['0', 'Nothing, take all'], ['32', '32 px'], ['200', '200 px']] }],
    async run([f], o, ctx) {
      const doc = await openPdf(f), r = [], had = new Set(), list = pageList(o.pages, doc.numPages)
      for (const n of list) { stopped(ctx); ctx.say(`Page ${n}`, r.length ? undefined : n / doc.numPages); const page = await doc.getPage(n); for (const im of (await pieces(page, true)).images) { if (had.has(n + im.id) || im.id.startsWith('g_') && had.has(im.id)) continue; had.add(im.id.startsWith('g_') ? im.id : n + im.id); const c = await imageOf(page, im.id); if (c && Math.min(c.width, c.height) >= +o.min) r.push({ name: `${stem(f.name)} page ${n} picture ${r.length + 1}.png`, blob: await toBlob(c) }) } page.cleanup() }
      doc.loadingTask.destroy()
      if (!r.length) throw new Error('There are no pictures in this PDF. Drawings made of lines are not pictures: turn the page into a PNG for those.')
      return r
    }
  },
  'clean-pdf': {
    kinds: ['pdf'], button: 'Clean it',
    async preview([f], v) { const d = await loadPdf(f), rows = [['Title', d.getTitle()], ['Author', d.getAuthor()], ['Subject', d.getSubject()], ['Keywords', d.getKeywords()], ['Made with', d.getCreator()], ['PDF program', d.getProducer()], ['Made on', d.getCreationDate()?.toLocaleString()], ['Changed on', d.getModificationDate()?.toLocaleString()]].filter(r => r[1]); return h('div', rows.length ? h('table.plain', rows.map(([a, b]) => h('tr', h('th', a), h('td', b)))) : h('p.note', 'No author or title is written in this PDF. Other hidden details are removed anyway.')) },
    async run([f]) {
      const d = await loadPdf(f), { PDFName, PDFDict } = await pdfLib(), c = d.context
      c.trailerInfo.Info = undefined; d.catalog.delete(PDFName.of('Metadata')); d.catalog.delete(PDFName.of('PieceInfo'))
      for (const [, o] of c.enumerateIndirectObjects()) { const dict = o instanceof PDFDict ? o : o.dict; if (dict instanceof PDFDict) { dict.delete(PDFName.of('Metadata')); dict.delete(PDFName.of('PieceInfo')); dict.delete(PDFName.of('LastModified')) } }
      const { PDFDocument } = await pdfLib(), x = await PDFDocument.create({ updateMetadata: false })
      ;(await x.copyPages(d, d.getPageIndices())).forEach(p => x.addPage(p)) // copying leaves everything unused behind
      return out(await savePdf(x), f, ' clean')
    }
  }
}

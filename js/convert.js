// Finds the way from any format to any other and runs it.
import { call, base, Cancelled } from './engine.js'
import { byId, extOf, detect } from './formats.js'
import { openPdf, drawPage, toBlob, pageList, pdfToHtml, wordsToHtml, picturesToPdf, script } from './pdf.js'

const bytes = async b => new Uint8Array(await b.arrayBuffer())
const enc = s => new TextEncoder().encode(s)
const mimes = { pdf: 'application/pdf', html: 'text/html', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', jpg: 'image/jpeg', svg: 'image/svg+xml', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', ogv: 'video/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', zip: 'application/zip', epub: 'application/epub+zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ico: 'image/x-icon', ttf: 'font/ttf', woff2: 'font/woff2', woff: 'font/woff' }
export const mime = id => mimes[id] ?? (byId[id]?.kind === 'image' ? 'image/' + id : 'application/octet-stream')
export const stem = name => name.replace(/\.(tar\.\w+|[^.\s]{1,8})$/i, '') || name
const make = (data, name, to) => ({ name: `${name}.${extOf(to)}`, blob: data instanceof Blob ? data.slice(0, data.size, mime(to)) : new Blob([data], { type: mime(to) }) })
const several = (parts, name, to) => parts.length === 1 ? [make(parts[0], name, to)] : parts.map((p, i) => make(p, `${name}-${String(i + 1).padStart(String(parts.length).length, '0')}`, to))

/* ---------- pictures ---------- */
const seen = new Set(['png', 'jpg', 'webp', 'bmp', 'avif', 'svg', 'gif']) // the browser opens these itself
export async function svgCanvas(blob, max) {
  const text = await blob.text(), doc = new DOMParser().parseFromString(text, 'image/svg+xml'), root = doc.documentElement
  if (root.nodeName !== 'svg') throw new Error('This is not a drawing that can be read')
  const num = v => /^[\d.]+(px)?$/.test(v ?? '') ? parseFloat(v) : 0, box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
  const w = num(root.getAttribute('width')) || box[2] || 512, h = num(root.getAttribute('height')) || (box[3] ? w * box[3] / box[2] : 512), s = (max || Math.max(1024, w, h)) / Math.max(w, h)
  root.setAttribute('width', w * s); root.setAttribute('height', h * s); if (!root.getAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${w} ${h}`)
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }))
  try { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c }
  catch { throw new Error('This drawing could not be read') } finally { URL.revokeObjectURL(url) }
}
export async function canvasOf(blob, from, ctx) {
  if (from === 'svg') return svgCanvas(blob)
  if (!seen.has(from)) blob = new Blob([(await call('image', 'convert', { data: await bytes(blob), from, to: 'png' }, ctx))[0]], { type: 'image/png' })
  let bmp; try { bmp = await createImageBitmap(blob) } catch { try { bmp = await createImageBitmap(new Blob([(await call('image', 'convert', { data: await bytes(blob), to: 'png' }, ctx))[0]])) } catch { throw new Error('This picture could not be opened. It may be damaged.') } }
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); bmp.close()
  return c
}
async function image(blob, from, to, o, ctx) {
  if (from === 'svg') { const c = await svgCanvas(blob, +o.max || 0); blob = await toBlob(c); from = 'png'; if (to === 'png') return [blob] }
  if (to === 'svg') {
    await script('vendor/imagetracer.js')
    let c = await canvasOf(blob, from, ctx)
    const most = 1000, s = Math.min(1, most / Math.max(c.width, c.height))
    if (s < 1) { const d = document.createElement('canvas'); d.width = c.width * s; d.height = c.height * s; d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); c = d }
    ctx.say?.('Tracing the shapes'); await new Promise(r => setTimeout(r, 30))
    return [new Blob([window.ImageTracer.imagedataToSVG(c.getContext('2d').getImageData(0, 0, c.width, c.height), { numberofcolors: +o.colors || 16, ltres: 1, qtres: 1, pathomit: 8, viewbox: true, strokewidth: 1, blurradius: 0 })])]
  }
  const max = +o.max || 0, quality = +o.quality || 90
  if (['png', 'jpg', 'bmp', 'avif'].includes(from) && ['png', 'jpg', 'webp'].includes(to) && !(from === to && to === 'png')) {
    // Simple pairs need no engine at all.
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }), s = max ? Math.min(1, max / Math.max(bmp.width, bmp.height)) : 1, c = document.createElement('canvas')
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'
      if (to === 'jpg') { g.fillStyle = o.background || '#ffffff'; g.fillRect(0, 0, c.width, c.height) }
      g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
      const out = await toBlob(c, mime(to), quality / 100)
      if (out.type === mime(to)) return [out]
    } catch { }
  }
  return call('image', 'convert', { data: await bytes(blob), from, to, quality, max, background: o.background || '#ffffff', frames: o.frames || 'auto' }, ctx)
}
// Makes sure a picture is something that PDF, video and web pages can hold.
async function plainPicture(blob, from, ctx, o = {}) {
  const sig = await bytes(blob.slice(0, 4))
  if (!o.flat && (from === 'jpg' && sig[0] === 0xFF || from === 'png' && sig[0] === 0x89 && blob.size < 3e6)) { if (from === 'jpg') { const c = await image(blob, 'jpg', 'jpg', { quality: 95, ...o }, ctx); return new Blob([c[0]], { type: 'image/jpeg' }) } return blob }
  const c = await canvasOf(blob, from, ctx)
  if (o.flat) { const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height) }
  const alpha = c.width * c.height < 3e7 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v < 250)
  return toBlob(c, alpha || c.width * c.height < 1e6 ? 'image/png' : 'image/jpeg', 0.93)
}

/* ---------- sound and video ---------- */
const even = 'scale=trunc(iw/2)*2:trunc(ih/2)*2'
export const fit = max => max ? `scale='if(gt(iw,ih),min(${max},iw),-2)':'if(gt(iw,ih),-2,min(${max},ih))',${even}` : even
const h264 = q => ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(q), '-pix_fmt', 'yuv420p']
export function videoArgs(to, o = {}) {
  const q = { high: 19, normal: 24, small: 30 }[o.quality] ?? 24, k = { high: 2, normal: 4, small: 9 }[o.quality] ?? 4
  const vf = ['-vf', [o.filter, to === '3gp' ? fit(Math.min(+o.max || 480, 480)) : fit(+o.max || 0)].filter(Boolean).join(',')], a = ['-c:a', 'aac', '-b:a', '160k']
  return [...vf, ...({
    mp4: [...h264(q), ...a, '-movflags', '+faststart'], m4v: [...h264(q), ...a, '-movflags', '+faststart', '-f', 'mp4'], mov: [...h264(q), ...a, '-movflags', '+faststart'], mkv: [...h264(q), ...a], ts: [...h264(q), ...a, '-f', 'mpegts'], flv: [...h264(q), ...a, '-ar', '44100'],
    '3gp': [...h264(q), '-profile:v', 'baseline', ...a, '-ac', '1'], avi: ['-c:v', 'mpeg4', '-vtag', 'xvid', '-q:v', String(k), '-c:a', 'libmp3lame', '-b:a', '160k'], wmv: ['-c:v', 'wmv2', '-q:v', String(k), '-c:a', 'wmav2', '-b:a', '160k'],
    mpg: ['-c:v', 'mpeg2video', '-q:v', String(k), '-c:a', 'mp2', '-b:a', '192k', '-ar', '48000', '-r', '25'], vob: ['-c:v', 'mpeg2video', '-q:v', String(k), '-c:a', 'ac3', '-b:a', '192k', '-ar', '48000', '-r', '25', '-f', 'vob'],
    webm: ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '6', '-crf', String(q - 14), '-b:v', '3M', '-c:a', 'libvorbis', '-q:a', '5'], ogv: ['-c:v', 'libtheora', '-q:v', String(10 - k), '-c:a', 'libvorbis', '-q:a', '5']
  })[to], '-sn', '-dn', '-map_metadata', '-1']
}
export const audioArgs = (to, rate = 192) => ({
  mp3: ['-c:a', 'libmp3lame', '-b:a', rate + 'k'], wav: ['-c:a', 'pcm_s16le'], m4a: ['-c:a', 'aac', '-b:a', rate + 'k', '-f', 'ipod'], m4r: ['-t', '30', '-c:a', 'aac', '-b:a', rate + 'k', '-f', 'ipod'], aac: ['-c:a', 'aac', '-b:a', rate + 'k'], flac: ['-c:a', 'flac'], ogg: ['-c:a', 'libvorbis', '-b:a', rate + 'k'],
  opus: ['-c:a', 'libopus', '-ar', '48000', '-b:a', Math.min(rate, 256) + 'k'], wma: ['-c:a', 'wmav2', '-b:a', rate + 'k'], aiff: ['-c:a', 'pcm_s16be'], ac3: ['-c:a', 'ac3', '-b:a', rate + 'k'], mp2: ['-c:a', 'mp2', '-b:a', rate + 'k'], caf: ['-c:a', 'pcm_s16le'], au: ['-c:a', 'pcm_s16be'], mka: ['-c:a', 'aac', '-b:a', rate + 'k']
})[to]
export async function ffmpeg(files, args, ctx, more = {}) {
  const r = await call('media', 'run', { files: files.map(f => f.blob ? f : { blob: f }), args, ...more }, ctx)
  return more.wantLog ? r : r.files.map(f => f.data)
}
export const quickIn = new Set(['mp4', 'm4v', 'mov', 'mkv', 'webm', 'ts'])
export const quick = (blob, to, o, ctx) => call('quick', 'convert', { file: blob, to, ...o }, ctx)
const wave = '#ff8fc7'
async function toVideo(blob, from, to, o, ctx) {
  if (quickIn.has(from) && ['mp4', 'm4v', 'mov', 'mkv', 'webm', 'ts'].includes(to)) {
    const p = byId[to] && await quick(blob, to, { max: +o.max || 0, ...(o.quality === 'small' ? { bitrate: 1.2e6 } : {}) }, ctx)
    if (p) return [p.data]
  }
  return ffmpeg([blob], ['-i', '/in/f0', ...videoArgs(to, o), '/out/o.' + extOf(to)], ctx)
}

/* ---------- subtitles ---------- */
const time = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0) }
const stamp = (t, sep, short) => { t = Math.max(0, Math.round(t * 1000)); const h = Math.floor(t / 3600000), m = Math.floor(t / 60000) % 60, s = Math.floor(t / 1000) % 60, p = (n, l = 2) => String(n).padStart(l, '0'); return short ? `${h}:${p(m)}:${p(s)}.${p(Math.floor(t % 1000 / 10))}` : `${p(h)}:${p(m)}:${p(s)}${sep}${p(t % 1000, 3)}` }
export function readSubs(text, from) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const out = []
  if (from === 'ass') { const f = /^Format:(.*)$/m.exec(text.split(/\[Events\]/i)[1] ?? '')?.[1].split(',').map(s => s.trim().toLowerCase()) ?? ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text']; for (const m of text.matchAll(/^Dialogue:\s*(.*)$/gm)) { const p = m[1].split(','), body = p.slice(f.length - 1).join(','); out.push({ a: time(p[f.indexOf('start')]), b: time(p[f.indexOf('end')]), text: body.replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ') }) } }
  else if (from === 'lrc') { for (const l of text.split('\n')) { const t = [...l.matchAll(/\[(\d+:\d+(?:[.:]\d+)?)\]/g)], body = l.replace(/\[[^\]]*\]/g, '').replace(/<\d+:[\d.:]+>/g, '').trim(); for (const m of t) if (body) out.push({ a: time(m[1].replace(/^(\d+:\d+):/, '$1.')), text: body }) } out.sort((x, y) => x.a - y.a); out.forEach((c, i) => c.b = Math.min(c.a + 6, out[i + 1]?.a ?? c.a + 4)) }
  else for (const m of text.matchAll(/((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+).*\n([\s\S]*?)(?=\n\s*\n|\n*$(?![\s\S]))/g)) out.push({ a: time(m[1]), b: time(m[2]), text: m[3].replace(/<[^>]+>/g, '').trim() })
  if (!out.length) throw new Error('No subtitles were found in this file')
  return out
}
export function writeSubs(c, to) {
  if (to === 'srt') return c.map((s, i) => `${i + 1}\n${stamp(s.a, ',')} --> ${stamp(s.b, ',')}\n${s.text}\n`).join('\n')
  if (to === 'vtt') return 'WEBVTT\n\n' + c.map(s => `${stamp(s.a, '.')} --> ${stamp(s.b, '.')}\n${s.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`).join('\n')
  if (to === 'lrc') return c.map(s => { const t = Math.round(s.a * 100); return `[${String(Math.floor(t / 6000)).padStart(2, '0')}:${String(Math.floor(t / 100) % 60).padStart(2, '0')}.${String(t % 100).padStart(2, '0')}]${s.text.replace(/\n/g, ' ')}` }).join('\n') + '\n'
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2.5,0,2,60,60,40,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + c.map(s => `Dialogue: 0,${stamp(s.a, '.', 1)},${stamp(s.b, '.', 1)},Default,,0,0,0,,${s.text.replace(/\n/g, '\\N')}`).join('\n') + '\n'
}

/* ---------- archives ---------- */
export async function pack(files, to, ctx, o = {}) {
  // files: [{ name, blob }]. Two files with one name both survive.
  const used = new Set(), list = []
  for (const f of files) { let n = f.path || f.name, i = 2; while (used.has(n.toLowerCase())) n = f.name.replace(/(\.[^.]*)?$/, e => ` (${i++})${e}`); used.add(n.toLowerCase()); list.push({ name: n, data: await bytes(f.blob ?? f) }) }
  if (to === 'zip' && !o.password) {
    const { zip } = await import('../vendor/fflate.js'), packed = /\.(jpe?g|png|webp|avif|gif|mp[34]|m4a|mov|webm|mkv|zip|7z|rar|docx|xlsx|pptx|pdf|epub|woff2?)$/i
    return new Promise((yes, no) => zip(Object.fromEntries(list.map(f => [f.name, [f.data, { level: packed.test(f.name) ? 0 : 6 }]])), (e, d) => e ? no(e) : yes(d)))
  }
  ctx?.say?.('Packing')
  return call('arc', 'pack', { files: list, to, ...o }, ctx)
}

/* ---------- documents ---------- */
const pdfOptions = o => ({ paper: o.paper, landscape: o.landscape === true || o.landscape === 'yes', font: o.font, size: +o.size || undefined, margin: o.margin === undefined ? undefined : +o.margin, numbers: o.numbers })
const docs = (data, from, to, o, name, ctx) => call('docs', 'convert', { data, from, to, title: name, options: pdfOptions(o) }, ctx)
async function pdfPictures(blob, to, o, ctx) {
  const doc = await openPdf(blob, o.password), list = pageList(o.pages, doc.numPages), out = []
  try {
    for (const n of list) {
      if (ctx.signal?.aborted) throw new Cancelled()
      ctx.say?.(`Drawing page ${n}`, out.length / list.length)
      const c = await drawPage(await doc.getPage(n), (+o.dpi || 150) / 72)
      const png = await toBlob(c, to === 'jpg' ? 'image/jpeg' : 'image/png', (+o.quality || 90) / 100)
      out.push(to === 'png' || to === 'jpg' ? png : (await image(png, 'png', to, o, ctx))[0])
    }
  } finally { doc.loadingTask.destroy() }
  return out
}
const read = async (canvas, o, ctx) => (await import('./ocr.js')).readText(canvas, o.lang || 'eng', ctx)
const ocrFor = (o, ctx) => async canvas => (await read(canvas, o, ctx)).words

const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
export async function specimen(blob, title) {
  const face = new FontFace('Specimen' + Math.random().toString(36).slice(2), await blob.arrayBuffer())
  try { await face.load() } catch { throw new Error('This font could not be read') }
  document.fonts.add(face)
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1600; c.height = 1500
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1600, 1500); g.fillStyle = '#15110f'
  const line = (t, size, y) => { let s = size; do { g.font = `${s}px "${face.family}"`; s -= 2 } while (g.measureText(t).width > 1440 && s > 8); g.fillText(t, 80, y) }
  line(title, 150, 220); line('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 80, 400); line('abcdefghijklmnopqrstuvwxyz', 80, 510); line('0123456789 &@#%!?€$()', 80, 620); line('ČĆŽŠĐ čćžšđ ÄÖÜ ñéèê', 80, 730)
  ;[96, 72, 54, 40, 30, 22].reduce((y, s) => { line('The quick brown fox jumps over the lazy dog', s, y + s); return y + s * 1.55 }, 810)
  document.fonts.delete(face)
  return toBlob(c)
}

export const htmlOf = (title, body) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escape(title)}</title></head><body>${body}</body></html>`

// Gives [{ name, blob }]. o: the options picked on the page. ctx: { say, signal }
export async function convert(file, from, to, o = {}, ctx = {}) {
  const name = stem(file.name), a = byId[from]?.kind, b = byId[to].kind, one = d => [make(d, name, to)]
  if (b === 'archive' && a !== 'archive') return one(await pack([file], to, ctx))
  if (!a) throw new Error('This type of file is not known here')
  if (from === 'doc') { const text = await call('sheets', 'oldDoc', { data: await bytes(file) }, ctx); if (to === 'txt') return one(text); return convert(new File([text], name + '.txt'), 'txt', to, o, ctx) }

  if (a === 'image') {
    if (b === 'image') return several(await image(file, from, to, o, ctx), name, to)
    if (to === 'pdf') {
      if (from === 'svg') { const s = new TextEncoder().encode((await file.text()).replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?>/, '')); try { return one(await call('docs', 'typst', { source: '#set page(width: auto, height: auto, margin: 0pt)\n#image("a.svg")', media: { 'a.svg': s } }, ctx)) } catch (e) { if (e instanceof Cancelled) throw e } }
      if (from === 'tiff') { const all = await call('image', 'convert', { data: await bytes(file), from, to: 'jpg', quality: 92, frames: 'all' }, ctx); return one(await picturesToPdf(all.map(x => new Blob([x])), o)) }
      return one(await picturesToPdf([await plainPicture(file, from, ctx)], { paper: o.paper || 'fit', margin: +o.margin || 0 }))
    }
    if (b === 'video') {
      if (from === 'gif' || from === 'webp') { const gif = from === 'gif' ? file : new Blob(await call('image', 'convert', { data: await bytes(file), from, to: 'gif' }, ctx)); const r = await call('image', 'info', { data: await bytes(gif), from: 'gif' }, ctx); if (r.frames > 1) return one((await ffmpeg([{ blob: gif, as: 'f0.gif' }], ['-i', '/in/f0.gif', ...videoArgs(to, o), '/out/o.' + extOf(to)], ctx))[0]) }
      const s = +o.seconds || 5
      return one((await ffmpeg([await plainPicture(file, from, ctx, { flat: true })], ['-loop', '1', '-framerate', '25', '-t', String(s), '-i', '/in/f0', ...videoArgs(to, { max: 1920, ...o }), '/out/o.' + extOf(to)], ctx, { length: s }))[0])
    }
    if (b === 'doc') {
      const c = await canvasOf(file, from, ctx), { text, words } = await read(c, o, ctx)
      if (to === 'txt') { if (!text) throw new Error('No words were found in this picture'); return one(text + '\n') }
      const pic = text ? '' : `<p><img src="${await dataUrl(await plainPicture(file, from, ctx))}"></p>`
      return one(await docs(htmlOf(name, pic + wordsToHtml(words, c.width)), 'html', to, o, name, ctx))
    }
  }
  if (a === 'video') {
    if (b === 'video') return one((await toVideo(file, from, to, o, ctx))[0])
    if (b === 'audio') return one((await ffmpeg([file], ['-i', '/in/f0', '-vn', ...audioArgs(to, +o.rate || 192), '-map_metadata', '-1', '/out/o.' + extOf(to)], ctx))[0])
    if (to === 'gif') return one((await gif(file, o, ctx)))
    if (b === 'image') {
      const every = +o.every || 0, r = await ffmpeg([file], [...(every ? [] : ['-ss', String(+o.at || 0)]), '-i', '/in/f0', ...(every ? ['-vf', `fps=1/${every}`] : ['-frames:v', '1']), '/out/%04d.png'], ctx)
      const out = []
      for (const p of r) out.push(to === 'png' ? p : (await image(new Blob([p], { type: 'image/png' }), 'png', to, o, ctx))[0])
      return several(out, name, to)
    }
  }
  if (a === 'audio') {
    if (b === 'audio') return one((await ffmpeg([file], ['-i', '/in/f0', '-vn', ...audioArgs(to, +o.rate || 192), '/out/o.' + extOf(to)], ctx))[0])
    if (b === 'video') { const args = videoArgs(to, { ...o, max: 0 }).slice(2); return one((await ffmpeg([file], ['-i', '/in/f0', '-filter_complex', `[0:a]aformat=channel_layouts=mono,showwaves=s=960x540:mode=cline:rate=15:colors=${wave},format=yuv420p[v]`, '-map', '[v]', '-map', '0:a', ...args, '-shortest', '/out/o.' + extOf(to)], ctx))[0]) }
    if (b === 'image') { const p = (await ffmpeg([file], ['-i', '/in/f0', '-filter_complex', `aformat=channel_layouts=mono,showwavespic=s=1600x500:colors=${wave}`, '-frames:v', '1', '/out/o.png'], ctx))[0]; return to === 'png' ? one(p) : several(await image(new Blob([p], { type: 'image/png' }), 'png', to, o, ctx), name, to) }
  }
  if (a === 'pdf') {
    if (b === 'image') return several(await pdfPictures(file, to, o, ctx), name, to)
    const doc = await openPdf(file, o.password)
    try {
      const r = await pdfToHtml(doc, { pages: pageList(o.pages, doc.numPages), images: b === 'doc' && !['txt', 'bbcode'].includes(to) && o.pictures !== 'no', ocr: ocrFor(o, ctx), ctx })
      if (b === 'sheet') {
        if (!r.tables.some(t => t.rows.length)) throw new Error('No words were found in this PDF')
        const pages = ['csv', 'tsv', 'dif', 'sylk', 'dbf'].includes(to) ? [{ name: 'Sheet1', rows: r.tables.flatMap(t => t.rows) }] : r.tables.filter(t => t.rows.length)
        return one((await call('sheets', 'rowsToSheet', { pages, to }, ctx))[0].data)
      }
      if (r.empty) throw new Error('Nothing was found in this PDF that could go into a document')
      if (to === 'html') return one(htmlOf(name, r.html).replace('</head>', '<meta name="viewport" content="width=device-width"><style>body{font:17px/1.6 system-ui,sans-serif;max-width:46em;margin:2em auto;padding:0 1em}img{max-width:100%;height:auto}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:.3em .6em;text-align:left}</style></head>'))
      return one(await docs(htmlOf(name, r.html), 'html', to, o, name, ctx))
    } finally { doc.loadingTask.destroy() }
  }
  if (a === 'doc') {
    const data = await bytes(file)
    if (b === 'pdf' || b === 'doc') return one(await docs(data, from, to, { ...o }, name, ctx))
    if (b === 'image') return several(await pdfPictures(new Blob([await docs(data, from, 'pdf', o, name, ctx)]), to, { ...o, pages: '' }, ctx), name, to)
    if (b === 'sheet') {
      let html = from === 'html' ? data : await docs(data, from, 'html', {}, name, ctx)
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(html), 'text/html')
      if (!doc.querySelector('table')) return one((await call('sheets', 'rowsToSheet', { pages: [{ name: 'Sheet1', rows: [...doc.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,pre')].map(e => [e.textContent.trim()]).filter(r => r[0]) }], to }, ctx))[0].data)
      return sheets(await call('sheets', 'htmlToSheet', { data: enc([...doc.querySelectorAll('table')].map(t => t.outerHTML).join('')), to }, ctx), name, to)
    }
  }
  if (a === 'sheet') {
    const data = await bytes(file)
    if (b === 'sheet') return sheets(await call('sheets', 'sheet', { data, from, to }, ctx), name, to)
    if (b === 'data') return one(await call('sheets', 'toData', { data, from, to }, ctx))
    const { html, wide } = await call('sheets', 'toHtml', { data, from }, ctx)
    if (!html.trim()) throw new Error('This sheet is empty')
    const page = { landscape: wide > 6, size: wide > 14 ? 6 : wide > 9 ? 7.5 : 9, margin: 1.2, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== 'auto')) }
    if (b === 'image') return several(await pdfPictures(new Blob([await docs(html, 'html', 'pdf', page, name, ctx)]), to, { ...o, pages: '' }, ctx), name, to)
    return one(await docs(htmlOf(name, html), 'html', to, page, name, ctx))
  }
  if (a === 'data') {
    const data = await bytes(file)
    if (b === 'data') return one(await call('sheets', 'data', { data, from, to }, ctx))
    if (b === 'sheet') return sheets(await call('sheets', 'dataToSheet', { data, from, to }, ctx), name, to)
    const pretty = new TextDecoder().decode(from === 'xml' ? data : await call('sheets', 'data', { data, from, to: from === 'jsonl' ? 'json' : from }, ctx))
    if (to === 'txt') return one(pretty)
    return one(await docs(htmlOf(name, `<pre><code>${escape(pretty)}</code></pre>`), 'html', to, { size: 9, ...o }, name, ctx))
  }
  if (a === 'subs') {
    const c = readSubs(await file.text(), from)
    if (b === 'subs') return one(writeSubs(c, to))
    if (to === 'txt') return one(c.map(s => s.text.replace(/\n/g, ' ')).join('\n') + '\n')
    return one(await docs(htmlOf(name, c.map(s => `<p><strong>${stamp(s.a, '.').slice(0, 8)}</strong> ${escape(s.text).replace(/\n/g, ' ')}</p>`).join('')), 'html', to, o, name, ctx))
  }
  if (a === 'font') {
    if (b === 'font') return one(await call('font', 'convert', { data: await bytes(file), to }, ctx))
    const p = await specimen(file, name)
    return to === 'pdf' ? one(await picturesToPdf([p])) : to === 'png' ? one(p) : several(await image(p, 'png', to, o, ctx), name, to)
  }
  if (a === 'archive') {
    ctx.say?.('Opening the archive')
    const all = (await call('arc', 'extract', { name: file.name, data: await bytes(file), password: o.password }, ctx)).map(f => ({ name: f.name, blob: new Blob([f.data], { type: mime(detect(f.name)) }) }))
    if (!all.length) throw new Error('This archive is empty')
    if (to === 'files') return all
    return one(await pack(to === 'cbz' ? all.filter(f => byId[detect(f.name)]?.kind === 'image') : all, to, ctx))
  }
  throw new Error('There is no way from this file to that one yet')
}
const sheets = (parts, name, to) => parts.map(p => make(p.data, p.name ? `${name} - ${p.name.replace(/[\\/:*?"<>|]/g, '_')}` : name, to))
export const dataUrl = blob => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result); r.onerror = no; r.readAsDataURL(blob) })
export async function gif(blob, o, ctx) {
  const w = +o.max || 480, fps = +o.fps || 12
  return (await ffmpeg([blob], [...(o.start !== undefined ? ['-ss', String(o.start)] : []), ...(o.length ? ['-t', String(o.length)] : []), '-i', '/in/f0', '-filter_complex', `fps=${fps},scale='min(${w},iw)':-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, '-loop', '0', '/out/o.gif'], ctx, { length: o.length }))[0]
}

// The choices that matter for one pair. kind: select | number | text | color
export function optionsFor(from, to) {
  const a = byId[from]?.kind, b = byId[to]?.kind, out = [], sel = (id, name, values, def) => out.push({ id, name, type: 'select', values, def })
  if (b === 'archive' || !a) return a === 'archive' ? [{ id: 'password', name: 'Password, if it has one', type: 'text', def: '' }] : []
  const size = [['', 'Same as now'], ['3840', '3840 px'], ['1920', '1920 px'], ['1280', '1280 px'], ['800', '800 px'], ['400', '400 px']]
  if (a === 'pdf') out.push({ id: 'pages', name: 'Pages', type: 'text', def: '', hint: 'All, or like 1-3, 7' }, { id: 'password', name: 'Password, if it has one', type: 'text', def: '' })
  if (a === 'pdf' && b !== 'image' || a === 'image' && b === 'doc') out.push({ id: 'lang', name: a === 'pdf' ? 'Language, for scanned pages' : 'Language of the words', type: 'lang', def: 'eng' })
  if (a === 'pdf' && b === 'doc' && !['txt', 'bbcode'].includes(to)) sel('pictures', 'Pictures', [['yes', 'Keep them'], ['no', 'Leave them out']], 'yes')
  if (b === 'image' && ['pdf', 'doc', 'sheet'].includes(a)) sel('dpi', 'Sharpness', [['96', 'Screen'], ['150', 'Good'], ['300', 'Print']], '150')
  if (b === 'image' && ['jpg', 'webp', 'avif', 'jxl', 'heic', 'jp2'].includes(to)) out.push({ id: 'quality', name: 'Quality', type: 'range', min: 10, max: 100, def: 88 })
  if (b === 'image' && ['image', 'audio', 'font'].includes(a) && !['svg', 'ico', 'cur'].includes(to)) sel('max', 'Longest side', size, '')
  if (to === 'svg') sel('colors', 'Colors', [['2', '2, for logos'], ['8', '8'], ['16', '16'], ['32', '32']], '16')
  if (a === 'image' && ['jpg', 'bmp'].includes(to)) out.push({ id: 'background', name: 'See-through parts become', type: 'color', def: '#ffffff' })
  if (a === 'video' && to === 'gif') { sel('max', 'Width', [['320', '320 px'], ['480', '480 px'], ['720', '720 px']], '480'); sel('fps', 'Smoothness', [['8', '8 pictures a second'], ['12', '12'], ['20', '20']], '12') }
  else if (a === 'video' && b === 'image') { sel('every', 'Take', [['', 'One picture'], ['1', 'One every second'], ['5', 'One every 5 seconds'], ['30', 'One every 30 seconds']], ''); out.push({ id: 'at', name: 'One picture: at second', type: 'number', def: 0, min: 0 }) }
  if (b === 'video') { sel('quality', 'Quality', [['high', 'High'], ['normal', 'Normal'], ['small', 'Small file']], 'normal'); if (a !== 'audio') sel('max', 'Longest side', size.slice(0, 5), '') }
  if (a === 'image' && b === 'video') out.push({ id: 'seconds', name: 'Seconds, for a still picture', type: 'number', def: 5, min: 1 })
  if (b === 'audio' && !['wav', 'flac', 'aiff', 'caf', 'au', 'wv'].includes(to)) sel('rate', 'Quality', [['320', 'Best (320 kbps)'], ['192', 'Good (192 kbps)'], ['128', 'Small (128 kbps)'], ['64', 'Speech (64 kbps)']], '192')
  if (to === 'pdf' && a === 'image') { sel('paper', 'Page', [['fit', 'Same shape as the picture'], ['a4', 'A4'], ['letter', 'US Letter']], 'fit'); sel('margin', 'Edge', [['0', 'None'], ['1', '1 cm'], ['2', '2 cm']], '0') }
  if (to === 'pdf' && ['doc', 'sheet', 'data', 'subs'].includes(a)) { sel('paper', 'Paper', [['a4', 'A4'], ['letter', 'US Letter']], 'a4'); sel('landscape', 'Direction', a === 'sheet' ? [['auto', 'Whatever fits'], ['yes', 'Sideways'], ['no', 'Upright']] : [['no', 'Upright'], ['yes', 'Sideways']], a === 'sheet' ? 'auto' : 'no'); sel('font', 'Letters', [['sans', 'Plain'], ['serif', 'Book']], 'sans') }
  return out
}

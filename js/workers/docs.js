// pandoc turns documents into each other; typst turns them into PDF.
import { serve } from './serve.js'
import { grab } from '../engine.js'
import { createPandocInstance } from '../../vendor/pandoc/core.js'
import * as typst from '../../vendor/typst/compiler.mjs'

const v = p => new URL('../../vendor/' + p, import.meta.url)
let pandoc, typo
const startPandoc = say => pandoc ??= (async () => { const w = await grab(v('pandoc/pandoc.wasm'), 62515002, 'the document engine', say); say?.('Starting the document engine'); return createPandocInstance(w) })().catch(e => { pandoc = null; throw e })
const fontFiles = ['NotoSans_400Regular', 'NotoSans_700Bold', 'NotoSans_400Regular_Italic', 'NotoSans_700Bold_Italic', 'NotoSerif_400Regular', 'NotoSerif_700Bold', 'NotoSerif_400Regular_Italic', 'NotoSerif_700Bold_Italic', 'NotoSansMono_400Regular', 'NotoSansMath_400Regular']
const startTypst = say => typo ??= (async () => {
  await typst.default({ module_or_path: await grab(v('typst/compiler.wasm'), 28325178, 'the PDF engine', say) })
  const b = new typst.TypstCompilerBuilder()
  b.set_dummy_access_model()
  const fonts = await Promise.all(fontFiles.map(f => fetch(v(`fonts/${f}.ttf`)).then(r => r.arrayBuffer())))
  for (const f of fonts) await b.add_raw_font(new Uint8Array(f))
  return b.build()
})().catch(e => { typo = null; throw e })

const reader = { txt: 'markdown', md: 'markdown', wiki: 'mediawiki', tex: 'latex', adoc: 'asciidoc', typ: 'typst', html: 'html' }
const writer = { txt: 'plain', md: 'gfm', wiki: 'mediawiki', tex: 'latex', adoc: 'asciidoc', typ: 'typst', html: 'html5', epub: 'epub3', docbook: 'docbook5' }
const packed = new Set(['docx', 'odt', 'epub', 'pptx'])
const extra = { bbcode: ['bbcode_xenforo', 'bbcode_phpbb', 'bbcode'] }

// Plain text keeps its lines and never means Markdown.
const escapeText = t => t.replace(/\r\n?/g, '\n').split(/\n{2,}/).map(p => '<p>' + p.replace(/&/g, '&amp;').replace(/</g, '&lt;').split('\n').join('<br>') + '</p>').join('\n')

async function convert(input, from, to, more = {}, files = {}) {
  const p = await pandoc
  let data = input
  if (from === 'txt') { data = escapeText(typeof input === 'string' ? input : new TextDecoder().decode(input)); from = 'html' }
  const inName = 'input.' + (from === 'html' ? 'html' : from), out = 'output.' + to
  const o = { from: reader[from] ?? from, to: writer[to] ?? to, 'input-files': [inName], 'output-file': out, ...more }
  // A page title would turn into an extra heading.
  if (from === 'html' && !['html', 'epub'].includes(to)) data = (typeof data === 'string' ? data : new TextDecoder().decode(data)).replace(/<title[^>]*>[\s\S]*?<\/title>/i, '')
  if (!['txt', 'md', 'wiki', 'textile', 'org', 'rst', 'adoc', 'bbcode'].includes(to) && !more.fragment) o.standalone = true
  delete o.fragment
  const r = await p.convert(o, null, { ...files, [inName]: new Blob([data]) })
  const f = r.files[out]
  if (!f) throw new Error(clean(r.stderr) || 'This document could not be read. It may be damaged or empty.')
  return { data: new Uint8Array(await f.arrayBuffer()), media: r.mediaFiles }
}
const clean = s => (s || '').split('\n').map(l => l.trim()).filter(Boolean)[0]?.replace(/^\[?(ERROR|error)\]?:?\s*/, '').slice(0, 200)

const quote = s => '"' + String(s).replace(/[\\"]/g, '\\$&') + '"'
function page(o) {
  const font = { sans: 'Noto Sans', serif: 'Noto Serif', mono: 'Noto Sans Mono' }[o.font] ?? 'Noto Sans'
  return `#set page(paper: ${quote(o.paper === 'letter' ? 'us-letter' : 'a4')}, flipped: ${!!o.landscape}, margin: ${o.margin ?? 2.2}cm${o.numbers ? ', numbering: "1"' : ''})
#set text(font: (${quote(font)}, "Noto Sans", "Noto Sans Math"), size: ${o.size ?? 11}pt, fallback: true)
#set par(justify: false, leading: 0.72em, spacing: 1.15em)
#show heading: set block(above: 1.5em, below: 0.8em)
#show math.equation: set text(font: ("Noto Sans Math", "Noto Sans"))
#show raw: set text(font: ("Noto Sans Mono", "Noto Sans"), size: 0.92em)
#show raw.where(block: true): it => block(fill: luma(244), inset: 10pt, radius: 3pt, width: 100%, it)
#show link: set text(fill: rgb("#1a56c4"))
#show quote.where(block: true): it => block(stroke: (left: 2pt + luma(200)), inset: (left: 12pt, y: 2pt), it.body)
#show image: it => layout(size => { let m = measure(it); if m.width > size.width { block(width: size.width, scale(size.width / m.width * 100%, reflow: true, origin: top + left, it)) } else { it } })
#set table(stroke: 0.5pt + luma(180), inset: 6pt)
#show figure.where(kind: table): set block(breakable: true)
#show figure.where(kind: table): set align(left)
#show figure.caption: it => it.body
#let horizontalrule = line(length: 100%, stroke: 0.5pt + luma(180))
`
}
async function toPdf(typ, media, say) {
  const c = await startTypst(say)
  say?.('Laying out the PDF')
  c.reset_shadow()
  for (const [k, b] of Object.entries(media ?? {})) c.map_shadow('/' + k.replace(/^\.?\//, ''), new Uint8Array(b instanceof Blob ? await b.arrayBuffer() : b))
  c.add_source('/main.typ', typ)
  const r = c.compile('/main.typ', undefined, 'pdf', 3)
  if (!r.result) throw new Error('The PDF could not be made: ' + (r.diagnostics?.[0]?.message ?? r.diagnostics?.[0] ?? 'unknown reason'))
  return r.result.slice()
}

serve({
  async convert({ data, from, to, title, options = {}, files }, say) {
    await startPandoc(say)
    say('Converting')
    const more = { metadata: { ...(title && ['html', 'epub', 'typ', 'tex'].includes(to) ? { pagetitle: title, ...(to === 'epub' ? { title } : {}) } : {}) } }
    if (to === 'pdf') {
      // Pictures come out as separate files, which the PDF engine then picks up.
      const r = await convert(data, from, 'typ', { fragment: true, 'extract-media': 'media' }, files)
      const media = { ...(files ?? {}), ...r.media }
      return toPdf(page(options) + new TextDecoder().decode(r.data).replace(/\n<[^\s>]+>\n/g, '\n').replace(/align\(center\)\[#table\(/g, 'align(left)[#table('), media, say)
    }
    if (to === 'bbcode') { for (const w of extra.bbcode) try { writer.bbcode = w; return (await convert(data, from, to, more, files)).data } catch (e) { if (w === 'bbcode') throw e } }
    if (to === 'html') more['embed-resources'] = true
    if (to === 'txt') more.wrap = 'none'
    if (['md', 'wiki', 'adoc', 'org', 'rst'].includes(to)) more.wrap = 'none'
    const r = await convert(data, from, to, more, files)
    // Text formats can't hold pictures, so hand those over next to the text.
    return r.data
  },
  // Ready-made typst, for things like invoices.
  async typst({ source, media }, say) { return toPdf(source, media, say) }
})

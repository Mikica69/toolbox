import { serve } from './serve.js'
import { zlibSync, unzlibSync } from '../../vendor/fflate.js'
const mods = {}
const woff2 = name => mods[name] ??= (async () => { const t = await (await fetch(new URL(`../../vendor/woff2/${name}.js`, import.meta.url))).text(); const m = {}; await new Promise((yes, no) => { m.onRuntimeInitialized = yes; m.onAbort = no; new Function('Module', 'module', 'exports', t)(m, undefined, undefined) }); return m })()

function toWoff(sfnt) {
  const d = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength), n = d.getUint16(4), tables = []
  for (let i = 0; i < n; i++) { const o = 12 + i * 16, at = d.getUint32(o + 8), len = d.getUint32(o + 12), raw = sfnt.subarray(at, at + len), z = zlibSync(raw, { level: 9 }); tables.push({ tag: d.getUint32(o), sum: d.getUint32(o + 4), len, data: z.length < len ? z : raw }) }
  const pad = x => (x + 3) & ~3, size = 44 + n * 20 + tables.reduce((s, t) => s + pad(t.data.length), 0), out = new Uint8Array(size), v = new DataView(out.buffer)
  v.setUint32(0, 0x774F4646); v.setUint32(4, d.getUint32(0)); v.setUint32(8, size); v.setUint16(12, n); v.setUint32(16, 12 + n * 16 + tables.reduce((s, t) => s + pad(t.len), 0)); v.setUint16(20, 1)
  let at = 44 + n * 20
  tables.forEach((t, i) => { const o = 44 + i * 20; v.setUint32(o, t.tag); v.setUint32(o + 4, at); v.setUint32(o + 8, t.data.length); v.setUint32(o + 12, t.len); v.setUint32(o + 16, t.sum); out.set(t.data, at); at += pad(t.data.length) })
  return out
}
function fromWoff(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), n = d.getUint16(12), pad = x => (x + 3) & ~3, tables = []
  for (let i = 0; i < n; i++) { const o = 44 + i * 20, at = d.getUint32(o + 4), c = d.getUint32(o + 8), len = d.getUint32(o + 12), raw = b.subarray(at, at + c); tables.push({ tag: d.getUint32(o), sum: d.getUint32(o + 16), data: c < len ? unzlibSync(raw) : raw }) }
  const out = new Uint8Array(12 + n * 16 + tables.reduce((s, t) => s + pad(t.data.length), 0)), v = new DataView(out.buffer), p = 2 ** Math.floor(Math.log2(n))
  v.setUint32(0, d.getUint32(4)); v.setUint16(4, n); v.setUint16(6, p * 16); v.setUint16(8, Math.log2(p)); v.setUint16(10, n * 16 - p * 16)
  let at = 12 + n * 16
  tables.forEach((t, i) => { const o = 12 + i * 16; v.setUint32(o, t.tag); v.setUint32(o + 4, t.sum); v.setUint32(o + 8, at); v.setUint32(o + 12, t.data.length); out.set(t.data, at); at += pad(t.data.length) })
  return out
}
serve({
  async convert({ data, to }) {
    const sig = String.fromCharCode(...data.subarray(0, 4))
    let raw = data
    if (sig === 'wOF2') { raw = (await woff2('decompress')).decompress(data); if (!raw) throw new Error('This font could not be read') } else if (sig === 'wOFF') raw = fromWoff(data)
    else if (sig !== 'OTTO' && sig !== 'true' && !(data[0] === 0 && data[1] === 1)) throw new Error('This is not a font that can be read')
    raw = new Uint8Array(raw)
    if (to === 'woff2') { const r = (await woff2('compress')).compress(raw); if (!r) throw new Error('This font could not be packed'); return new Uint8Array(r) }
    if (to === 'woff') return toWoff(raw)
    return raw
  }
})

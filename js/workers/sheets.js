// Runs apart from the page, so a nasty file can't touch it.
import { serve } from './serve.js'
import * as yaml from '../../vendor/yaml.js'
let X
const start = async () => { if (!X) { const t = await (await fetch(new URL('../../vendor/xlsx.js', import.meta.url))).text(); (0, eval)(t + ';self.XLSX=XLSX'); X = self.XLSX } return X }
const enc = s => new TextEncoder().encode(s), dec = b => new TextDecoder().decode(b)

const books = { xlsx: 'xlsx', xls: 'biff8', ods: 'ods', xlsb: 'xlsb', dif: 'dif', sylk: 'sylk', dbf: 'dbf' }
const text = new Set(['csv', 'tsv'])
function open(data, from) {
  if (text.has(from)) return X.read(dec(data).replace(/^\uFEFF/, ''), { type: 'string', raw: false, cellDates: true, dateNF: 'yyyy-mm-dd', ...(from === 'tsv' ? { FS: '\t' } : {}) })
  return X.read(data, { type: 'array', cellDates: true, cellNF: true })
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const html = b => b.SheetNames.map(n => {
  const rows = X.utils.sheet_to_json(b.Sheets[n], { header: 1, raw: false, defval: '', blankrows: false })
  if (!rows.length) return ''
  const w = Math.max(...rows.map(r => r.length)), row = (r, t) => '<tr>' + Array.from({ length: w }, (_, i) => `<${t}>${esc(r[i] ?? '')}</${t}>`).join('') + '</tr>'
  return (b.SheetNames.length > 1 ? `<h2>${esc(n)}</h2>` : '') + `<table><thead>${row(rows[0], 'th')}</thead><tbody>${rows.slice(1).map(r => row(r, 'td')).join('')}</tbody></table>`
}).join('\n')

// Nested data becomes columns like address.city
const flat = (o, pre = '', out = {}) => { for (const [k, v] of Object.entries(o)) v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) ? flat(v, pre + k + '.', out) : out[pre + k] = Array.isArray(v) ? v.every(x => typeof x !== 'object') ? v.join(', ') : JSON.stringify(v) : v; return out }
const rowsOf = d => { if (!Array.isArray(d)) { const a = d && typeof d === 'object' && Object.values(d).find(x => Array.isArray(x) && x.some(y => y && typeof y === 'object')); d = a || [d] } return d.map(x => x && typeof x === 'object' ? flat(x) : { value: x }) }

function parseXml(s) {
  // Small reader without a page: elements, attributes and text are all most data files use.
  const root = { n: '', a: {}, c: [], t: '' }, stack = [root], un = t => t.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/gi, (_, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()])
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g
  let m, end = 0
  while ((m = re.exec(s))) {
    if (m.index !== end) throw new Error('This is not valid XML')
    end = re.lastIndex
    const top = stack.at(-1)
    if (m[1] !== undefined) top.t += m[1]
    else if (m[2]) { if (stack.length < 2 || top.n !== m[2]) throw new Error('This is not valid XML: ' + m[2] + ' is closed in the wrong place'); stack.pop() }
    else if (m[3]) { const e = { n: m[3], a: {}, c: [], t: '' }; for (const a of (m[4] ?? '').matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) e.a[a[1]] = un(a[2] ?? a[3]); top.c.push(e); if (!m[5]) stack.push(e) }
    else if (m[6]) top.t += un(m[6])
  }
  if (stack.length !== 1 || end !== s.length || !root.c.length) throw new Error('This is not valid XML')
  const val = e => {
    if (!e.c.length && !Object.keys(e.a).length) return e.t.trim()
    const o = {}
    for (const [k, v] of Object.entries(e.a)) o['@' + k] = v
    for (const c of e.c) { const v = val(c); if (Object.hasOwn(o, c.n)) (Array.isArray(o[c.n]) ? o[c.n] : (o[c.n] = [o[c.n]])).push(v); else o[c.n] = v }
    if (e.t.trim()) o['#text'] = e.t.trim()
    return o
  }
  return { [root.c[0].n]: val(root.c[0]) }
}
function toXml(d) {
  const tag = k => { k = String(k).replace(/[^\p{L}\p{N}_.-]/gu, '_'); return /^[\p{L}_]/u.test(k) ? k : '_' + k }
  const el = (k, v, pad) => {
    if (Array.isArray(v)) return v.map(x => el(k, x, pad)).join('')
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      const at = Object.entries(v).filter(([a, x]) => a[0] === '@' && typeof x !== 'object').map(([a, x]) => ` ${tag(a.slice(1))}="${esc(x).replace(/"/g, '&quot;')}"`).join(''), kids = Object.entries(v).filter(([a]) => a[0] !== '@' && a !== '#text')
      return `${pad}<${tag(k)}${at}>${v['#text'] !== undefined ? esc(v['#text']) : ''}${kids.length ? '\n' + kids.map(([a, x]) => el(a, x, pad + '  ')).join('') + pad : ''}</${tag(k)}>\n`
    }
    return `${pad}<${tag(k)}>${v === null || v === undefined ? '' : esc(v instanceof Date ? v.toISOString() : v)}</${tag(k)}>\n`
  }
  const one = d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 1 && !Array.isArray(Object.values(d)[0])
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + (one ? el(Object.keys(d)[0], Object.values(d)[0], '') : el('data', Array.isArray(d) ? { item: d } : d, ''))
}
function readData(b, from) {
  const s = dec(b).replace(/^\uFEFF/, '')
  try {
    if (from === 'json') return JSON.parse(s)
    if (from === 'jsonl') return s.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l))
    if (from === 'yaml') { const all = []; (yaml.loadAll ?? yaml.default.loadAll)(s, x => all.push(x)); if (!all.length) { const r = (yaml.loadAll ?? yaml.default.loadAll)(s); if (Array.isArray(r)) all.push(...r) } return all.length === 1 ? all[0] : all }
  } catch (e) { throw new Error(`This is not valid ${from.toUpperCase()}: ${e.message.split('\n')[0]}`) }
  return parseXml(s)
}
const plain = d => JSON.parse(JSON.stringify(d))
function writeData(d, to) {
  if (to === 'json') return enc(JSON.stringify(d, null, 2) + '\n')
  if (to === 'jsonl') return enc((Array.isArray(d) ? d : [d]).map(x => JSON.stringify(x)).join('\n') + '\n')
  if (to === 'yaml') return enc((yaml.dump ?? yaml.default.dump)(plain(d), { lineWidth: 120 }))
  return enc(toXml(plain(d)))
}
function writeBook(b, to) {
  if (text.has(to)) {
    const many = b.SheetNames.filter(n => b.Sheets[n]['!ref'])
    return (many.length ? many : b.SheetNames).map(n => ({ name: many.length > 1 ? n : '', data: enc('\uFEFF' + X.utils.sheet_to_csv(b.Sheets[n], { FS: to === 'tsv' ? '\t' : ',' })) }))
  }
  return [{ name: '', data: new Uint8Array(X.write(b, { bookType: books[to], type: 'array', compression: true })) }]
}

serve({
  async sheet({ data, from, to }) { await start(); return writeBook(open(data, from), to) },
  async toHtml({ data, from }) { await start(); const b = open(data, from), wide = Math.max(1, ...b.SheetNames.map(n => b.Sheets[n]['!ref'] ? X.utils.decode_range(b.Sheets[n]['!ref']).e.c + 1 : 0)); return { html: html(b), wide } },
  async toData({ data, from, to }) { await start(); const b = open(data, from), all = Object.fromEntries(b.SheetNames.map(n => [n, X.utils.sheet_to_json(b.Sheets[n], { defval: null })])); return writeData(b.SheetNames.length === 1 ? all[b.SheetNames[0]] : all, to) },
  async data({ data, from, to }) { return writeData(readData(data, from), to) },
  async dataToSheet({ data, from, to }) { await start(); const b = X.utils.book_new(); X.utils.book_append_sheet(b, X.utils.json_to_sheet(rowsOf(readData(data, from))), 'Sheet1'); return writeBook(b, to) },
  async htmlToSheet({ data, to }) { await start(); const s = dec(data); if (!/<table/i.test(s)) throw new Error('There is no table in this file'); return writeBook(X.read(s, { type: 'string' }), to) },
  // Word 97-2003: only the words, found through the file's own list of text pieces.
  async oldDoc({ data }) {
    await start()
    let box; try { box = X.CFB.read(data, { type: 'buffer' }) } catch { throw new Error('This is not an old Word document') }
    const get = n => { const f = X.CFB.find(box, n); return f && new Uint8Array(f.content) }
    const w = get('WordDocument'); if (!w) throw new Error('This is not an old Word document')
    const d = new DataView(w.buffer, w.byteOffset, w.byteLength), flags = d.getUint16(10, true)
    if (flags & 0x100) throw new Error('This document has a password')
    const t = get(flags & 0x200 ? '1Table' : '0Table'); if (!t) throw new Error('This Word document is too old to read')
    const v = new DataView(t.buffer, t.byteOffset, t.byteLength), end = d.getUint32(0x1A2, true) + d.getUint32(0x1A6, true)
    let at = d.getUint32(0x1A2, true), text = '', left = d.getUint32(0x4C, true)
    while (at < end && t[at] === 1) at += 3 + v.getUint16(at + 1, true)
    const n = (v.getUint32(at + 1, true) - 4) / 12; at += 5
    for (let i = 0; i < n && left > 0; i++) {
      const len = Math.min(left, v.getUint32(at + 4 * (i + 1), true) - v.getUint32(at + 4 * i, true)), fc = v.getUint32(at + 4 * (n + 1) + 8 * i + 2, true); left -= len
      text += fc & 0x40000000 ? new TextDecoder('windows-1252').decode(w.subarray((fc & 0x3FFFFFFF) / 2, (fc & 0x3FFFFFFF) / 2 + len)) : new TextDecoder('utf-16le').decode(w.subarray(fc, fc + len * 2))
    }
    // Field codes hide between 13 and 14; 7 ends a table cell.
    text = text.replace(/\x13[^\x13\x14\x15]*\x14/g, '').replace(/\x13[^\x15]*\x15/g, '').replace(/[\x13-\x15\x01\x08\x02\x05]/g, '').replace(/\x07/g, '\t').replace(/\x0b/g, '\n').replace(/[\r\x0c]/g, '\n\n')
    return text.replace(/\n{3,}/g, '\n\n').trim() + '\n'
  },
  // pages: [{ name, rows: [[...]] }]
  async rowsToSheet({ pages, to }) { await start(); const b = X.utils.book_new(); const num = v => typeof v === 'string' && /^-?\d{1,3}(,\d{3})+(\.\d+)?$|^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v.trim()) ? +v.replace(/,/g, '') : v; pages.forEach(p => X.utils.book_append_sheet(b, X.utils.aoa_to_sheet(p.rows.map(r => r.map(num))), p.name)); return writeBook(b, to) }
})

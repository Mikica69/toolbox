import { h, btn, copy, toast, form, download, pick, errorText } from '../ui.js'
import { call } from '../engine.js'
const area = (label, o = {}) => h('textarea.mono', { rows: 14, 'aria-label': label, placeholder: label, spellcheck: false, ...o })
const mini = (t, fn) => btn(t, fn, { sm: true })
const load = async t => { const [f] = await pick(); if (f) { t.value = await f.text(); t.dispatchEvent(new Event('input')) } }
const dropIn = t => ({ files: async ([f]) => { t.value = await f.text(); t.dispatchEvent(new Event('input')) } })

// Where a JSON text goes wrong (browsers do not always say).
export function wrongAt(s) {
  let i = 0; const ws = () => { while (' \t\n\r'.includes(s[i]) && i < s.length) i++ }, need = c => { ws(); if (s[i] !== c) throw 0; i++ }
  const str = () => { ws(); const m = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y; m.lastIndex = i; const r = m.exec(s); if (!r) throw 0; i = m.lastIndex }
  const list = (end, one) => { i++; ws(); if (s[i] === end) { i++; return } for (;;) { one(); ws(); if (s[i] === end) { i++; return } need(',') } }
  const val = () => { ws(); if (s[i] === '{') return list('}', () => { str(); need(':'); val() }); if (s[i] === '[') return list(']', val); if (s[i] === '"') return str(); const m = /true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y; m.lastIndex = i; const r = m.exec(s); if (!r) throw 0; i = m.lastIndex }
  try { val(); ws(); return i < s.length ? i : null } catch { return i }
}
function json(root) {
  const t = area('Paste JSON here', { rows: 20 }), info = h('p.note', { style: { margin: 0 } }, 'Paste something to check it.')
  const parse = () => { try { return { v: JSON.parse(t.value) } } catch { const n = wrongAt(t.value) ?? 0, line = t.value.slice(0, n).split('\n').length, c = t.value[n]; return { n, e: `Mistake in line ${line}: ${c === undefined ? 'the end is missing' : `"${c}" does not belong here`}` } } }
  const check = () => { if (!t.value.trim()) { info.className = 'note'; info.textContent = 'Paste something to check it.'; return } const r = parse(); info.className = r.e ? 'bad' : 'note'; info.textContent = r.e ?? `Valid. ${Array.isArray(r.v) ? r.v.length + ' items' : r.v && typeof r.v === 'object' ? Object.keys(r.v).length + ' keys' : typeof r.v}, ${t.value.length.toLocaleString('en')} characters` }
  const change = fn => () => { const r = parse(); if (r.e) { check(); if (r.n !== null && r.n !== undefined) { t.focus(); t.setSelectionRange(r.n, r.n + 1) } return } t.value = fn(r.v); check() }
  const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v
  const as = to => async () => { try { const b = await call('sheets', 'data', { data: new TextEncoder().encode(t.value), from: 'json', to }); const s = new TextDecoder().decode(b); outp.hidden = false; outp.textContent = s; copyOut.hidden = false } catch (e) { toast(errorText(e)) } }
  const outp = h('.out.mono', { hidden: true }), copyOut = btn('Copy this', () => copy(outp.textContent), { icon: 'copy' }); copyOut.hidden = true
  t.oninput = check
  root.append(h('.panel.stack', h('.bar', mini('Make it readable', change(v => JSON.stringify(v, null, 2))), mini('Squeeze', change(v => JSON.stringify(v))), mini('Sort the keys', change(v => JSON.stringify(sort(v), null, 2))), mini('As YAML', as('yaml')), mini('As XML', as('xml')), h('span.push'), mini('Open a file', () => load(t)), btn('Copy', () => copy(t.value), { sm: true, icon: 'copy' })), t, info, outp, h('.bar', copyOut)))
  return dropIn(t)
}
const cyr = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ж: 'ž', з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š' }
export const toLatin = s => s.replace(/[Ѐ-ӿ]/g, (c, i) => { const l = cyr[c.toLowerCase()]; if (!l) return c; if (c === c.toLowerCase()) return l; const n = s[i + 1]; return l.length > 1 && !(n && /\p{Lu}/u.test(n)) ? l[0].toUpperCase() + l.slice(1) : l.toUpperCase() })
export const toCyr = s => { const m = Object.fromEntries(Object.entries(cyr).map(([a, b]) => [b, a])); return s.replace(/lj|nj|dž|[a-zčćžšđ]/gi, c => { const x = m[c.toLowerCase()]; return x ? c[0] === c[0].toLowerCase() ? x : x.toUpperCase() : c }) }
function text(root) {
  const t = area('Write or paste text here', { rows: 16 }), stat = h('.stats'); t.classList.remove('mono')
  const count = () => { const s = t.value, w = s.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0; stat.replaceChildren(...[[w, 'words'], [[...s].length, 'characters'], [[...s.replace(/\s/g, '')].length, 'without spaces'], [s ? s.split('\n').length : 0, 'lines'], [s.split(/[.!?…]+(?:\s|$)/).filter(x => x.trim()).length, 'sentences'], [Math.ceil(w / 220), 'min to read']].map(([n, l]) => h('div', h('b', n.toLocaleString('en')), h('span', l)))) }
  const undo = [], set = v => { undo.push(t.value); t.value = v; count() }, lines = fn => () => set(fn(t.value.split('\n')).join('\n')), all = fn => () => set(fn(t.value)), by = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare
  const row = (n, ...b) => h('.bar', h('span.note', { style: { width: '86px' } }, n), b), f = h('input', { placeholder: 'Find', style: { width: '170px' } }), r = h('input', { placeholder: 'Replace with', style: { width: '170px' } })
  t.oninput = count; count()
  root.append(h('.panel.stack', stat, t, row('Letters', mini('ALL BIG', all(s => s.toUpperCase())), mini('all small', all(s => s.toLowerCase())), mini('Every Word', all(s => s.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()))), mini('Like a sentence', all(s => s.toLowerCase().replace(/(^|[.!?]\s+|\n)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()))), mini('To latinica', all(toLatin)), mini('To ćirilica', all(toCyr)), mini('No accents', all(s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'dj').replace(/Đ/g, 'Dj')))),
    row('Lines', mini('Sort A to Z', lines(l => l.sort(by))), mini('Sort Z to A', lines(l => l.sort((a, b) => by(b, a)))), mini('Mix up', lines(l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[l[i], l[j]] = [l[j], l[i]] } return l })), mini('Remove repeats', lines(l => [...new Set(l)])), mini('Remove empty', lines(l => l.filter(x => x.trim()))), mini('Number them', lines(l => l.map((x, i) => `${i + 1}. ${x}`))), mini('Join into one', all(s => s.replace(/\s*\n\s*/g, ' ').trim()))),
    row('Clean', mini('Extra spaces', all(s => s.replace(/[ \t\u00a0]+/g, ' ').replace(/^ | $/gm, ''))), mini('HTML tags', all(s => new DOMParser().parseFromString(s, 'text/html').body.textContent)), mini('Emoji', all(s => s.replace(/\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\ufe0f|[\u{1f3fb}-\u{1f3ff}])*/gu, ''))), mini('Backwards', all(s => [...s].reverse().join('')))),
    row('Replace', f, r, mini('Replace all', () => { if (!f.value) return; const n = t.value.split(f.value).length - 1; set(t.value.split(f.value).join(r.value)); toast(`${n} replaced`) })),
    h('.bar', h('button.btn.on', { type: 'button', onclick: () => copy(t.value) }, 'Copy'), btn('Undo', () => { if (undo.length) { t.value = undo.pop(); count() } }, { icon: 'undo' }), btn('Save as text', () => download(new Blob([t.value], { type: 'text/plain' }), 'text.txt'), { icon: 'down' }), mini('Open a file', () => load(t)))))
  return dropIn(t)
}
// Longest common part, line by line.
export function diff(a, b) {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++
  let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e), n = x.length, m = y.length, out = a.slice(0, s).map(t => [' ', t])
  if (n * m > 2.5e7) out.push(...x.map(t => ['-', t]), ...y.map(t => ['+', t]))
  else { const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && x[i] === y[j]) { out.push([' ', x[i]]); i++; j++ } else if (i < n && (j >= m || L[i + 1][j] >= L[i][j + 1])) out.push(['-', x[i++]]); else out.push(['+', y[j++]]) } }
  return [...out, ...a.slice(a.length - e).map(t => [' ', t])]
}
function compare(root) {
  const a = area('The first text'), b = area('The second text'), o = { by: 'line' }, out = h('div')
  const run = () => { if (!a.value && !b.value) return out.replaceChildren(); const words = o.by === 'word', cut = s => words ? s.split(/(\s+)/).filter(Boolean) : s.split('\n'), d = diff(cut(a.value), cut(b.value)), plus = d.filter(x => x[0] === '+' && x[1].trim()).length, minus = d.filter(x => x[0] === '-' && x[1].trim()).length; out.replaceChildren(h('p', h('b', !plus && !minus ? 'The two texts are the same.' : `${minus} ${words ? 'words' : 'lines'} gone, ${plus} new`)), h('.diff.mono' + (words ? '.words' : ''), d.slice(0, 5000).map(([k, t]) => h(words ? 'span' : 'div', { class: k === '+' ? 'add' : k === '-' ? 'del' : '' }, words ? t : `${k} ${t}`)))) }
  a.oninput = b.oninput = run
  root.append(h('.panel.stack', h('.two', h('.stack', h('.bar', h('b', 'Before'), h('span.push'), mini('Open a file', () => load(a))), a), h('.stack', h('.bar', h('b', 'After'), h('span.push'), mini('Open a file', () => load(b))), b)), form([{ id: 'by', name: 'Compare', type: 'select', values: [['line', 'Line by line'], ['word', 'Word by word']] }], o, run), out))
  return { files: async fs => { if (fs[1]) { a.value = await fs[0].text(); b.value = await fs[1].text() } else (a.value ? b : a).value = await fs[0].text(); run() } }
}
const u8 = s => new TextEncoder().encode(s), un = b => new TextDecoder('utf-8', { fatal: true }).decode(b), b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
export const codes = {
  base64: ['Base64', s => b64(u8(s)), s => un(Uint8Array.from(atob(s.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))], url: ['Link (URL)', encodeURIComponent, s => decodeURIComponent(s.replace(/\+/g, ' '))], html: ['HTML', s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), s => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent],
  hex: ['Hex', s => Array.from(u8(s), b => b.toString(16).padStart(2, '0')).join(' '), s => { const m = s.replace(/0x|[\s,:]/gi, ''); if (/[^\da-f]/i.test(m) || m.length % 2) throw 0; return un(Uint8Array.from(m.match(/../g) ?? [], x => parseInt(x, 16))) }], bin: ['Zeros and ones', s => Array.from(u8(s), b => b.toString(2).padStart(8, '0')).join(' '), s => { const m = s.replace(/\s/g, ''); if (/[^01]/.test(m) || m.length % 8) throw 0; return un(Uint8Array.from(m.match(/.{8}/g) ?? [], x => parseInt(x, 2))) }],
  morse: ['Morse', s => [...s.toLowerCase()].map(c => c === ' ' ? '/' : MORSE[c] ?? '').filter(Boolean).join(' '), s => s.trim().split(/\s+/).map(c => c === '/' ? ' ' : Object.keys(MORSE).find(k => MORSE[k] === c) ?? '?').join('')], uni: ['\\u codes', s => [...s].map(c => c.codePointAt(0) < 128 ? c : [...Array(c.length)].map((_, i) => '\\u' + c.charCodeAt(i).toString(16).padStart(4, '0')).join('')).join(''), s => s.replace(/\\u([\da-f]{4})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)))]
}
const MORSE = Object.fromEntries('a.- b-... c-.-. d-.. e. f..-. g--. h.... i.. j.--- k-.- l.-.. m-- n-. o--- p.--. q--.- r.-. s... t- u..- v...- w.-- x-..- y-.-- z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----. ..-.-.- ,--..-- ?..--.. !-.-.-- /-..-. @.--.-.'.split(' ').map(x => [x[0], x.slice(1)]))
function encode(root) {
  const a = area('Plain text'), b = area('Encoded'), o = { how: 'base64' }, bad = h('p.bad', { style: { margin: 0 }, hidden: true }, 'This can’t be decoded. Check that the right type is chosen.'); let last = a
  const run = () => { bad.hidden = true; if (last === a) b.value = codes[o.how][1](a.value); else try { a.value = codes[o.how][2](b.value) } catch { a.value = ''; bad.hidden = !b.value } }
  a.oninput = () => { last = a; run() }; b.oninput = () => { last = b; run() }
  root.append(h('.panel.stack', form([{ id: 'how', name: 'Type', type: 'select', values: Object.entries(codes).map(([k, v]) => [k, v[0]]) }], o, run), h('.two', h('.stack', a, h('.bar', btn('Copy', () => copy(a.value), { sm: true, icon: 'copy' }))), h('.stack', b, h('.bar', btn('Copy', () => copy(b.value), { sm: true, icon: 'copy' }), mini('A file to Base64', async () => { const [f] = await pick(); if (f) { b.value = `data:${f.type || 'application/octet-stream'};base64,${b64(new Uint8Array(await f.arrayBuffer()))}` } })))), bad))
}
export default { json, text, compare, encode }

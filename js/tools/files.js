import { h, btn, form, dropZone, toast, results, working, copy, errorText, download, saveAll, icon } from '../ui.js'
import { pack, stem, mime } from '../convert.js'
import { call, mb } from '../engine.js'
import { detect, extOf, label, color } from '../formats.js'

export function md5(b) {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], full = b.length >> 6 << 6, tail = new Uint8Array(((b.length - full + 9 + 63) >> 6) << 6)
  tail.set(b.subarray(full)); tail[b.length - full] = 128; const tv = new DataView(tail.buffer); tv.setUint32(tail.length - 8, b.length * 8 >>> 0, true); tv.setUint32(tail.length - 4, Math.floor(b.length / 2 ** 29), true)
  let A = 0x67452301, B = 0xefcdab89 | 0, C = 0x98badcfe | 0, D = 0x10325476; const M = new Int32Array(16)
  const part = (v, n) => { for (let o = 0; o < n; o += 64) { for (let i = 0; i < 16; i++) M[i] = v.getInt32(o + i * 4, true); let a = A, x = B, c = C, d = D; for (let i = 0; i < 64; i++) { const r = i >> 4; let f, g; if (r === 0) { f = x & c | ~x & d; g = i } else if (r === 1) { f = d & x | ~d & c; g = (5 * i + 1) & 15 } else if (r === 2) { f = x ^ c ^ d; g = (3 * i + 5) & 15 } else { f = c ^ (x | ~d); g = 7 * i & 15 } f = f + a + K[i] + M[g] | 0; a = d; d = c; c = x; const s = S[r * 4 + (i & 3)]; x = x + (f << s | f >>> 32 - s) | 0 } A = A + a | 0; B = B + x | 0; C = C + c | 0; D = D + d | 0 } }
  part(new DataView(b.buffer, b.byteOffset, b.byteLength), full); part(tv, tail.length)
  const o = new DataView(new ArrayBuffer(16)); [A, B, C, D].forEach((x, i) => o.setInt32(i * 4, x, true)); return hex(new Uint8Array(o.buffer))
}
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')

/* Locked files: "TBX1", salt, iv, then the name and the content, all under AES-256. */
const key = async (pass, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
export async function lock(f, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), n = new TextEncoder().encode(f.name), body = new Uint8Array(4 + n.length + f.size); new DataView(body.buffer).setUint32(0, n.length); body.set(n, 4); body.set(new Uint8Array(await f.arrayBuffer()), 4 + n.length)
  return new Blob(['TBX1', salt, iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), body)])
}
export async function unlock(f, pass) {
  const b = new Uint8Array(await f.arrayBuffer()); let o
  try { o = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(20, 32) }, await key(pass, b.subarray(4, 20)), b.subarray(32))) } catch { throw new Error('Wrong password, or the file was changed') }
  const n = new DataView(o.buffer).getUint32(0), name = new TextDecoder().decode(o.subarray(4, 4 + n)); return { name, blob: new Blob([o.subarray(4 + n)], { type: mime(detect(name)) }) }
}
const isLocked = async f => (await f.slice(0, 4).text()) === 'TBX1'

function rename(root, start) {
  let files = []; const o = { how: 'number', base: 'photo', first: 1, find: '', to: '', text: '', case: 'same' }, panel = h('.panel'), list = h('table.plain'); root.append(panel)
  const zone = () => panel.replaceChildren(dropZone({ title: 'Drop the files here', onfiles: add, note: 'You get them back in one zip, with the new names.' }))
  const names = () => { const used = new Set(); return files.map((f, i) => { const m = /^(.*?)(\.[^.]*)?$/.exec(f.name), ext = m[2] ?? ''; let n = m[1]; if (o.how === 'number') n = `${o.base} ${String((+o.first || 0) + i).padStart(String((+o.first || 0) + files.length - 1).length, '0')}`.trim(); if (o.how === 'replace' && o.find) n = n.split(o.find).join(o.to); if (o.how === 'before') n = o.text + n; if (o.how === 'after') n += o.text; if (o.case === 'low') n = n.toLowerCase(); if (o.case === 'up') n = n.toUpperCase(); if (o.case === 'clean') n = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'dj').replace(/Đ/g, 'Dj').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, ''); n = n.replace(/[\\/:*?"<>|]/g, '_') || 'file'; let r = n + ext, k = 2; while (used.has(r.toLowerCase())) r = `${n} (${k++})${ext}`; used.add(r.toLowerCase()); return r }) }
  const show = () => { const n = names(); list.replaceChildren(h('tr', h('th', 'Now'), h('th', 'New name')), ...files.slice(0, 200).map((f, i) => h('tr', h('td', f.name), h('td', n[i])))) }
  function add(f) { files.push(...f); files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); const out = h('div'); panel.replaceChildren(form([{ id: 'how', name: 'What to do', type: 'select', values: [['number', 'New name with numbers'], ['replace', 'Find and replace'], ['before', 'Add in front'], ['after', 'Add at the end'], ['none', 'Only change the letters']] }, { id: 'base', name: 'New name', type: 'text', show: v => v.how === 'number' }, { id: 'first', name: 'First number', type: 'number', show: v => v.how === 'number' }, { id: 'find', name: 'Find', type: 'text', show: v => v.how === 'replace' }, { id: 'to', name: 'Replace with', type: 'text', show: v => v.how === 'replace' }, { id: 'text', name: 'Words to add', type: 'text', show: v => v.how === 'before' || v.how === 'after' }, { id: 'case', name: 'Letters', type: 'select', values: [['same', 'As they are'], ['low', 'all small'], ['up', 'ALL BIG'], ['clean', 'Only safe-for-web letters']] }], o, show), h('div', { style: { margin: '18px 0', maxHeight: '46svh', overflow: 'auto' } }, list), h('.bar', h('button.go', { type: 'button', onclick: async () => { const n = names(); const r = await working(out, ctx => pack(files.map((f, i) => ({ name: n[i], blob: f })), 'zip', ctx)); if (r) download(new Blob([r], { type: 'application/zip' }), 'renamed.zip') } }, 'Get them'), btn('Clear', () => { files = []; zone() })), out); show() }
  start.length ? add(start) : zone(); return { files: add }
}
function opener(root, start) {
  const panel = h('.panel'); root.append(panel)
  const zone = msg => panel.replaceChildren(...[dropZone({ title: 'Drop an archive here', multiple: false, onfiles: open, note: 'zip, rar, 7z, tar, gz, iso, cab, dmg, deb, rpm and more' }), msg && h('p.bad', { style: { marginTop: '14px' } }, msg)].filter(Boolean))
  async function open([f], password) {
    const place = h('div'); panel.replaceChildren(place)
    let files
    try { const { say } = { say() { } }; place.append(h('p.note', 'Opening ' + f.name)); files = await call('arc', 'extract', { name: f.name, data: new Uint8Array(await f.arrayBuffer()), password }, { say }) }
    catch (e) { if (/password/i.test(e.message)) { const i = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'off' }); panel.replaceChildren(h('form.stack', { onsubmit: ev => { ev.preventDefault(); open([f], i.value) } }, h('p', { style: { margin: 0 } }, e.message), h('.bar', h('div', { style: { width: '280px' } }, i), h('button.btn.on', 'Open'), btn('Another archive', () => zone())))); i.focus(); return } return zone(errorText(e)) }
    const all = files.map(x => ({ name: x.name, blob: new Blob([x.data], { type: mime(detect(x.name)) }) })), list = h('ul.files'), q = h('input', { placeholder: 'Find a file', oninput: () => show() })
    const show = () => { const m = all.filter(x => x.name.toLowerCase().includes(q.value.toLowerCase())); list.replaceChildren(...m.slice(0, 300).map(x => { const id = detect(x.name); return h('li.file', h('span.tag', { style: { '--k': color(id) } }, id ? label(id) : 'File'), h('.who', h('b', { title: x.name }, x.name), h('small', mb(x.blob.size))), h('.do', btn('Download', () => download(x.blob, x.name), { sm: true, icon: 'down' }))) }), m.length > 300 && h('li.note', `and ${m.length - 300} more`) || '') }
    show(); panel.replaceChildren(h('.bar', { style: { marginBottom: '16px' } }, h('button.btn.on', { type: 'button', onclick: () => saveAll(all, stem(f.name)) }, icon('down'), 'Download all as a zip'), h('span.note', `${all.length} ${all.length === 1 ? 'file' : 'files'}, ${mb(all.reduce((s, x) => s + x.blob.size, 0))}`), h('span.push'), btn('Another archive', () => zone())), all.length > 12 && h('div', { style: { marginBottom: '12px' } }, q) || '', list)
  }
  start.length ? open(start) : zone(); return { files: open }
}

export default {
  'make-zip': {
    multiple: true, button: 'Pack', drop: 'Drop files or folders here',
    options: [{ id: 'to', name: 'Type', type: 'select', def: 'zip', values: [['zip', 'ZIP, opens everywhere'], ['7z', '7Z, smallest'], ['tgz', 'TAR.GZ'], ['txz', 'TAR.XZ'], ['tar', 'TAR, not packed']] }, { id: 'name', name: 'Name', type: 'text', def: 'archive' }, { id: 'password', name: 'Password, if you want one', type: 'password', def: '', show: v => ['zip', '7z'].includes(v.to) }, { id: 'level', name: 'Packing', type: 'select', def: '5', values: [['1', 'Fast'], ['5', 'Normal'], ['9', 'As small as possible']], show: v => v.to !== 'tar' }],
    async run(files, o, ctx) { const pass = ['zip', '7z'].includes(o.to) ? o.password : ''; return [{ name: `${o.name.trim() || 'archive'}.${extOf(o.to)}`, blob: new Blob([await pack(files.map(f => ({ name: f.name, path: f.path, blob: f })), o.to, ctx, { password: pass || undefined, level: +o.level })], { type: mime(o.to) }), note: pass && o.to === 'zip' ? 'Uses strong encryption. Old Windows can’t open it without 7-Zip or WinRAR.' : '' }] }
  },
  'open-archive': opener,
  'lock-file': {
    multiple: true, button: 'Go', note: 'Locks files with AES-256. Drop a .locked file here to open it again.',
    options: files => files.every(f => f.name.endsWith('.locked')) ? [{ id: 'a', name: 'Password', type: 'password', def: '' }] : [{ id: 'a', name: 'Password', type: 'password', def: '' }, { id: 'b', name: 'Password again', type: 'password', def: '' }],
    async run(files, o, ctx) { if (!o.a) throw new Error('Write a password first'); const kinds = await Promise.all(files.map(isLocked)), opening = kinds.every(Boolean); if (!opening && o.a !== o.b) throw new Error('The two passwords are not the same'); const r = []; for (const [i, f] of files.entries()) { ctx.say(f.name, i / files.length); r.push(kinds[i] ? await unlock(f, o.a) : { name: f.name + '.locked', blob: await lock(f, o.a), note: 'Nobody can open it without the password, not even this site' }) } return r }
  },
  'check-file': {
    multiple: true, button: 'Work it out', options: [{ id: 'want', name: 'Compare with', type: 'text', def: '', hint: 'Paste a fingerprint here, if you have one', wide: true }],
    async run(files, o, ctx) {
      const box = h('.stack'), want = o.want.trim().toLowerCase().replace(/\s+/g, ''); let hit = false
      for (const f of files) { ctx.say(f.name); const b = new Uint8Array(await f.arrayBuffer()), rows = [['MD5', md5(b)]]; for (const a of ['SHA-1', 'SHA-256', 'SHA-512']) rows.push([a, hex(new Uint8Array(await crypto.subtle.digest(a, b)))]); hit ||= rows.some(r => r[1] === want); box.append(h('div', h('h2', { style: { textTransform: 'none' } }, f.name), h('table.plain', rows.map(([a, v]) => h('tr', h('th', a), h('td.mono', v, v === want ? h('b', ' the same') : ''), h('td', btn('Copy', () => copy(v), { sm: true }))))))) }
      if (want) box.prepend(h('p' + (hit ? '' : '.bad'), h('b', hit ? 'It matches: this is exactly the same file.' : 'It does not match: this file is different or damaged.')))
      return box
    }
  },
  'rename-files': rename
}

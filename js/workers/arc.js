// 7-Zip: opens nearly every archive and makes the common ones.
import { serve } from './serve.js'
import SevenZip from '../../vendor/7z/7zz.js'
const url = new URL('../../vendor/7z/7zz.wasm', import.meta.url).href
const start = async log => SevenZip({ locateFile: () => url, print: s => log.push(s), printErr: s => log.push(s) })
const put = (z, path, data) => { const parts = path.split('/').filter(p => p && p !== '..' && p !== '.'); let at = ''; for (const p of parts.slice(0, -1)) { at += '/' + p; try { z.FS.mkdir(at) } catch { } } z.FS.writeFile(at + '/' + parts.at(-1), data) }
function walk(z, dir, pre = '') {
  const out = []
  for (const n of z.FS.readdir(dir)) {
    if (n === '.' || n === '..') continue
    const p = dir + '/' + n, st = z.FS.lstat(p)
    if (z.FS.isLink(st.mode)) continue
    if (z.FS.isDir(st.mode)) out.push(...walk(z, p, pre + n + '/')); else out.push({ name: pre + n, data: z.FS.readFile(p) })
  }
  return out
}
const run = (z, args, log) => { let code = 0; try { code = z.callMain(args) ?? 0 } catch (e) { code = e?.status ?? 2 } return code }
async function extract(name, data, password) {
  const log = [], z = await start(log), file = '/in.' + name.split('.').slice(-1)[0].replace(/[^\w]/g, '')
  z.FS.writeFile(file, data)
  z.FS.mkdir('/out')
  const code = run(z, ['x', file, '-o/out', '-y', '-p' + (password ?? '')], log)
  const files = walk(z, '/out'), text = log.join('\n')
  if (code > 1 && /password|encrypted/i.test(text)) throw new Error(password ? 'That password is wrong' : 'This archive needs a password')
  if (code > 1 && !files.length) throw new Error(/Unsupported Method/i.test(text) ? 'This archive uses a method that is not supported' : 'This archive could not be opened. It may be damaged')
  return files
}
const inner = /\.(tar|gz|bz2|xz|zst)$/i
serve({
  async extract({ name, data, password }) {
    let files = await extract(name, data, password)
    // .tar.gz is an archive in an archive
    if (files.length === 1 && /\.tar$/i.test(files[0].name) || files.length === 1 && /\.(tgz|tbz2?|txz|tar\.\w+)$/i.test(name)) { const f = files[0]; files = await extract(/\.tar$/i.test(f.name) ? f.name : 'in.tar', f.data) }
    return files
  },
  async pack({ files, to, password, level = 5 }) {
    const log = [], z = await start(log)
    z.FS.mkdir('/w'); z.FS.chdir('/w')
    for (const f of files) put(z, 'w/' + f.name.replace(/\\/g, '/'), f.data)
    const tarred = { tgz: 'gzip', tbz: 'bzip2', txz: 'xz' }[to]
    const type = tarred ? 'tar' : to === 'cbz' ? 'zip' : to
    const args = ['a', '/out.' + type, '-t' + type, '-r', '*']
    if (type !== 'tar') args.push('-mx=' + level)
    if (password) { args.push('-p' + password); if (type === '7z') args.push('-mhe=on'); else args.push('-mem=AES256') }
    if (run(z, args, log) > 1) throw new Error('The archive could not be made')
    if (!tarred) return z.FS.readFile('/out.' + type)
    if (run(z, ['a', '/packed', '-t' + tarred, '/out.tar'], log) > 1) throw new Error('The archive could not be made')
    const name = z.FS.readdir('/').find(n => n.startsWith('packed'))
    return z.FS.readFile('/' + name)
  }
})

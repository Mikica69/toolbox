// Starts the converter engines when they are needed and talks to them.
export const base = new URL('../', import.meta.url).href

export class Cancelled extends Error { constructor() { super('Cancelled'); this.name = 'Cancelled' } }

const live = {}
let ids = 0

// name: a file in js/workers. ctx: { say(text, part 0..1), signal }
export function call(name, op, args, ctx = {}, transfer = []) {
  let w = live[name]
  if (!w) {
    w = live[name] = { worker: new Worker(new URL(`./workers/${name}.js`, import.meta.url), { type: 'module' }), jobs: new Map() }
    w.worker.onmessage = e => {
      const { id, ok, error, say, part } = e.data, j = w.jobs.get(id)
      if (!j) return
      if (say !== undefined || part !== undefined) return j.ctx.say?.(say, part)
      w.jobs.delete(id)
      error !== undefined ? j.no(new Error(error)) : j.yes(ok)
    }
    w.worker.onerror = e => stop(name, new Error(e.message || 'This engine could not start. Check your connection and try again.'))
  }
  return new Promise((yes, no) => {
    if (ctx.signal?.aborted) return no(new Cancelled())
    const id = ++ids
    w.jobs.set(id, { yes, no, ctx })
    ctx.signal?.addEventListener('abort', () => { if (w.jobs.has(id)) stop(name, new Cancelled()) }, { once: true })
    w.worker.postMessage({ id, op, args }, transfer)
  })
}

// An engine can't be interrupted halfway, so it is thrown away and started again next time.
export function stop(name, error = new Cancelled()) {
  const w = live[name]
  if (!w) return
  delete live[name]
  w.worker.terminate()
  for (const j of w.jobs.values()) j.no(error)
}

export const mb = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB' : (n / 1073741824).toFixed(2) + ' GB'

// Downloads an engine part and tells how far along it is. size: the real size, because the server sends it squeezed.
export async function grab(url, size, what, say) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${what} could not be loaded (${r.status}). Check your connection and try again.`)
  const out = new Uint8Array(size), reader = r.body.getReader()
  let at = 0, rest = null
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (at + value.length > size) { rest = rest ?? []; rest.push(value.slice()) } else out.set(value, at)
    at += value.length
    say?.(`Getting ${what}, first time only: ${mb(at)} of ${mb(size)}`, at / size)
  }
  if (!rest && at === size) return out
  return new Uint8Array(await (await fetch(url)).arrayBuffer()) // the size changed since it was written down
}

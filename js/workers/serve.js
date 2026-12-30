// The worker side of engine.js.
export function serve(ops) {
  self.onmessage = async e => {
    const { id, op, args } = e.data
    let last = 0
    const say = (text, part) => { if (text === undefined && performance.now() - last < 80) return; last = performance.now(); self.postMessage({ id, say: text, part }) }
    try {
      const ok = await ops[op](args, say)
      const moved = []
      const look = v => { if (v instanceof Uint8Array && v.byteLength === v.buffer.byteLength) moved.push(v.buffer); else if (Array.isArray(v)) v.forEach(look); else if (v && v.constructor === Object) Object.values(v).forEach(look) }
      look(ok)
      self.postMessage({ id, ok }, [...new Set(moved)])
    } catch (error) { self.postMessage({ id, error: String(error?.message ?? error) || 'Something went wrong' }) }
  }
}

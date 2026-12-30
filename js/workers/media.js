// ffmpeg: sound and video of every kind.
import { serve } from './serve.js'
import { grab } from '../engine.js'
import createCore from '../../vendor/ffmpeg/core/ffmpeg-core.js'
const v = p => new URL('../../vendor/' + p, import.meta.url)
let ready
const start = say => ready ??= (async () => {
  const wasmBinary = await grab(v('ffmpeg/core/ffmpeg-core.wasm'), 34716119, 'the video and sound engine', say)
  const c = await createCore({ wasmBinary, mainScriptUrlOrBlob: v('ffmpeg/core/ffmpeg-core.js').href + '#' + btoa(JSON.stringify({ wasmURL: v('ffmpeg/core/ffmpeg-core.wasm').href })) })
  for (const d of ['/in', '/out', '/fonts']) c.FS.mkdir(d)
  return c
})().catch(e => { ready = null; throw e })
const secs = s => { const m = /(\d+):(\d+):([\d.]+)/.exec(s); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0 }

async function run({ files, args, length, fonts }, say) {
  const c = await start(say)
  if (fonts) for (const f of fonts) if (!c.FS.analyzePath('/fonts/' + f).exists) c.FS.writeFile('/fonts/' + f, new Uint8Array(await (await fetch(v('fonts/' + f))).arrayBuffer()))
  c.FS.mount(c.FS.filesystems.WORKERFS, { blobs: files.map((f, i) => ({ name: f.as ?? 'f' + i, data: f.blob })) }, '/in')
  const log = []
  let total = length || 0
  c.setLogger(({ message }) => {
    log.push(message); if (log.length > 400) log.splice(0, 100)
    if (!total && /Duration:/.test(message)) total = secs(message)
    const t = /time=\s*(\d+:\d+:[\d.]+)/.exec(message)
    if (t && total) say(undefined, Math.min(1, secs(t[1]) / total))
  })
  try {
    c.setTimeout(-1)
    try { await c.exec(...args) } catch (e) { ready = null; throw new Error('The video engine ran out of memory or stopped. Try a smaller size.') }
    const code = c.ret; c.reset()
    return { code, log, c }
  } finally { try { c.FS.unmount('/in') } catch { } }
}
const why = log => { const l = log.filter(x => /error|invalid|unknown|not found|no such|does not contain|could not/i.test(x) && !/^\s*lib|configuration/i.test(x)); return (l.at(-1) ?? 'the file could not be read').replace(/^\[.*?\]\s*/, '').trim() }
function outs(c) { const r = c.FS.readdir('/out').filter(n => n[0] !== '.').sort().map(name => ({ name, data: c.FS.readFile('/out/' + name) })); for (const f of r) c.FS.unlink('/out/' + f.name); return r }

serve({
  // Inputs are /in/f0, /in/f1 ... and everything written to /out comes back.
  async run(a, say) {
    say('Working', 0)
    const { code, log, c } = await run(a, say), r = outs(c)
    if (code !== 0 || !r.some(f => f.data.length)) throw new Error('This did not work: ' + why(log))
    return { files: r, log: a.wantLog ? log : undefined }
  },
  async probe({ file }, say) {
    const { log } = await run({ files: [{ blob: file }], args: ['-hide_banner', '-i', '/in/f0'] }, say), t = log.join('\n')
    const video = /Stream #\S+.*Video: (\w+).*?, (\d{2,5})x(\d{2,5})/.exec(t), audio = /Stream #\S+.*Audio: (\w+)/.exec(t)
    if (video && /rotation of -?(90|270)/.test(t)) [video[2], video[3]] = [video[3], video[2]] // phones save tall videos on their side
    if (!/Stream #/.test(t)) throw new Error('This is not a video or sound file that can be read')
    return { length: secs(/Duration: (\S+)/.exec(t)?.[1] ?? ''), video: video && !/attached pic/.test(t) ? { codec: video[1], width: +video[2], height: +video[3] } : null, audio: audio ? { codec: audio[1] } : null, fps: +(/([\d.]+) fps/.exec(t)?.[1] ?? 0) }
  }
})

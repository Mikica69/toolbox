// The browser's own video chip, many times faster than ffmpeg. Used when it can do the job.
import { serve } from './serve.js'
import * as M from '../../vendor/mediabunny.js'
const out = { mp4: () => new M.Mp4OutputFormat({ fastStart: 'in-memory' }), m4v: () => new M.Mp4OutputFormat({ fastStart: 'in-memory' }), mov: () => new M.MovOutputFormat({ fastStart: 'in-memory' }), mkv: () => new M.MkvOutputFormat(), webm: () => new M.WebMOutputFormat(), ts: () => new M.MpegTsOutputFormat() }
// Draws subtitles onto every picture of the video.
function writer(subs, { size = 5, color = '#ffffff', back = 'edge', place = 'bottom' } = {}) {
  let c, g
  return sample => {
    const w = sample.displayWidth, h = sample.displayHeight, t = sample.timestamp, now = subs.filter(s => t >= s.a && t < s.b)
    if (!now.length) return sample
    if (!c || c.width !== w || c.height !== h) { c = new OffscreenCanvas(w, h); g = c.getContext('2d') }
    sample.draw(g, 0, 0, w, h)
    const px = Math.max(10, Math.min(w, h) * size / 100); g.font = `700 ${px}px Arial, "Noto Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
    const lines = now.flatMap(s => s.text.split('\n')).flatMap(l => { const out = []; let at = ''; for (const word of l.split(' ')) { const next = at ? at + ' ' + word : word; if (g.measureText(next).width > w * .9 && at) { out.push(at); at = word } else at = next } return [...out, at] })
    const lh = px * 1.28, y0 = place === 'top' ? h * .06 + lh / 2 : place === 'middle' ? h / 2 - (lines.length - 1) * lh / 2 : h * .94 - (lines.length - .5) * lh
    lines.forEach((l, i) => { const y = y0 + i * lh; if (back === 'box') { const bw = g.measureText(l).width + px * .7; g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect((w - bw) / 2, y - lh / 2, bw, lh) } else { g.strokeStyle = '#000'; g.lineWidth = px * .2; g.strokeText(l, w / 2, y) } g.fillStyle = color; g.fillText(l, w / 2, y) })
    return c
  }
}
serve({
  // null means: let ffmpeg do it.
  async convert({ file, to, max, bitrate, rotate, crop, trim, mute, frameRate, audioBitrate, force, box, subs, style }, say) {
    if (!out[to] || typeof VideoEncoder === 'undefined') return null
    let input
    try {
      input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS })
      const track = await input.getPrimaryVideoTrack()
      if (!track) return null
      const target = new M.BufferTarget(), output = new M.Output({ format: out[to](), target })
      const video = {}
      const w = track.displayWidth ?? await track.getDisplayWidth(), h = track.displayHeight ?? await track.getDisplayHeight()
      let [cw, ch] = rotate === 90 || rotate === 270 ? [h, w] : [w, h]
      const even = n => Math.max(2, Math.round(n / 2) * 2)
      // crop: parts (0 to 1) of the picture after it was turned
      if (crop) { video.crop = { left: Math.round(crop.x * cw), top: Math.round(crop.y * ch), width: even(crop.w * cw), height: even(crop.h * ch) }; cw = video.crop.width; ch = video.crop.height }
      const scale = max && Math.max(cw, ch) > max ? max / Math.max(cw, ch) : 1
      if (box) Object.assign(video, { width: box.w, height: box.h, fit: 'contain' })
      else if (scale !== 1 || crop || rotate) Object.assign(video, { width: even(cw * scale), height: even(ch * scale), fit: 'fill' })
      if (bitrate) video.bitrate = bitrate
      if (rotate) { video.rotate = rotate; video.allowTransformationMetadata = false }
      if (subs) video.process = writer(subs, style)
      if (frameRate) video.frameRate = frameRate
      if (force || bitrate || box || subs) video.forceTranscode = true
      const old = ['mp4', 'm4v', 'mov'].includes(to) // these should play everywhere, so only common codecs go in
      if (box || old && !['avc', 'hevc'].includes(track.codec ?? await track.getCodec?.())) video.codec = 'avc'
      const sound = await input.getPrimaryAudioTrack(), odd = old && sound && !['aac', 'mp3'].includes(sound.codec ?? await sound.getCodec?.())
      const c = await M.Conversion.init({ input, output, video, audio: mute ? { discard: true } : box ? { codec: 'aac', sampleRate: 48000, numberOfChannels: 2, bitrate: 160000, forceTranscode: true } : { ...(odd ? { codec: 'aac' } : {}), ...(audioBitrate ? { bitrate: audioBitrate } : {}) }, trim })
      if (!c.isValid || c.discardedTracks.some(d => ['video', 'audio'].includes(d.track.type) && d.reason !== 'discarded_by_user')) return null
      say('Working at full speed', 0)
      c.onProgress = p => say(undefined, p)
      await c.execute()
      return { data: new Uint8Array(target.buffer) }
    } catch (e) { console.warn('quick video:', e); return null } finally { input?.dispose?.() }
  }
})

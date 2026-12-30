import { h, btn, form, results, working, errorText } from '../ui.js'
import { ffmpeg, audioArgs, stem, mime, convert } from '../convert.js'
import { call } from '../engine.js'
import { detect, byId, extOf } from '../formats.js'
import { trimmer, tempo, clock } from './video.js'

const types = [['mp3', 'MP3'], ['wav', 'WAV'], ['m4a', 'M4A'], ['flac', 'FLAC'], ['ogg', 'OGG'], ['opus', 'OPUS'], ['m4r', 'iPhone ringtone']]
const saveAs = { id: 'to', name: 'Save as', type: 'select', def: 'same', values: [['same', 'Same type as now'], ...types] }
const target = (f, o) => o.to !== 'same' ? o.to : byId[detect(f.name)]?.kind === 'audio' && audioArgs(detect(f.name)) ? detect(f.name) : 'mp3'
const out = (data, name, to) => [{ name: `${name}.${extOf(to)}`, blob: new Blob([data], { type: mime(to) }) }]
const each = async (files, ctx, fn) => { const r = []; for (const f of files) r.push(...await fn(f)); return r }
const through = (f, af, o, ctx, add, more = {}, before = []) => { const to = target(f, o); return ffmpeg([f], [...before, '-i', '/in/f0', '-vn', ...(af ? ['-af', af] : []), ...audioArgs(to, 256), '/out/o.' + extOf(to)], ctx, more).then(r => out(r[0], stem(f.name) + add, to)) }

function voice(root) {
  const o = { to: 'mp3', clean: true }, panel = h('.panel'), place = h('div'); root.append(panel, h('div', { style: { height: '14px' } }), place); let rec, stream, timer, ac
  const end = () => { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); ac?.close(); ac = stream = null }
  const idle = msg => panel.replaceChildren(...[form([{ id: 'to', name: 'Save as', type: 'select', values: types.slice(0, 6) }, { id: 'clean', name: 'Clean up background noise', type: 'toggle' }], o), msg && h('p.bad', { style: { marginTop: '14px' } }, msg), h('.bar.end', h('button.go', { type: 'button', onclick: start }, 'Start recording'))].filter(Boolean))
  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: o.clean, echoCancellation: o.clean, autoGainControl: o.clean } })
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)), parts = []; rec = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 192000 }); rec.ondataavailable = e => e.data.size && parts.push(e.data)
      rec.onstop = async () => { end(); idle(); const raw = new Blob(parts, { type }), r = await working(place, async ctx => out((await ffmpeg([raw], ['-i', '/in/f0', '-vn', ...audioArgs(o.to), '/out/o.' + extOf(o.to)], ctx))[0], 'voice ' + new Date().toLocaleString('sv').replace(/:/g, '.'), o.to)); if (r) place.replaceChildren(results(r)) }
      const t = h('.huge', '0:00'), c = h('canvas', { width: 1200, height: 160, style: { width: '100%' } }), g = c.getContext('2d'), t0 = Date.now(); ac = new AudioContext(); const an = ac.createAnalyser(); ac.createMediaStreamSource(stream).connect(an); an.fftSize = 512; const d = new Uint8Array(512), bars = []
      timer = setInterval(() => { t.textContent = clock((Date.now() - t0) / 1000).split('.')[0]; an.getByteTimeDomainData(d); bars.push(Math.max(...d) - 128); if (bars.length > 150) bars.shift(); g.clearRect(0, 0, 1200, 160); g.fillStyle = '#58d6d0'; bars.forEach((v, i) => { const y = Math.max(3, v * 1.2); g.fillRect(i * 8, 80 - y / 2, 5, y) }) }, 60)
      panel.replaceChildren(h('.bar', t, h('span.push'), h('button.go', { type: 'button', onclick: () => rec.stop() }, 'Stop')), c); rec.start(500)
    } catch (e) { end(); idle(e.name === 'NotAllowedError' ? 'The browser was not allowed to use the microphone.' : e.name === 'NotFoundError' ? 'No microphone was found.' : errorText(e)) }
  }
  idle(); return { stop() { if (rec?.state === 'recording') { rec.onstop = null; rec.stop() } end() } }
}

export default {
  'trim-audio': {
    kinds: ['audio', 'video'], hideList: true, preview: trimmer, button: 'Cut it', options: [saveAs, { id: 'in', name: 'Fade in (seconds)', type: 'number', def: 0, min: 0 }, { id: 'out', name: 'Fade out (seconds)', type: 'number', def: 0, min: 0 }],
    run([f], o, ctx) { const n = o.end - o.start, af = [+o.in > 0 && `afade=t=in:d=${Math.min(o.in, n)}`, +o.out > 0 && `afade=t=out:st=${Math.max(0, n - o.out)}:d=${Math.min(o.out, n)}`].filter(Boolean).join(','); return through(f, af, o, ctx, ' cut', { length: n }, ['-ss', String(o.start), '-t', String(n)]) }
  },
  'merge-audio': {
    kinds: ['audio'], multiple: true, order: true, min: 2, button: 'Join', options: [{ id: 'to', name: 'Save as', type: 'select', def: 'mp3', values: types }, { id: 'fade', name: 'Blend into each other (seconds)', type: 'number', def: 0, min: 0, max: 20 }],
    async run(files, o, ctx) {
      const n = files.length, pre = files.map((_, i) => `[${i}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[s${i}]`).join(';'), d = +o.fade
      let fc = pre + ';' + files.map((_, i) => `[s${i}]`).join('') + `concat=n=${n}:v=0:a=1[a]`
      if (d > 0) { fc = pre; let last = 's0'; for (let i = 1; i < n; i++) { const x = i === n - 1 ? 'a' : 'x' + i; fc += `;[${last}][s${i}]acrossfade=d=${d}[${x}]`; last = x } }
      let total = 0; for (const f of files) total += (await call('media', 'probe', { file: f }, ctx)).length
      return out((await ffmpeg(files, [...files.flatMap((_, i) => ['-i', '/in/f' + i]), '-filter_complex', fc, '-map', '[a]', ...audioArgs(o.to, 256), '/out/o.' + extOf(o.to)], ctx, { length: total }))[0], 'joined', o.to)
    }
  },
  'volume-audio': {
    kinds: ['audio'], multiple: true, button: 'Fix it', options: [{ id: 'how', name: 'How', type: 'select', def: 'even', values: [['even', 'Even it out, like on Spotify'], ['set', 'Louder or quieter by hand']] }, { id: 'vol', name: 'Volume', type: 'range', min: 10, max: 500, step: 5, def: 150, show2: v => v + '%', show: v => v.how === 'set' }, saveAs],
    run: (files, o, ctx) => each(files, ctx, f => through(f, o.how === 'even' ? 'loudnorm=I=-14:TP=-1:LRA=11,aresample=48000' : `volume=${o.vol / 100},alimiter=limit=0.97:level=0`, o, ctx, ' volume'))
  },
  'speed-audio': {
    kinds: ['audio'], multiple: true, button: 'Change it', options: [{ id: 'x', name: 'Speed', type: 'range', min: 25, max: 400, step: 5, def: 100, show2: v => (v / 100).toFixed(2) + 'x' }, { id: 'pitch', name: 'Pitch', type: 'range', min: -12, max: 12, def: 0, show2: v => (v > 0 ? '+' : '') + v + ' half tones' }, saveAs],
    run(files, o, ctx) { const x = o.x / 100, p = 2 ** (o.pitch / 12); if (x === 1 && p === 1) throw new Error('Move one of the sliders first'); return each(files, ctx, f => through(f, `aresample=48000,asetrate=${Math.round(48000 * p)},aresample=48000,${tempo(x / p)}`, o, ctx, ' new speed')) }
  },
  'record-voice': voice
}

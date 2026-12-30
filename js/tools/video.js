import { h, btn, form, toast, results, working, download, errorText, icon, dropZone, accepts } from '../ui.js'
import { ffmpeg, quick, quickIn, videoArgs, audioArgs, fit, gif, stem, mime, readSubs, writeSubs, convert } from '../convert.js'
import { call, mb } from '../engine.js'
import { detect, byId, extOf } from '../formats.js'

const probe = (f, ctx) => call('media', 'probe', { file: f }, ctx)
const file = (data, name, to) => [{ name: `${name}.${extOf(to)}`, blob: new Blob([data], { type: mime(to) }) }]
const same = f => { const id = detect(f.name); return ['mp4', 'mov', 'mkv', 'webm', 'm4v'].includes(id) ? id : 'mp4' }
export const clock = s => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60), r = (s % 60).toFixed(1); return `${m}:${r.padStart(4, '0')}` }
const seconds = t => { const p = String(t).trim().replace(',', '.').split(':').map(Number); return p.some(Number.isNaN) ? NaN : p.reduce((a, b) => a * 60 + b, 0) }
// The fast way when the browser can do it, ffmpeg otherwise.
async function make(f, to, fast, slow, ctx) { const id = detect(f.name); if (quickIn.has(id) && fast) { const r = await quick(f, to, fast, ctx); if (r) return r.data } return (await ffmpeg([f], slow, ctx))[0] }

/* A player with two handles for the part to keep. */
export async function trimmer([f], v) {
  const sound = byId[detect(f.name)]?.kind === 'audio', url = URL.createObjectURL(f), player = h(sound ? 'audio' : 'video', { src: url, controls: true, preload: 'metadata', style: sound ? { width: '100%' } : {} })
  let length = await new Promise(r => { player.onloadedmetadata = () => r(player.duration); player.onerror = () => r(0); setTimeout(() => r(player.duration || 0), 4000) }), plays = !!length
  if (!Number.isFinite(length) || !length) length = (await probe(f, {})).length
  if (!length) throw new Error('This file has no length, so it can’t be cut')
  v.start = 0; v.end = +length.toFixed(2); v.total = length
  const bar = h('.range'), a = h('input', { type: 'range', min: 0, max: length, step: .01, value: 0, 'aria-label': 'Start' }), b = h('input', { type: 'range', min: 0, max: length, step: .01, value: length, 'aria-label': 'End' }), fill = h('i'), ta = h('input', { 'aria-label': 'Start time' }), tb = h('input', { 'aria-label': 'End time' }), info = h('span.note')
  const show = from => { a.value = v.start; b.value = v.end; if (from !== ta) ta.value = clock(v.start); if (from !== tb) tb.value = clock(v.end); fill.style.left = v.start / length * 100 + '%'; fill.style.right = 100 - v.end / length * 100 + '%'; info.textContent = `Keeps ${clock(v.end - v.start)} of ${clock(length)}` }
  const set = (k, x, from) => { if (Number.isNaN(x)) return; x = Math.max(0, Math.min(length, x)); if (k === 'start') v.start = Math.min(x, v.end - .05); else v.end = Math.max(x, v.start + .05); if (plays && from !== 'play') player.currentTime = v[k]; show(from) }
  a.oninput = () => set('start', +a.value); b.oninput = () => set('end', +b.value); ta.oninput = () => set('start', seconds(ta.value), ta); tb.oninput = () => set('end', seconds(tb.value), tb); ta.onblur = tb.onblur = () => show()
  player.ontimeupdate = () => { if (!player.paused && player.playing2 && player.currentTime >= v.end) { player.pause(); player.playing2 = false } }
  bar.append(h('.track', fill), a, b); show()
  return h('.stack', { style: { marginBottom: '20px' } }, plays ? h(sound ? 'div' : '.stage', player) : h('p.note', 'The browser can’t play this type, but it can still be cut. Use the times.'), bar, h('.bar', h('label.when', 'From', ta), plays && btn('Start here', () => set('start', player.currentTime, 'play'), { sm: true }), h('label.when', 'To', tb), plays && btn('End here', () => set('end', player.currentTime, 'play'), { sm: true }), plays && btn('Play this part', () => { player.currentTime = v.start; player.playing2 = true; player.play() }, { sm: true, icon: 'play' }), info))
}
const small = [['mp4', 'MP4'], ['webm', 'WebM'], ['mov', 'MOV'], ['mkv', 'MKV']]
const keepType = { id: 'to', name: 'Save as', type: 'select', def: 'same', values: [['same', 'Same type as now'], ...small] }
const target = (f, o) => o.to && o.to !== 'same' ? o.to : same(f)
const max = { id: 'max', name: 'Longest side', type: 'select', def: '', values: [['', 'Same as now'], ['1920', '1920 px'], ['1280', '1280 px'], ['854', '854 px'], ['640', '640 px']] }

/* Recording the screen, the camera or both. */
function recorder(root) {
  const o = { what: 'screen', mic: false, sound: true, to: 'mp4' }, panel = h('.panel'), place = h('div'); root.append(panel, h('div', { style: { height: '14px' } }), place)
  let rec, streams = [], stopClock
  const end = () => { streams.forEach(s => s.getTracks().forEach(t => t.stop())); streams = []; clearInterval(stopClock) }
  const can = !!navigator.mediaDevices?.getDisplayMedia
  function idle(msg) { panel.replaceChildren(...[form([{ id: 'what', name: 'Record', type: 'select', values: can ? [['screen', 'Screen, window or tab'], ['camera', 'Camera'], ['both', 'Screen with the camera in a corner']] : [['camera', 'Camera']], def: can ? 'screen' : 'camera' }, { id: 'to', name: 'Save as', type: 'select', values: [['mp4', 'MP4'], ['webm', 'WebM'], ['gif', 'GIF']] }, { id: 'sound', name: 'Sound of the computer', type: 'toggle', show: v => v.what !== 'camera' }, { id: 'mic', name: 'Microphone', type: 'toggle' }], o), msg && h('p.bad', { style: { marginTop: '14px' } }, msg), h('.bar.end', h('button.go', { type: 'button', onclick: start }, 'Start recording')), h('p.note', { style: { margin: '14px 0 0' } }, 'The browser asks what to share. The recording stays on this computer.')].filter(Boolean)) }
  async function start() {
    try {
      let screen, cam, mic
      if (o.what !== 'camera') { screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: o.sound }); streams.push(screen) }
      if (o.what !== 'screen') { cam = await navigator.mediaDevices.getUserMedia({ video: true }); streams.push(cam) }
      if (o.mic) { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); streams.push(mic) }
      let video = (screen ?? cam).getVideoTracks()[0]
      if (screen && cam) video = await mix(screen, cam)
      const sounds = [screen, mic].filter(s => s?.getAudioTracks().length); let audio = []
      if (sounds.length === 1) audio = sounds[0].getAudioTracks(); else if (sounds.length) { const ac = new AudioContext(), d = ac.createMediaStreamDestination(); sounds.forEach(s => ac.createMediaStreamSource(s).connect(d)); audio = d.stream.getAudioTracks() }
      const all = new MediaStream([video, ...audio]), type = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)), parts = []
      rec = new MediaRecorder(all, { mimeType: type, videoBitsPerSecond: 8e6 }); rec.ondataavailable = e => e.data.size && parts.push(e.data)
      rec.onstop = async () => { end(); idle(); const raw = new File([new Blob(parts, { type })], 'recording.' + (type.includes('mp4') ? 'mp4' : 'webm')); const from = detect(raw.name), r = await working(place, ctx => convert(raw, from, o.to === from ? (from === 'mp4' ? 'mov' : 'webm') : o.to, {}, ctx).then(x => x.map(y => ({ ...y, name: 'recording ' + new Date().toLocaleString('sv').replace(/:/g, '.') + '.' + extOf(detect(y.name)) })))); place.replaceChildren(r ? results(r) : results([{ name: raw.name, blob: raw }])) }
      ;(screen ?? cam).getVideoTracks()[0].onended = () => rec.state !== 'inactive' && rec.stop()
      const see = h('video', { muted: true, autoplay: true, playsInline: true, srcObject: all, style: { maxHeight: '44svh' } }), t = h('.huge', '0:00'), t0 = Date.now()
      stopClock = setInterval(() => t.textContent = clock((Date.now() - t0) / 1000).split('.')[0], 250)
      panel.replaceChildren(h('.bar', t, h('span.push'), h('button.go', { type: 'button', onclick: () => rec.stop() }, 'Stop')), h('.stage', see)); rec.start(1000)
    } catch (e) { end(); idle(e.name === 'NotAllowedError' ? 'Nothing was shared, so nothing was recorded.' : e.name === 'NotFoundError' ? 'No camera or microphone was found.' : errorText(e)) }
  }
  async function mix(screen, cam) {
    const play = async s => { const v = document.createElement('video'); v.srcObject = s; v.muted = true; await v.play(); return v }, a = await play(screen), b = await play(cam), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = a.videoWidth; c.height = a.videoHeight
    const t = setInterval(() => { if (!streams.length) return clearInterval(t); g.drawImage(a, 0, 0, c.width, c.height); const r = c.height * .13, x = c.width - r * 1.3, y = c.height - r * 1.3, s = Math.min(b.videoWidth, b.videoHeight); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.drawImage(b, (b.videoWidth - s) / 2, (b.videoHeight - s) / 2, s, s, x - r, y - r, r * 2, r * 2); g.restore() }, 33)
    return c.captureStream(30).getVideoTracks()[0]
  }
  idle()
  return { stop() { if (rec?.state === 'recording') { rec.onstop = null; rec.stop() } end() } }
}

export default {
  'trim-video': {
    kinds: ['video'], hideList: true, preview: trimmer, button: 'Cut it', options: [keepType],
    async run([f], o, ctx) { const to = target(f, o); return file(await make(f, to, { trim: { start: o.start, end: o.end } }, ['-ss', String(o.start), '-t', String(o.end - o.start), '-i', '/in/f0', ...videoArgs(to, { quality: 'high' }), '/out/o.' + extOf(to)], ctx), stem(f.name) + ' cut', to) }
  },
  'compress-video': {
    kinds: ['video'], button: 'Shrink',
    options: [{ id: 'mb', name: 'Make it fit', type: 'select', def: '25', values: [['10', '10 MB, free Discord'], ['16', '16 MB, WhatsApp'], ['25', '25 MB, email'], ['50', '50 MB'], ['100', '100 MB'], ['own', 'My own size']] }, { id: 'own', name: 'Size (MB)', type: 'number', def: 30, min: 1, show: v => v.mb === 'own' }, max, { id: 'mute', name: 'Without sound', type: 'toggle', def: false }],
    async run([f], o, ctx) {
      const goal = (o.mb === 'own' ? +o.own : +o.mb) * 1e6, p = await probe(f, ctx)
      if (!(goal > 0)) throw new Error('Write a size first')
      if (f.size <= goal && !o.max && !o.mute) return [{ name: f.name, blob: f, note: 'It already fits' }]
      if (!p.length || !p.video) throw new Error('The length of this video is unknown, so its size can’t be planned')
      const sound = p.audio && !o.mute ? 96000 : 0; let k = .94, best
      for (let i = 0; i < 4; i++) {
        const rate = Math.floor(goal * 8 * k / p.length - sound)
        if (rate < 40000) throw new Error(`${Math.round(p.length / 60)} minutes of video can’t fit in ${mb(goal)}. Pick a bigger size or cut the video first.`)
        const side = Math.min(+o.max || 1e4, rate < 3e5 ? 480 : rate < 7e5 ? 640 : rate < 1.6e6 ? 960 : rate < 3e6 ? 1280 : rate < 7e6 ? 1920 : 1e4)
        const d = await make(f, 'mp4', { bitrate: Math.min(rate, 3e7), max: side, mute: o.mute, audioBitrate: sound || undefined }, ['-i', '/in/f0', '-vf', fit(side === 1e4 ? 0 : side), '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', String(rate), '-maxrate', String(Math.round(rate * 1.2)), '-bufsize', String(rate * 2), '-pix_fmt', 'yuv420p', ...(sound ? ['-c:a', 'aac', '-b:a', '96k'] : ['-an']), '-movflags', '+faststart', '/out/o.mp4'], ctx)
        if (!best || d.length < best.length) best = d
        if (best.length <= goal) break
        k *= goal / d.length * .95; ctx.say('A bit too big, trying again', 0)
      }
      return file(best, stem(f.name) + ' small', 'mp4').map(r => ({ ...r, note: best.length > goal ? 'This is as small as it gets without cutting it' : '' }))
    }
  },
  'gif-video': {
    kinds: ['video'], hideList: true, preview: async (f, v) => { const e = await trimmer(f, v); if (v.total > 10) { v.end = 5; const b = e.querySelectorAll('.range input')[1]; b.value = 5; b.oninput() } return e }, button: 'Make the GIF',
    options: [{ id: 'max', name: 'Width', type: 'select', def: '480', values: [['240', '240 px'], ['320', '320 px'], ['480', '480 px'], ['640', '640 px'], ['800', '800 px']] }, { id: 'fps', name: 'Pictures a second', type: 'range', min: 4, max: 30, def: 12 }],
    async run([f], o, ctx) { return file(await gif(f, { ...o, length: o.end - o.start }, ctx), stem(f.name), 'gif') }
  },
  'merge-video': {
    kinds: ['video'], multiple: true, order: true, min: 2, button: 'Join', options: [{ id: 'size', name: 'Size', type: 'select', def: 'first', values: [['first', 'Like the first video'], ['1920x1080', '1920 × 1080'], ['1280x720', '1280 × 720'], ['1080x1920', '1080 × 1920, tall']] }],
    async run(files, o, ctx) {
      const info = []; for (const f of files) info.push(await probe(f, ctx))
      if (info.some(i => !i.video)) throw new Error('One of the files has no picture')
      const ev = n => Math.round(n / 2) * 2, first = info[0].video; let [w, hh] = o.size === 'first' ? [ev(first.width), ev(first.height)] : o.size.split('x').map(Number)
      const all = info.every(i => i.audio), none = info.every(i => !i.audio)
      if ((all || none) && files.every(f => quickIn.has(detect(f.name)))) {
        // Bring them all to one shape with the fast engine, then only glue them.
        const parts = []
        for (const [i, f] of files.entries()) { const r = await quick(f, 'mp4', { box: { w, h: hh }, bitrate: Math.min(1.2e7, w * hh * 5), frameRate: 30 }, { ...ctx, say: (t, p) => ctx.say(t && `Video ${i + 1} of ${files.length}`, p === undefined ? p : (i + p) / files.length) }); if (!r) break; parts.push(new Blob([r.data])) }
        if (parts.length === files.length) try { ctx.say('Joining'); return file((await ffmpeg([...parts.map((blob, i) => ({ blob, as: `p${i}.mp4` })), { blob: new Blob([parts.map((_, i) => `file '/in/p${i}.mp4'`).join('\n')]), as: 'list.txt' }], ['-f', 'concat', '-safe', '0', '-i', '/in/list.txt', '-c', 'copy', '-movflags', '+faststart', '/out/o.mp4'], ctx))[0], 'joined', 'mp4') } catch (e) { if (e.name === 'Cancelled') throw e }
      }
      const total = info.reduce((s, i) => s + i.length, 0), ins = files.flatMap((_, i) => ['-i', '/in/f' + i]), quiet = info.map((x, i) => x.audio ? null : i).filter(x => x !== null)
      quiet.forEach(i => ins.push('-f', 'lavfi', '-t', String(info[i].length || 1), '-i', 'anullsrc=r=48000:cl=stereo'))
      const fc = files.map((_, i) => `[${i}:v:0]scale=${w}:${hh}:force_original_aspect_ratio=decrease,pad=${w}:${hh}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}];[${info[i].audio ? i : files.length + quiet.indexOf(i)}:a:0]aresample=48000,aformat=channel_layouts=stereo[a${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${files.length}:v=1:a=1[v][a]`
      return file((await ffmpeg(files, [...ins, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', ...videoArgs('mp4').slice(2), '/out/o.mp4'], ctx, { length: total }))[0], 'joined', 'mp4')
    }
  },
  'crop-video': {
    kinds: ['video'], button: 'Do it',
    async preview([f], v) { const u = URL.createObjectURL(f), e = h('video', { src: u, muted: true, controls: true, preload: 'metadata' }), frame = h('.cropbox', { hidden: true }), box = h('.stage', { style: { marginBottom: '18px' } }, h('div', { style: { position: 'relative', lineHeight: 0 } }, e, frame)); v.frame = () => { const r = area(v, e.videoWidth || 16, e.videoHeight || 9); frame.hidden = v.shape === 'all' || !!v.turn && v.turn !== '0'; Object.assign(frame.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' }) }; e.onloadedmetadata = () => v.frame(); return box },
    onchange: (id, x, v) => v.frame?.(),
    options: [{ id: 'turn', name: 'Turn', type: 'select', def: '0', values: [['0', 'No'], ['90', 'Right'], ['270', 'Left'], ['180', 'Upside down']] }, { id: 'shape', name: 'Shape', type: 'select', def: 'all', values: [['all', 'Same as now'], ['9:16', '9:16, for TikTok'], ['1:1', 'Square'], ['4:5', '4:5'], ['16:9', '16:9']] }, { id: 'pos', name: 'Which part to keep', type: 'range', min: 0, max: 100, def: 50, show2: v => v < 34 ? 'left or top' : v > 66 ? 'right or bottom' : 'middle', show: v => v.shape !== 'all' }, max],
    async run([f], o, ctx) {
      const p = await probe(f, ctx), t = +o.turn, side = t % 180, [w, hh] = side ? [p.video.height, p.video.width] : [p.video.width, p.video.height], a = area(o, w, hh), to = same(f)
      if (!t && o.shape === 'all' && !o.max) throw new Error('Pick a turn, a shape or a size first')
      const vf = [t === 90 && 'transpose=1', t === 270 && 'transpose=2', t === 180 && 'hflip,vflip', o.shape !== 'all' && `crop=iw*${a.w.toFixed(5)}:ih*${a.h.toFixed(5)}:iw*${a.x.toFixed(5)}:ih*${a.y.toFixed(5)}`].filter(Boolean).join(',')
      return file(await make(f, to, { rotate: t || undefined, crop: o.shape === 'all' ? undefined : a, max: +o.max || 0, force: true }, ['-i', '/in/f0', ...videoArgs(to, { filter: vf, max: o.max, quality: 'high' }), '/out/o.' + extOf(to)], ctx), stem(f.name) + ' new', to)
    }
  },
  'speed-video': {
    kinds: ['video'], button: 'Change the speed', options: [{ id: 'x', name: 'Speed', type: 'select', def: '2', values: [['0.25', '4 times slower'], ['0.5', '2 times slower'], ['0.75', 'A bit slower'], ['1.25', 'A bit faster'], ['1.5', '1.5 times faster'], ['2', '2 times faster'], ['4', '4 times faster'], ['8', '8 times faster'], ['16', '16 times faster']] }, { id: 'mute', name: 'Without sound', type: 'toggle', def: false }],
    async run([f], o, ctx) { const p = await probe(f, ctx), x = +o.x, sound = p.audio && !o.mute, fps = Math.min(60, p.fps || 30); return file((await ffmpeg([f], ['-i', '/in/f0', '-filter_complex', `[0:v]setpts=PTS/${x},fps=${fps},${fit(0)}[v]${sound ? `;[0:a]${tempo(x)}[a]` : ''}`, '-map', '[v]', ...(sound ? ['-map', '[a]'] : []), ...videoArgs('mp4').slice(2), '/out/o.mp4'], ctx, { length: p.length / x }))[0], `${stem(f.name)} ${o.x}x`, 'mp4') }
  },
  'sound-video': {
    kinds: ['video', 'audio'], multiple: true, button: 'Do it', drop: 'Drop a video here', note: 'To put in your own music, drop the sound file too.',
    options: [{ id: 'how', name: 'What to do', type: 'select', def: 'mute', values: [['mute', 'Remove the sound'], ['swap', 'Replace it with my file'], ['mix', 'Mix my file in'], ['vol', 'Louder or quieter']] }, { id: 'vol', name: 'Volume', type: 'range', min: 10, max: 400, step: 10, def: 150, show2: v => v + '%', show: v => v.how === 'vol' }, { id: 'under', name: 'How loud my file is', type: 'range', min: 5, max: 150, step: 5, def: 40, show2: v => v + '%', show: v => v.how === 'mix' }],
    async run(files, o, ctx) {
      const vid = files.find(f => byId[detect(f.name)].kind === 'video'), snd = files.find(f => byId[detect(f.name)].kind === 'audio'); if (!vid) throw new Error('Add a video')
      if (['swap', 'mix'].includes(o.how) && !snd) throw new Error('Add the sound file too')
      const to = same(vid), p = await probe(vid, ctx), codec = to === 'webm' ? ['-c:a', 'libopus', '-ar', '48000', '-b:a', '160k'] : ['-c:a', 'aac', '-b:a', '192k'], ext = '/out/o.' + extOf(to), keep = ['mp4', 'mov', 'mkv', 'webm', 'm4v'].includes(detect(vid.name)) ? ['-c:v', 'copy'] : videoArgs('mp4').slice(2, 10), len = ['-t', String(p.length)]
      const how = o.how === 'mix' && !p.audio ? 'swap' : o.how
      const args = how === 'mute' ? ['-i', '/in/f0', '-map', '0:v', ...keep, '-an', ext] : how === 'vol' ? ['-i', '/in/f0', '-af', `volume=${o.vol / 100}`, ...keep, ...codec, ext] : how === 'swap' ? ['-i', '/in/f0', '-i', '/in/f1', '-map', '0:v', '-map', '1:a', ...keep, ...codec, ...len, ext] : ['-i', '/in/f0', '-i', '/in/f1', '-filter_complex', `[1:a]volume=${o.under / 100}[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]`, '-map', '0:v', '-map', '[a]', ...keep, ...codec, ...len, ext]
      return file((await ffmpeg([vid, ...(snd ? [snd] : [])], args, ctx))[0], stem(vid.name) + (how === 'mute' ? ' silent' : ' new sound'), to)
    }
  },
  'subtitle-video': {
    kinds: ['video', 'subs'], multiple: true, button: 'Put them in', drop: 'Drop the video and the subtitles', note: 'Subtitles can be srt, vtt, ass or lrc.',
    options: [{ id: 'size', name: 'Letter size', type: 'range', min: 2, max: 12, step: .5, def: 6.5 }, { id: 'place', name: 'Where', type: 'select', def: 'bottom', values: [['bottom', 'Bottom'], ['middle', 'Middle'], ['top', 'Top']] }, { id: 'back', name: 'Behind the letters', type: 'select', def: 'edge', values: [['edge', 'Black edge'], ['box', 'Dark box']] }, { id: 'color', name: 'Color', type: 'color', def: '#ffffff' }, { id: 'late', name: 'Show later by (seconds)', type: 'number', def: 0 }],
    async run(files, o, ctx) {
      const vid = files.find(f => byId[detect(f.name)].kind === 'video'), sub = files.find(f => byId[detect(f.name)].kind === 'subs'); if (!vid || !sub) throw new Error('Add both the video and its subtitles')
      const late = +o.late || 0, subs = readSubs(await sub.text(), detect(sub.name)).map(s => ({ ...s, a: s.a + late, b: s.b + late })), to = same(vid), fast = quickIn.has(detect(vid.name)) && await quick(vid, to, { subs, style: { ...o, size: +o.size } }, ctx)
      if (fast) return file(fast.data, stem(vid.name) + ' subtitles', to)
      const c = o.color, bgr = `&H00${c.slice(5, 7)}${c.slice(3, 5)}${c.slice(1, 3)}`, style = `FontName=Noto Sans,Bold=1,FontSize=${(o.size * 2.9).toFixed(1)},PrimaryColour=${bgr},Alignment=${{ bottom: 2, middle: 10, top: 6 }[o.place]},${o.back === 'box' ? 'BorderStyle=3,OutlineColour=&H60000000' : 'Outline=1.6'}`
      return file((await ffmpeg([{ blob: vid, as: 'f0' }, { blob: new Blob([writeSubs(subs, 'srt')]), as: 's.srt' }], ['-i', '/in/f0', ...videoArgs(to, { filter: `subtitles=/in/s.srt:fontsdir=/fonts:force_style='${style}'`, quality: 'high' }), '/out/o.' + extOf(to)], ctx, { fonts: ['NotoSans_700Bold.ttf'] }))[0], stem(vid.name) + ' subtitles', to)
    }
  },
  'record-screen': recorder
}
const area = (o, w, hh) => { const r = { '9:16': 9 / 16, '1:1': 1, '4:5': .8, '16:9': 16 / 9 }[o.shape]; if (!r) return { x: 0, y: 0, w: 1, h: 1 }; const cw = Math.min(1, hh * r / w), ch = Math.min(1, w / r / hh), p = o.pos / 100; return { x: (1 - cw) * p, y: (1 - ch) * p, w: cw, h: ch } }
export const tempo = x => { const p = []; while (x > 2) { p.push('atempo=2'); x /= 2 } while (x < .5) { p.push('atempo=0.5'); x /= .5 } p.push('atempo=' + x.toFixed(4)); return p.join(',') }

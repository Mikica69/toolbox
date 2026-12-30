import { serve } from './serve.js'
import { grab } from '../engine.js'
import { ImageMagick, initializeImageMagick, MagickReadSettings, MagickGeometry, MagickColor, MagickImageCollection, AlphaAction, Magick, MagickImage, QuantizeSettings } from '../../vendor/magick/index.js'

let ready
const start = say => ready ??= (async () => initializeImageMagick(await grab(new URL('../../vendor/magick/magick.wasm', import.meta.url), 15647232, 'the picture engine', say)))().catch(e => { ready = null; throw e })

const names = { jpg: 'JPEG', tiff: 'TIFF', psd: 'PSD', heic: 'HEIC', farbfeld: 'FARBFELD', ico: 'ICO', cur: 'CUR' }
const magick = id => names[id] ?? id.toUpperCase()
const flat = new Set(['jpg', 'bmp', 'ppm', 'pgm', 'pbm', 'pcx', 'hdr']) // these can't be see-through
const moving = new Set(['gif', 'webp', 'tiff', 'png'])

serve({
  async info({ data, from }, say) {
    await start(say)
    const s = new MagickReadSettings(); if (from) s.format = magick(from)
    return ImageMagick.readCollection(data, s, c => ({ frames: c.length, width: c[0].width, height: c[0].height }))
  },
  // Returns one or more files.
  async convert({ data, from, to, quality = 90, max = 0, background = '#ffffff', frames = 'auto' }, say) {
    await start(say)
    say('Converting')
    const s = new MagickReadSettings()
    if (from && !['jpg', 'png'].includes(from)) s.format = magick(from)
    return ImageMagick.readCollection(data, s, all => {
      const finish = img => {
        img.autoOrient()
        if (max && Math.max(img.width, img.height) > max) img.resize(new MagickGeometry(max, max))
        if (flat.has(to) && img.hasAlpha) { img.backgroundColor = new MagickColor(background); img.alpha(AlphaAction.Remove) }
        img.quality = quality
        if (to === 'ico' || to === 'cur') {
          const side = Math.max(img.width, img.height)
          if (side > 256) img.resize(new MagickGeometry(256, 256))
          const box = Math.max(img.width, img.height)
          img.backgroundColor = new MagickColor(0, 0, 0, 0)
          img.extent(new MagickGeometry(box, box), 5)
          if (to === 'ico') img.settings.setDefine('icon:auto-resize', [256, 128, 64, 48, 32, 16].filter(n => n <= box).join(',') || '16')
        }
      }
      if (from === 'gif' || from === 'webp') all.coalesce()
      if (all.length > 1 && ['gif', 'webp', 'tiff'].includes(to) && frames !== 'first') {
        all.forEach(finish)
        return all.write(magick(to), out => [out.slice()])
      }
      let use = [...all]
      if (from === 'ico' || from === 'cur') use = [use.reduce((a, b) => b.width > a.width ? b : a)]
      else if (from === 'psd') use = use.slice(0, 1) // the first picture is all layers together
      else if (use.length > 1 && (frames === 'first' || frames === 'auto' && from !== 'tiff')) use = use.slice(0, 1)
      return use.map(img => { finish(img); return img.write(magick(to), out => out.slice()) })
    })
  },
  // Fewer colors make a much smaller PNG that looks nearly the same.
  async fewer({ data, colors = 256 }, say) { await start(say); return ImageMagick.read(data, i => { const q = new QuantizeSettings(); q.colors = colors; i.quantize(q); i.strip(); i.quality = 95; return i.write('PNG8', o => o.slice()) }) },
  async gif({ frames, delay = 50, loop = 0 }, say) {
    await start(say); say('Making the GIF')
    const c = MagickImageCollection.create()
    try { for (const f of frames) { c.push(MagickImage.create(f)); const i = c[c.length - 1]; i.animationDelay = delay; i.animationIterations = loop } const q = new QuantizeSettings(); q.colors = 256; c.quantize(q); return c.write('GIF', o => o.slice()) } finally { c.dispose() }
  },
  async exif({ data, from }, say) { await start(say); const s = new MagickReadSettings(); if (from && !['jpg', 'png'].includes(from)) s.format = magick(from); return ImageMagick.read(data, s, i => ({ width: i.width, height: i.height, exif: i.getProfile('exif')?.data?.slice() ?? null, names: i.profileNames })) },
  async strip({ data, from }, say) { await start(say); const s = new MagickReadSettings(), to = ['heic'].includes(from) ? 'jpg' : from; if (from !== 'jpg' && from !== 'png') s.format = magick(from); return ImageMagick.read(data, s, i => { i.autoOrient(); i.strip(); i.quality = 93; return { to, data: i.write(magick(to), o => o.slice()) } }) },
  async formats(_, say) { await start(say); return Magick.supportedFormats.map(f => [f.format, f.supportsReading, f.supportsWriting]) }
})

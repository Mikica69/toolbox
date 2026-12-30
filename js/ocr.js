// Reads the words in pictures.
import { base, Cancelled } from './engine.js'
export const languages = { eng: 'English', srp_latn: 'Serbian (Latin)', srp: 'Serbian (Cyrillic)', deu: 'German', fra: 'French', spa: 'Spanish', ita: 'Italian' }
let worker, now, say
const v = base + 'vendor/tesseract/'
async function start(langs) {
  if (worker && now === langs) return worker
  await worker?.terminate(); worker = null
  const { createWorker } = (await import('../vendor/tesseract/tesseract.js')).default
  worker = await createWorker(langs.split('+'), 1, { workerPath: v + 'worker.js', corePath: v + 'core', langPath: v + 'lang', gzip: true, workerBlobURL: false, logger: m => say?.(m.status === 'recognizing text' ? undefined : 'Getting the text reader', m.status === 'recognizing text' ? m.progress : undefined), errorHandler: () => { } })
  now = langs
  return worker
}
// image: Blob or canvas. Gives { text, words: [{ text, x0, y0, x1, y1 }] }
export async function readText(image, langs = 'eng', ctx = {}) {
  say = ctx.say
  const w = await start(langs), stop = () => { w.terminate(); worker = null }
  if (ctx.signal?.aborted) throw new Cancelled()
  const quit = new Promise((_, no) => ctx.signal?.addEventListener('abort', () => { stop(); no(new Cancelled()) }, { once: true }))
  const read = () => Promise.race([w.recognize(image, {}, { text: true, blocks: true }), quit])
  let { data } = await read()
  if (!data.text?.trim()) { await w.setParameters({ tessedit_pageseg_mode: '11' }); try { ({ data } = await read()) } finally { if (worker === w) await w.setParameters({ tessedit_pageseg_mode: '3' }) } } // a photo with a few words here and there
  const words = (data.blocks ?? []).flatMap(b => b.paragraphs).flatMap(p => p.lines).flatMap(l => l.words.map(x => ({ text: x.text, sure: x.confidence, ...x.bbox, base: l.bbox })))
  const text = (data.blocks ?? []).flatMap(b => b.paragraphs.map(p => p.lines.map(l => l.text.trimEnd()).join('\n'))).join('\n\n').trim() || (data.text ?? '').trim()
  return { text, words }
}

// Copies the parts of the engines that the site needs from node_modules to site/vendor.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), nm = join(root, 'node_modules'), out = join(root, 'vendor')
rmSync(out, { recursive: true, force: true })
const cp = (from, to) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(join(nm, from), join(out, to), { recursive: true }) }
const edit = (file, ...pairs) => { let t = readFileSync(join(out, file), 'utf8'); for (const [a, b] of pairs) { if (!t.includes(a)) throw new Error(file + ' has no ' + a); t = t.replace(a, () => b) } writeFileSync(join(out, file), t) }

for (const f of ['classes', 'const', 'errors', 'index', 'types', 'utils', 'worker']) if (existsSync(join(nm, `@ffmpeg/ffmpeg/dist/esm/${f}.js`))) cp(`@ffmpeg/ffmpeg/dist/esm/${f}.js`, `ffmpeg/${f}.js`)
cp('@ffmpeg/core/dist/esm/ffmpeg-core.js', 'ffmpeg/core/ffmpeg-core.js')
cp('@ffmpeg/core/dist/esm/ffmpeg-core.wasm', 'ffmpeg/core/ffmpeg-core.wasm')
cp('@imagemagick/magick-wasm/dist/index.js', 'magick/index.js')
cp('@imagemagick/magick-wasm/dist/x86/magick.wasm', 'magick/magick.wasm')
cp('pandoc-wasm/src/core.js', 'pandoc/core.js')
cp('pandoc-wasm/src/pandoc.wasm', 'pandoc/pandoc.wasm')
cp('@bjorn3/browser_wasi_shim/dist', 'pandoc/wasi')
for (const f of readdirSync(join(out, 'pandoc/wasi'))) if (!f.endsWith('.js')) rmSync(join(out, 'pandoc/wasi', f), { recursive: true })
edit('pandoc/core.js', ['"@bjorn3/browser_wasi_shim"', '"./wasi/index.js"'])
cp('@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler.mjs', 'typst/compiler.mjs')
cp('@myriaddreamin/typst-ts-web-compiler/pkg/wasm-pack-shim.mjs', 'typst/wasm-pack-shim.mjs')
cp('@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm', 'typst/compiler.wasm')
for (const f of ['400Regular', '400Regular_Italic', '700Bold', '700Bold_Italic']) { cp(`@expo-google-fonts/noto-sans/${f}/NotoSans_${f}.ttf`, `fonts/NotoSans_${f}.ttf`); cp(`@expo-google-fonts/noto-serif/${f}/NotoSerif_${f}.ttf`, `fonts/NotoSerif_${f}.ttf`) }
cp('@expo-google-fonts/noto-sans-mono/400Regular/NotoSansMono_400Regular.ttf', 'fonts/NotoSansMono_400Regular.ttf')
cp('@expo-google-fonts/noto-sans-math/400Regular/NotoSansMath_400Regular.ttf', 'fonts/NotoSansMath_400Regular.ttf')
for (const s of ['latin', 'latin-ext']) { cp(`@fontsource-variable/big-shoulders/files/big-shoulders-${s}-wght-normal.woff2`, `fonts/big-shoulders-${s}.woff2`); cp(`@fontsource-variable/hanken-grotesk/files/hanken-grotesk-${s}-wght-normal.woff2`, `fonts/hanken-grotesk-${s}.woff2`) }
cp('pdfjs-dist/build/pdf.min.mjs', 'pdfjs/pdf.mjs')
cp('pdfjs-dist/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.mjs')
for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) cp(`pdfjs-dist/${d}`, `pdfjs/${d}`)
cp('@cantoo/pdf-lib/dist/pdf-lib.esm.min.js', 'pdf-lib.js')
cp('@cantoo/fontkit/dist/fontkit.umd.min.js', 'fontkit.js')
cp('tesseract.js/dist/tesseract.esm.min.js', 'tesseract/tesseract.js')
cp('tesseract.js/dist/worker.min.js', 'tesseract/worker.js')
for (const v of ['', '-simd', '-relaxedsimd']) cp(`tesseract.js-core/tesseract-core${v}-lstm.wasm.js`, `tesseract/core/tesseract-core${v}-lstm.wasm.js`)
for (const l of ['eng', 'srp', 'srp_latn', 'deu', 'fra', 'spa', 'ita']) cp(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, `tesseract/lang/${l}.traineddata.gz`)
cp('xlsx/dist/xlsx.full.min.js', 'xlsx.js')
cp('fflate/esm/browser.js', 'fflate.js')
cp('7z-wasm/7zz.es6.js', '7z/7zz.js'); cp('7z-wasm/7zz.wasm', '7z/7zz.wasm')
cp('wawoff2/build/compress_binding.js', 'woff2/compress.js'); cp('wawoff2/build/decompress_binding.js', 'woff2/decompress.js')
cp('qrcode-generator/dist/qrcode.mjs', 'qrcode.js')
cp('jsqr/dist/jsQR.js', 'jsqr.js')
cp('js-yaml/dist/browser/js-yaml.esm.min.mjs', 'yaml.js')
cp('matter-js/build/matter.min.js', 'matter.js')
cp('imagetracerjs/imagetracer_v1.2.6.js', 'imagetracer.js')
cp('mediabunny/dist/bundles/mediabunny.min.mjs', 'mediabunny.js')
// Every engine's license goes along with it.
const list = { 'ffmpeg.wasm': '@ffmpeg/ffmpeg', 'ffmpeg core': '@ffmpeg/core', 'magick-wasm (ImageMagick)': '@imagemagick/magick-wasm', 'pandoc (wasm)': 'pandoc-wasm', 'browser_wasi_shim': '@bjorn3/browser_wasi_shim', 'typst.ts compiler': '@myriaddreamin/typst-ts-web-compiler', 'pdf.js': 'pdfjs-dist', 'pdf-lib': '@cantoo/pdf-lib', fontkit: '@cantoo/fontkit', 'tesseract.js': 'tesseract.js', 'tesseract.js-core': 'tesseract.js-core', 'SheetJS': 'xlsx', fflate: 'fflate', '7z-wasm (7-Zip)': '7z-wasm', wawoff2: 'wawoff2', 'qrcode-generator': 'qrcode-generator', jsQR: 'jsqr', 'js-yaml': 'js-yaml', 'matter.js': 'matter-js', imagetracerjs: 'imagetracerjs', mediabunny: 'mediabunny', 'Noto Sans': '@expo-google-fonts/noto-sans', 'Noto Serif': '@expo-google-fonts/noto-serif', 'Noto Sans Mono': '@expo-google-fonts/noto-sans-mono', 'Noto Sans Math': '@expo-google-fonts/noto-sans-math', 'Big Shoulders': '@fontsource-variable/big-shoulders', 'Hanken Grotesk': '@fontsource-variable/hanken-grotesk', 'Tesseract language data': '@tesseract.js-data/eng' }
let text = 'Toolbox uses these free projects. Thank you.\n'
const rows = []
for (const [name, dir] of Object.entries(list)) {
  const p = JSON.parse(readFileSync(join(nm, dir, 'package.json'), 'utf8'))
  const repo = String(p.repository?.url ?? p.repository ?? p.homepage ?? '').replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://').replace(/^github:/, 'https://github.com/')
  rows.push({ name, version: p.version, license: String(p.license ?? 'see text').replace('SEE LICENSE IN License.txt', 'LGPL-2.1 + unRAR restriction'), url: repo.startsWith('http') ? repo : `https://www.npmjs.com/package/${dir}` })
  text += `\n${'='.repeat(70)}\n${name} ${p.version} (${p.license})\n${repo}\n\n`
  for (const f of readdirSync(join(nm, dir))) if (/^(licen[sc]e|copying|unrarlicense|notice)/i.test(f)) text += readFileSync(join(nm, dir, f), 'utf8') + '\n'
}
writeFileSync(join(out, 'LICENSES.txt'), text)
writeFileSync(join(out, 'licenses.json'), JSON.stringify(rows, null, 1))

// Every file type the converter knows. r = can read, w = can write.
const list = []
const add = (kind, rows) => rows.forEach(([id, about, mode = 'rw', ext]) => list.push({ id, kind, about, r: mode.includes('r'), w: mode.includes('w'), ext: ext ? ext.split(' ') : [id] }))

add('pdf', [['pdf', 'PDF document']])
add('doc', [
  ['docx', 'Word document', 'rw', 'docx docm'], ['doc', 'Old Word document (words only)', 'r', 'doc dot'], ['odt', 'OpenDocument text'], ['rtf', 'Rich text'], ['txt', 'Plain text', 'rw', 'txt text log'], ['md', 'Markdown', 'rw', 'md markdown'], ['html', 'Web page', 'rw', 'html htm xhtml'],
  ['epub', 'E-book'], ['fb2', 'FictionBook e-book'], ['pptx', 'PowerPoint slides'], ['tex', 'LaTeX', 'rw', 'tex latex'], ['typ', 'Typst'], ['rst', 'reStructuredText'], ['org', 'Org mode'], ['adoc', 'AsciiDoc', 'rw', 'adoc asciidoc'],
  ['ipynb', 'Jupyter notebook'], ['wiki', 'MediaWiki text'], ['textile', 'Textile'], ['docbook', 'DocBook', 'rw', 'dbk docbook'], ['opml', 'Outline'], ['bbcode', 'Forum BBCode', 'w']])
add('sheet', [['xlsx', 'Excel sheet', 'rw', 'xlsx xlsm'], ['xls', 'Old Excel sheet'], ['ods', 'OpenDocument sheet'], ['csv', 'Comma-separated table'], ['tsv', 'Tab-separated table', 'rw', 'tsv tab'], ['xlsb', 'Excel binary sheet'], ['numbers', 'Apple Numbers', 'r'], ['dif', 'Data interchange'], ['sylk', 'SYLK table', 'rw', 'slk sylk'], ['dbf', 'dBase table']])
add('data', [['json', 'JSON data'], ['yaml', 'YAML data', 'rw', 'yaml yml'], ['xml', 'XML data'], ['jsonl', 'JSON lines', 'rw', 'jsonl ndjson']])
add('image', [
  ['png', 'Sharp picture, can be see-through', 'rw', 'png apng'], ['jpg', 'Photo', 'rw', 'jpg jpeg jfif jpe'], ['webp', 'Small web picture'], ['avif', 'Smallest web picture'], ['gif', 'Animated picture'], ['svg', 'Vector drawing'], ['heic', 'iPhone photo', 'r', 'heic heif'],
  ['jxl', 'JPEG XL'], ['tiff', 'Print picture', 'rw', 'tiff tif'], ['bmp', 'Windows bitmap', 'rw', 'bmp dib'], ['ico', 'Windows icon'], ['psd', 'Photoshop file'], ['tga', 'Game texture'], ['dds', 'Game texture'], ['jp2', 'JPEG 2000', 'rw', 'jp2 j2k jpf'], ['qoi', 'Quick OK image'],
  ['hdr', 'Radiance HDR'], ['exr', 'OpenEXR'], ['ppm', 'Portable pixmap'], ['pgm', 'Portable graymap'], ['pbm', 'Portable bitmap'], ['pcx', 'Old Paintbrush'], ['xpm', 'X11 pixmap'], ['cur', 'Mouse cursor'], ['farbfeld', 'Farbfeld', 'rw', 'ff'],
  ['dng', 'Camera RAW (Adobe)', 'r'], ['cr2', 'Camera RAW (Canon)', 'r'], ['cr3', 'Camera RAW (Canon)', 'r'], ['nef', 'Camera RAW (Nikon)', 'r'], ['arw', 'Camera RAW (Sony)', 'r'], ['orf', 'Camera RAW (Olympus)', 'r'], ['rw2', 'Camera RAW (Panasonic)', 'r'], ['raf', 'Camera RAW (Fuji)', 'r'], ['pef', 'Camera RAW (Pentax)', 'r']])
add('video', [
  ['mp4', 'Plays everywhere'], ['webm', 'Web video'], ['mov', 'Apple video', 'rw', 'mov qt'], ['mkv', 'Matroska video'], ['avi', 'Old Windows video'], ['wmv', 'Windows Media video'], ['flv', 'Flash video', 'rw', 'flv f4v'], ['mpg', 'MPEG video', 'rw', 'mpg mpeg m2v'], ['m4v', 'iTunes video'],
  ['3gp', 'Old phone video', 'rw', '3gp 3g2'], ['ogv', 'Ogg video'], ['ts', 'TV stream', 'rw', 'ts m2ts mts'], ['vob', 'DVD video']])
add('audio', [
  ['mp3', 'Plays everywhere'], ['wav', 'Uncompressed sound', 'rw', 'wav wave'], ['m4a', 'Apple music file'], ['flac', 'Lossless music'], ['ogg', 'Ogg Vorbis', 'rw', 'ogg oga'], ['opus', 'Small, clear sound'], ['aac', 'AAC sound'], ['wma', 'Windows Media sound'], ['aiff', 'Apple uncompressed', 'rw', 'aiff aif'],
  ['m4r', 'iPhone ringtone (first 30 seconds)'], ['ac3', 'Dolby Digital'], ['mp2', 'Broadcast sound'], ['caf', 'Apple Core Audio'], ['au', 'Sun sound', 'rw', 'au snd'], ['mka', 'Matroska sound'], ['amr', 'Old phone voice note', 'r'], ['ape', "Monkey's Audio", 'r'], ['wv', 'WavPack', 'r']])
add('subs', [['srt', 'Subtitles'], ['vtt', 'Web subtitles'], ['ass', 'Styled subtitles', 'rw', 'ass ssa'], ['lrc', 'Song lyrics']])
add('archive', [
  ['zip', 'Opens everywhere'], ['7z', 'Smallest archive'], ['rar', 'RAR archive', 'r'], ['tar', 'Unix archive'], ['tgz', 'Unix archive, packed', 'rw', 'tgz gz tar.gz'], ['tbz', 'Unix archive, packed', 'rw', 'tbz bz2 tar.bz2 tbz2'], ['txz', 'Unix archive, packed', 'rw', 'txz xz tar.xz'],
  ['iso', 'Disc image', 'r'], ['cab', 'Windows cabinet', 'r'], ['deb', 'Debian package', 'r'], ['rpm', 'Linux package', 'r'], ['wim', 'Windows image', 'r'], ['dmg', 'Mac disk image', 'r'], ['cbz', 'Comic book'], ['cbr', 'Comic book', 'r'], ['jar', 'Java package', 'r', 'jar apk'],
  ['files', 'Take everything out', 'w', '']])
add('font', [['ttf', 'TrueType font'], ['otf', 'OpenType font', 'r'], ['woff2', 'Web font'], ['woff', 'Older web font']])

export const formats = list
export const byId = Object.fromEntries(list.map(f => [f.id, f]))
export const kinds = {
  pdf: { name: 'PDF', color: '#ff5a36' }, doc: { name: 'Documents', color: '#6fa8ff' }, sheet: { name: 'Sheets', color: '#2fcb73' }, data: { name: 'Data', color: '#2fcb73' }, image: { name: 'Images', color: '#ffc72e' },
  video: { name: 'Video', color: '#ff8fc7' }, subs: { name: 'Subtitles', color: '#ff8fc7' }, audio: { name: 'Audio', color: '#58d6d0' }, archive: { name: 'Archives', color: '#dccdb0' }, font: { name: 'Fonts', color: '#c4b5fd' }, any: { name: 'Everyday', color: '#dccdb0' }
}
export const color = id => kinds[byId[id]?.kind ?? 'any'].color
export const label = id => id === 'files' ? 'FILES' : id === 'tgz' ? 'TAR.GZ' : id === 'tbz' ? 'TAR.BZ2' : id === 'txz' ? 'TAR.XZ' : id.toUpperCase()
export const extOf = id => ({ tgz: 'tar.gz', tbz: 'tar.bz2', txz: 'tar.xz', docbook: 'dbk', sylk: 'slk', farbfeld: 'ff' })[id] ?? byId[id].ext[0]

export function detect(name) {
  const n = name.toLowerCase()
  let best = null
  for (const f of list) for (const e of f.ext) if (f.r && e && n.endsWith('.' + e) && (!best || e.length > best.len)) best = { id: f.id, len: e.length }
  return best?.id ?? null
}

// What one kind of file can become. Order matters: the most useful first.
const routes = {
  pdf: ['doc', 'image', 'sheet', 'archive'],
  doc: ['pdf', 'doc', 'image', 'sheet', 'archive'],
  sheet: ['sheet', 'pdf', 'data', 'doc', 'image', 'archive'],
  data: ['data', 'sheet', 'doc', 'pdf', 'archive'],
  image: ['image', 'pdf', 'doc', 'video', 'archive'],
  video: ['video', 'audio', 'image', 'archive'],
  audio: ['audio', 'video', 'image', 'archive'],
  subs: ['subs', 'doc', 'pdf', 'archive'],
  archive: ['archive'],
  font: ['font', 'pdf', 'image', 'archive']
}
export function targets(from) {
  const f = byId[from]
  if (!f) return list.filter(x => x.kind === 'archive' && x.w && !['files', 'cbz'].includes(x.id)).map(x => x.id) // unknown files can still be packed
  return routes[f.kind].flatMap(k => list.filter(t => t.kind === k && t.w && (t.id !== from || t.id === 'pdf' && f.kind !== 'pdf') &&
    !(t.id === 'files' && f.kind !== 'archive') && !(t.id === 'cbz' && !['archive', 'image'].includes(f.kind)))).map(t => t.id)
}
const favorite = { pdf: 'docx', doc: 'pdf', sheet: 'pdf', data: 'csv', image: 'png', video: 'mp4', audio: 'mp3', subs: 'srt', archive: 'files', font: 'woff2' }
const favorites = { png: 'jpg', jpg: 'png', webp: 'png', heic: 'jpg', mp4: 'mp3', mp3: 'wav', csv: 'xlsx', md: 'docx', html: 'pdf', srt: 'vtt', woff2: 'ttf', svg: 'png', xlsx: 'csv' }
export const suggest = from => favorites[from] ?? (byId[from] ? favorite[byId[from].kind] === from ? targets(from)[0] : favorite[byId[from].kind] : 'zip')
export const pairs = () => list.filter(f => f.r).reduce((n, f) => n + targets(f.id).length, 0)

// Every tool: [id, name, what it does, extra search words]. The code is loaded when a tool is opened.
const T = (kind, file, rows) => rows.map(([id, name, about, words = '', takes]) => ({ id, kind, file, name, about, words, takes }))
export const tools = [
  ...T('pdf', 'pdf', [
    ['edit-pdf', 'Edit PDF', 'Write, draw, sign, move pages', 'editor annotate highlight type fill cover text picture', ['pdf']],
    ['merge-pdf', 'Merge PDF', 'Many into one, in your order', 'join combine', ['pdf', 'image']],
    ['split-pdf', 'Split PDF', 'One file per page or part', 'extract pages separate', ['pdf']],
    ['compress-pdf', 'Shrink PDF', 'Small enough to email', 'compress reduce size smaller', ['pdf']],
    ['sign-pdf', 'Sign PDF', 'Draw or type your name', 'signature', ['pdf']],
    ['ocr-pdf', 'Scan to text', 'Makes scanned pages searchable', 'ocr recognize searchable', ['pdf', 'image']],
    ['protect-pdf', 'Lock PDF', 'Opens only with a password', 'encrypt protect password', ['pdf']],
    ['unlock-pdf', 'Unlock PDF', 'Takes off a password you know', 'remove password decrypt', ['pdf']],
    ['redact-pdf', 'Black out PDF', 'Hides words for good', 'redact censor hide', ['pdf']],
    ['watermark-pdf', 'Watermark PDF', 'Your words across every page', 'stamp', ['pdf']],
    ['number-pdf', 'Page numbers', 'Where you want them', 'numbering', ['pdf']],
    ['pictures-pdf', 'Pull out pictures', 'Every picture inside a PDF', 'extract images', ['pdf']],
    ['clean-pdf', 'Clean PDF', 'Removes author and hidden details', 'metadata privacy', ['pdf']]]),
  ...T('image', 'image', [
    ['edit-image', 'Edit picture', 'Crop, turn, colors, text, blur', 'photo editor crop rotate brightness pixelate', ['image']],
    ['compress-image', 'Shrink pictures', 'Same look, smaller file', 'compress optimize reduce size', ['image']],
    ['resize-image', 'Resize pictures', 'Many at once, by pixels or percent', 'scale dimensions', ['image']],
    ['watermark-image', 'Watermark pictures', 'Your name on every one', 'stamp', ['image']],
    ['text-image', 'Text from picture', 'Copy the words out', 'ocr read', ['image']],
    ['join-image', 'Join pictures', 'Side by side, stacked or a grid', 'collage merge combine', ['image']],
    ['gif-image', 'Make a GIF', 'From a set of pictures', 'animation animated', ['image']],
    ['favicon', 'Favicon maker', 'All icon sizes for a site', 'ico app icon', ['image']],
    ['photo-info', 'Photo details', 'See and remove place, camera, date', 'exif gps metadata location privacy', ['image']],
    ['palette', 'Color palette', 'The main colors in a picture', 'pick hex colors', ['image']]]),
  ...T('video', 'video', [
    ['trim-video', 'Trim video', 'Keep only the good part', 'cut shorten', ['video']],
    ['compress-video', 'Shrink video', 'Down to the size you need', 'compress discord email whatsapp mb', ['video']],
    ['gif-video', 'Video to GIF', 'Any part of a video', 'animated', ['video']],
    ['merge-video', 'Join videos', 'One after another', 'merge combine', ['video']],
    ['crop-video', 'Crop and turn video', 'Square, tall, sideways', 'rotate flip vertical tiktok', ['video']],
    ['speed-video', 'Video speed', 'Slow motion or fast', 'faster slower timelapse', ['video']],
    ['sound-video', 'Change the sound', 'Mute it, or put in your own', 'mute replace audio add music', ['video']],
    ['subtitle-video', 'Burn in subtitles', 'Words that show everywhere', 'captions srt', ['video']],
    ['record-screen', 'Record screen', 'Screen, window or camera', 'recorder capture webcam']]),
  ...T('audio', 'audio', [
    ['trim-audio', 'Trim sound', 'Cut a part, fade the ends', 'cut mp3 ringtone', ['audio', 'video']],
    ['merge-audio', 'Join sounds', 'One long file', 'merge combine mp3', ['audio']],
    ['volume-audio', 'Fix volume', 'Louder, quieter or even', 'normalize boost loudness', ['audio']],
    ['speed-audio', 'Speed and pitch', 'Faster, slower, higher, lower', 'tempo nightcore', ['audio']],
    ['record-voice', 'Record voice', 'From your microphone', 'recorder microphone memo']]),
  ...T('archive', 'files', [
    ['make-zip', 'Make a zip', 'With a password if you like', 'compress archive 7z tar', ['any']],
    ['open-archive', 'Open an archive', 'zip, rar, 7z, iso and more', 'extract unzip unrar', ['archive']],
    ['lock-file', 'Lock any file', 'Strong encryption with a password', 'encrypt decrypt secret', ['any']],
    ['check-file', 'File fingerprint', 'MD5, SHA-1, SHA-256', 'hash checksum compare', ['any']],
    ['rename-files', 'Rename many files', 'Numbers, find and replace', 'batch bulk', ['any']]]),
  ...T('data', 'text', [
    ['json', 'JSON tidy', 'Check, format and squeeze', 'formatter validate minify beautify'],
    ['text', 'Text tools', 'Count, clean, sort, change case', 'word counter uppercase lowercase duplicate lines'],
    ['compare', 'Compare texts', 'See what changed', 'diff difference'],
    ['encode', 'Encode and decode', 'Base64, links, HTML, hex', 'url base64 decode']]),
  ...T('any', 'daily', [
    ['qr', 'QR code maker', 'Links, Wi-Fi, contacts', 'qrcode generator wifi'],
    ['scan-qr', 'QR code reader', 'From a picture or the camera', 'scanner scan', ['image']],
    ['invoice', 'Invoice maker', 'Fill it in, get a PDF', 'bill faktura receipt'],
    ['password', 'Password maker', 'Strong or easy to say', 'generator random'],
    ['units', 'Unit converter', 'Length, weight, heat and more', 'kg lbs miles km celsius'],
    ['timer', 'Timer', 'Countdown and stopwatch', 'alarm pomodoro clock']])
]
export const toolById = Object.fromEntries(tools.map(t => [t.id, t]))

# Toolbox

Free converters, a PDF editor and everyday tools: **https://mikica69.github.io/toolbox/**

- **Convert** between 120+ formats: PDF, Word, Excel, PowerPoint, e-books, pictures, video, sound, subtitles, archives, fonts and data files.
- **PDF**: edit, sign, merge, split, shrink, lock, unlock, black out, read scans.
- **Pictures, video, sound**: edit, trim, crop, shrink, join, record, make GIFs, burn in subtitles.
- **Everyday**: QR codes, invoices, passwords, units, a timer, text tools, file locking.

Everything runs in the browser. Files are never uploaded, and there is no account, limit or tracking.

## Running it yourself

It is a plain static site with no build step. Serve this folder with any web server, for example:

```
npx serve .
```

`vendor/` holds the engines, copied from npm packages. To rebuild it:

```
npm install
node tools/vendor.mjs
```

After a rebuild, raise the number of `ENGINES` in `sw.js` so that visitors get the new files.

## Licenses

The engines keep their own licenses. All of them are listed on the site under "Built with", with the full texts in [vendor/LICENSES.txt](vendor/LICENSES.txt).

Two of them are under the GPL (version 2 or later) and run as separate programs in their own workers. They are unmodified builds from npm, and their source code is here:

| Engine | npm package | Source |
|---|---|---|
| ffmpeg | `@ffmpeg/core` 0.13.0 | https://github.com/ffmpegwasm/ffmpeg.wasm |
| pandoc | `pandoc-wasm` 1.2.0 | https://github.com/pandoc/pandoc-wasm |

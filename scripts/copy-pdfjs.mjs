// Copies the pdf.js support files (standard fonts, cmaps and WebAssembly decoders) to public/pdfjs/.
// Runs automatically before dev and build; the generated folder doesn't need to be committed.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = new URL('../node_modules/pdfjs-dist/', import.meta.url), dst = new URL('../public/pdfjs/', import.meta.url);
if (!existsSync(src)) { console.error('pdfjs-dist is not installed: run npm install'); process.exit(1); }
mkdirSync(dst, { recursive: true });
for (const d of ['cmaps', 'standard_fonts', 'iccs']) cpSync(new URL(d + '/', src), new URL(d + '/', dst), { recursive: true });
mkdirSync(new URL('wasm/', dst), { recursive: true });
for (const f of ['openjpeg.wasm', 'jbig2.wasm', 'qcms_bg.wasm', 'openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js', 'LICENSE_OPENJPEG', 'LICENSE_JBIG2', 'LICENSE_QCMS', 'LICENSE_PDFJS_OPENJPEG', 'LICENSE_PDFJS_JBIG2', 'LICENSE_PDFJS_QCMS'])
  if (existsSync(new URL('wasm/' + f, src))) cpSync(new URL('wasm/' + f, src), new URL('wasm/' + f, dst));

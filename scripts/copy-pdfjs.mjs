// Copia para public/pdfjs/ os arquivos de apoio do pdf.js (fontes padrão, cmaps e decodificadores WebAssembly).
// Roda sozinho antes do dev e do build; a pasta gerada não precisa ser versionada.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = new URL('../node_modules/pdfjs-dist/', import.meta.url), dst = new URL('../public/pdfjs/', import.meta.url);
if (!existsSync(src)) { console.error('pdfjs-dist não instalado: rode npm install'); process.exit(1); }
mkdirSync(dst, { recursive: true });
for (const d of ['cmaps', 'standard_fonts', 'iccs']) cpSync(new URL(d + '/', src), new URL(d + '/', dst), { recursive: true });
mkdirSync(new URL('wasm/', dst), { recursive: true });
for (const f of ['openjpeg.wasm', 'jbig2.wasm', 'qcms_bg.wasm', 'openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js', 'LICENSE_OPENJPEG', 'LICENSE_JBIG2', 'LICENSE_QCMS', 'LICENSE_PDFJS_OPENJPEG', 'LICENSE_PDFJS_JBIG2', 'LICENSE_PDFJS_QCMS'])
  if (existsSync(new URL('wasm/' + f, src))) cpSync(new URL('wasm/' + f, src), new URL('wasm/' + f, dst));

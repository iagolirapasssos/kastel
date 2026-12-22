// PDFs como slides: cada página é desenhada na hora, no navegador, com o pdf.js (o arquivo não sai do computador).
// A biblioteca só é baixada quando alguém escolhe um PDF.
let lib = null;
async function pdfjs() {
  if (lib) return lib;
  const [m, w] = await Promise.all([import('pdfjs-dist/build/pdf.min.mjs'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  m.GlobalWorkerOptions.workerSrc = w.default;
  return (lib = m);
}
// Arquivos de apoio em public/pdfjs, relativos à página (funciona na raiz do domínio ou numa subpasta, como no GitHub Pages).
const asset = p => new URL('pdfjs/' + p, document.baseURI).href;
export const isPdf = f => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
export async function openPdf(file) {
  const m = await pdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  return m.getDocument({
    data, isEvalSupported: false, enableXfa: false, disableAutoFetch: true,
    cMapUrl: asset('cmaps/'), cMapPacked: true, standardFontDataUrl: asset('standard_fonts/'), wasmUrl: asset('wasm/'), iccUrl: asset('iccs/')
  }).promise;
}
// Desenha a página cabendo em maxW × maxH (a resolução de saída do estúdio), com fundo branco.
export async function renderPage(doc, n, maxW, maxH) {
  const page = await doc.getPage(n);
  const v1 = page.getViewport({ scale: 1 });
  const scale = Math.min(maxW / v1.width, maxH / v1.height);
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
  const ctx = c.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return c;
}

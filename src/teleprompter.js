// Teleprompter do Kastel, trazido do TelePrompter Pro (github.com/iagolirapasssos/TelePrompter-Pro):
// texto que rola sozinho no tempo certo, linha de leitura destacada, Espaço para pausar, preferências lembradas
// e rolagem junto com a gravação. Aqui ele ganha velocidade em palavras por minuto, espelho para vidro de
// teleprompter, janela flutuante e notas [entre colchetes].
// O teleprompter é só para quem fala: fica fora do canvas do programa, então não entra na gravação nem na transmissão.

const K_SET = 'kastel.tp', K_TXT = 'kastel.tp.text';
const DEF = { mode: 'wpm', wpm: 140, dur: 60, size: 52, lh: 1.5, width: 88, line: 30, font: 'sans', align: 'left', hl: true, mx: false, my: false, sync: true, stopEnd: false, rem: false, pos: null };
const LIM = { wpm: [60, 260], dur: [10, 3600], size: [20, 120], lh: [1.1, 2.2], width: [40, 100], line: [10, 60] };
const FONTS = {
  sans: "'Manrope', system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'JetBrains Mono', ui-monospace, Menlo, monospace"
};
const CUE = /(\[[^\]\n]{1,80}\])/;
const CUE_G = /\[[^\]\n]{1,80}\]/g;

const P = {
  play: 'M7 5v14l12-7z', pause: 'M9 5v14M15 5v14', back: 'M4 4v6h6M4.6 15a8 8 0 1 0 1.9-8.3L4 10',
  min: 'M5 12h14', plus: 'M12 5v14M5 12h14', mir: 'M12 3v18M9 7 4 17h5zM15 7l5 10h-5z',
  fs: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', out: 'M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  dock: 'M10 20H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v5M21 21l-7-7M14 20v-6h6',
  edit: 'M4 20h4L19 9l-4-4L4 16z', x: 'M6 6l12 12M18 6 6 18', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'
};
const svg = n => n === 'rec'
  ? '<svg class="tpi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/></svg>'
  : `<svg class="tpi" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

// Visual próprio (escuro, como o modo teleprompter do TelePrompter Pro) para funcionar igual no estúdio,
// numa janela flutuante ou numa janela separada, que não têm o CSS do Kastel.
const CSS = `
.tpw{position:fixed;z-index:15;left:50%;top:70px;width:min(760px,calc(100vw - 24px));height:min(330px,60vh);transform:translateX(-50%);
 display:flex;flex-direction:column;background:#0b0c0e;color:#ebe8e2;border:1px solid #2a2f34;border-radius:12px;overflow:hidden;
 box-shadow:0 24px 60px -24px #000d;resize:both;min-width:300px;min-height:180px;max-width:100vw;max-height:100vh;
 font:600 13px 'Manrope',system-ui,-apple-system,'Segoe UI',sans-serif;color-scheme:dark}
.tpw.free{transform:none}
.tpw.ext{position:static;width:100%;height:100%;max-width:none;max-height:none;border:0;border-radius:0;resize:none;transform:none}
.tpw:fullscreen{width:100vw;height:100vh;border-radius:0;border:0;resize:none}
.tpbar{display:flex;align-items:center;gap:4px;padding:6px 8px;background:#16191c;border-bottom:1px solid #2a2f34;flex-wrap:wrap;touch-action:none;cursor:grab;user-select:none}
.tpw.ext .tpbar,.tpw:fullscreen .tpbar{cursor:default}
.tpbar b{font-weight:800;letter-spacing:-.01em;margin-right:4px;display:flex;align-items:center;gap:4px}
.tpbar .tm{font:700 13px 'JetBrains Mono',ui-monospace,Menlo,monospace;font-variant-numeric:tabular-nums;color:#8e959c;margin-right:auto;white-space:nowrap}
.tpbar .sp{font-variant-numeric:tabular-nums;min-width:62px;text-align:center;color:#8e959c;white-space:nowrap}
.tpbar button{font:inherit;color:inherit;cursor:pointer;border:1px solid #2a2f34;background:#1d2124;border-radius:8px;min-height:32px;min-width:32px;padding:0 7px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap}
.tpbar button:hover{border-color:#8e959c}
.tpbar button[aria-pressed=true]{border-color:#ff5b50;background:#3a1714}
.tpbar button.r{color:#ff5b50}
.tpbar button.r.on{background:#ff3b2f;border-color:#ff3b2f;color:#fff}
.tpbar button:focus-visible,.tpvp:focus-visible{outline:2px solid #ff5b50;outline-offset:2px}
.tpi{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.tpvp{position:relative;flex:1;overflow:hidden;cursor:pointer;touch-action:none}
.tpst{position:absolute;inset:0}
.tpst.mx{transform:scaleX(-1)}.tpst.my{transform:scaleY(-1)}.tpst.mx.my{transform:scale(-1,-1)}
.tptx{margin:0 auto;white-space:pre-wrap;overflow-wrap:break-word;will-change:transform;font-weight:500;color:#f2efe9}
.tptx .cue{color:#ff5b50;font-weight:700}
.tptx.empty{color:#8e959c;font-size:20px!important;line-height:1.5!important}
.tpln{position:absolute;left:0;right:0;pointer-events:none;background:rgba(255,255,255,.1);border-top:2px solid #ff3b2f80;border-bottom:1px solid #ffffff14}
.tpln.off{background:none;border-bottom:0;border-top:2px solid #ff3b2f40}
.tpln::before{content:'';position:absolute;left:4px;top:50%;margin-top:-7px;border:7px solid transparent;border-left-color:#ff3b2f}
.tppr{height:3px;background:#1d2124}.tppr i{display:block;height:100%;width:0;background:#ff3b2f}
.tpw.ext .tpbar .x{display:none}
@media (max-width:760px){.tpw:not(.ext){left:6px!important;right:6px;top:auto!important;bottom:6px;width:auto!important;transform:none;height:min(300px,48vh)}.tpbar .tt{display:none}}
`;

export function initTeleprompter(o) {
  const { t, toast, saveBlob, isRec, startRec, stopRec } = o;
  const S = load();
  let text = '';
  try { if (S.rem) text = localStorage.getItem(K_TXT) || ''; } catch (e) {}
  let p = 0, playing = false, last = 0, raf = 0, rafWin = null, armed = false, pauseByRec = false, endTimer = 0;
  let main = null, ext = null; // views: painel no estúdio e janela flutuante/separada
  let lastTm = '';

  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);

  /* ---------- configurações ---------- */
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(K_SET) || '{}') || {}; } catch (e) {}
    const r = { ...DEF };
    for (const k of Object.keys(DEF)) {
      if (!(k in s)) continue;
      const v = s[k], d = DEF[k];
      if (k === 'pos') { if (v && ['x', 'y', 'w', 'h'].every(q => Number.isFinite(v[q]))) r.pos = { x: v.x, y: v.y, w: v.w, h: v.h }; }
      else if (typeof d === 'number' && Number.isFinite(+v)) r[k] = Math.min(LIM[k][1], Math.max(LIM[k][0], +v));
      else if (typeof d === 'boolean') r[k] = !!v;
    }
    if (s.mode === 'dur' || s.mode === 'wpm') r.mode = s.mode;
    if (s.font in FONTS) r.font = s.font;
    if (s.align === 'left' || s.align === 'center') r.align = s.align;
    return r;
  }
  function save() {
    try {
      localStorage.setItem(K_SET, JSON.stringify(S));
      if (S.rem) localStorage.setItem(K_TXT, text); else localStorage.removeItem(K_TXT);
    } catch (e) {}
  }
  const words = () => { const s = text.replace(CUE_G, ' ').trim(); return s ? s.split(/\s+/).length : 0; };
  const total = () => (S.mode === 'dur' ? S.dur : Math.max(5, (words() / S.wpm) * 60));
  const fmt = s => { s = Math.max(0, Math.round(s)); const m = s / 60 | 0; return m + ':' + String(s % 60).padStart(2, '0'); };

  /* ---------- views ---------- */
  function makeView(doc, isExt) {
    const root = doc.createElement('div');
    root.className = 'tpw' + (isExt ? ' ext' : '');
    root.setAttribute('data-raw', '');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Teleprompter');
    root.innerHTML = `<div class="tpbar">
      <b>${isExt ? '' : svg('grip')}<span class="tt">Teleprompter</span></b><span class="tm" aria-live="off">0:00 / 0:00</span>
      <button class="r" data-a="rec"></button>
      <button data-a="back" title="${t('Voltar ao início (Home)')}">${svg('back')}</button>
      <button data-a="play"></button>
      <button data-a="slow" title="${t('Mais devagar (−)')}">${svg('min')}</button><span class="sp"></span>
      <button data-a="fast" title="${t('Mais rápido (+)')}">${svg('plus')}</button>
      <button data-a="fdn" title="${t('Letra menor')}">A−</button><button data-a="fup" title="${t('Letra maior')}">A+</button>
      <button data-a="mir" title="${t('Espelhar (vidro de teleprompter)')}">${svg('mir')}</button>
      <button data-a="fs" title="${t('Tela cheia')}">${svg('fs')}</button>
      <button data-a="${isExt ? 'dock' : 'out'}" title="${isExt ? t('Voltar para o estúdio') : t('Janela flutuante (fica por cima de outros apps)')}">${svg(isExt ? 'dock' : 'out')}</button>
      <button data-a="edit" title="${t('Editar texto e ajustes')}">${svg('edit')}</button>
      <button class="x" data-a="close" title="${t('Fechar teleprompter (Esc)')}">${svg('x')}</button>
    </div><div class="tpvp" tabindex="0"><div class="tpst"><div class="tpln"></div><div class="tptx"></div></div></div><div class="tppr"><i></i></div>`;
    const q = s => root.querySelector(s);
    const v = { doc, win: doc.defaultView, root, isExt, bar: q('.tpbar'), tm: q('.tm'), sp: q('.sp'), vp: q('.tpvp'), stg: q('.tpst'), ln: q('.tpln'), tx: q('.tptx'), pr: q('.tppr i'), rec: q('[data-a=rec]'), play: q('[data-a=play]'), mir: q('[data-a=mir]'), max: 0, H: 0 };
    v.bar.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) act(b.dataset.a, v); });
    // Clique no texto pausa ou continua; roda do mouse e arrastar ajustam a posição, como rolar uma folha.
    let drag = null;
    v.vp.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag = { y: e.clientY, p, moved: false }; v.vp.setPointerCapture(e.pointerId); });
    v.vp.addEventListener('pointermove', e => { if (!drag) return; const dy = e.clientY - drag.y; if (Math.abs(dy) > 4) drag.moved = true; if (drag.moved && v.max > 0) { p = clamp01(drag.p - (dy * (S.my ? -1 : 1)) / v.max); last = performance.now(); paint(); } });
    v.vp.addEventListener('pointerup', () => { if (drag && !drag.moved) toggle(); drag = null; });
    v.vp.addEventListener('pointercancel', () => { drag = null; });
    v.vp.addEventListener('wheel', e => { e.preventDefault(); if (v.max > 0) { p = clamp01(p + (e.deltaY * (S.my ? -1 : 1)) / v.max); last = performance.now(); paint(); } }, { passive: false });
    if (!isExt) {
      // Arrastar a barra move o painel; o tamanho muda pelo canto (resize do CSS). Posição e tamanho ficam lembrados.
      let mv = null;
      v.bar.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button') || doc.fullscreenElement) return;
        const r = root.getBoundingClientRect(); mv = { dx: e.clientX - r.left, dy: e.clientY - r.top };
        root.classList.add('free'); root.style.left = r.left + 'px'; root.style.top = r.top + 'px';
        v.bar.setPointerCapture(e.pointerId);
      });
      v.bar.addEventListener('pointermove', e => {
        if (!mv) return; const W = doc.documentElement.clientWidth, H = doc.documentElement.clientHeight;
        root.style.left = Math.max(0, Math.min(W - 60, e.clientX - mv.dx)) + 'px';
        root.style.top = Math.max(0, Math.min(H - 40, e.clientY - mv.dy)) + 'px';
      });
      const up = () => { if (!mv) return; mv = null; keepPos(); };
      v.bar.addEventListener('pointerup', up); v.bar.addEventListener('pointercancel', up);
      if (S.pos && !matchSmall(doc)) {
        const W = doc.documentElement.clientWidth, H = doc.documentElement.clientHeight;
        root.classList.add('free');
        root.style.width = Math.min(S.pos.w, W) + 'px'; root.style.height = Math.min(S.pos.h, H) + 'px';
        root.style.left = Math.max(0, Math.min(W - 60, S.pos.x)) + 'px'; root.style.top = Math.max(0, Math.min(H - 40, S.pos.y)) + 'px';
      }
    }
    const RO = v.win.ResizeObserver;
    if (RO) { v.ro = new RO(() => { layout(v); if (!isExt) keepPosSoon(); }); v.ro.observe(v.vp); }
    doc.addEventListener('keydown', e => { if (doc !== document) onKey(e); });
    return v;
  }
  const matchSmall = doc => doc.defaultView.matchMedia && doc.defaultView.matchMedia('(max-width:760px)').matches;
  const clamp01 = x => Math.max(0, Math.min(1, x));
  let posT = 0;
  function keepPos() {
    if (!main || main.root.hidden || matchSmall(document) || !main.root.classList.contains('free')) return;
    const r = main.root.getBoundingClientRect();
    if (r.width < 50) return;
    S.pos = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; save();
  }
  function keepPosSoon() { clearTimeout(posT); posT = setTimeout(keepPos, 400); }

  function renderText(v) {
    v.tx.textContent = '';
    if (!text.trim()) { v.tx.classList.add('empty'); v.tx.textContent = t('Use o botão do lápis para colar o seu texto. Ele rola sozinho na velocidade escolhida e não aparece na gravação.'); return; }
    v.tx.classList.remove('empty');
    for (const part of text.split(CUE)) {
      if (!part) continue;
      if (CUE.test(part) && part[0] === '[') { const s = v.doc.createElement('span'); s.className = 'cue'; s.textContent = part; v.tx.append(s); }
      else v.tx.append(v.doc.createTextNode(part));
    }
  }
  function applyStyle(v) {
    const tx = v.tx.style;
    tx.fontSize = S.size + 'px'; tx.lineHeight = String(S.lh); tx.fontFamily = FONTS[S.font];
    tx.width = S.width + '%'; tx.textAlign = S.align;
    v.stg.classList.toggle('mx', S.mx); v.stg.classList.toggle('my', S.my);
    v.ln.classList.toggle('off', !S.hl);
    v.mir.setAttribute('aria-pressed', String(S.mx));
    layout(v);
  }
  function layout(v) {
    const H = v.vp.clientHeight, lh = S.size * S.lh;
    const top = Math.round((H * S.line) / 100);
    v.tx.style.paddingTop = top + 'px';
    v.tx.style.paddingBottom = Math.max(0, H - top - lh) + 'px';
    v.ln.style.top = top + 'px'; v.ln.style.height = lh + 'px';
    v.H = H; v.max = Math.max(0, v.tx.scrollHeight - H);
    paint();
  }
  const views = () => [main, ext].filter(v => v && !v.root.hidden);
  function paint() {
    for (const v of views()) {
      v.tx.style.transform = `translateY(${(-p * v.max).toFixed(1)}px)`;
      v.pr.style.width = (p * 100).toFixed(2) + '%';
    }
    const T = total(), tm = fmt(p * T) + ' / ' + fmt(T);
    if (tm !== lastTm) { lastTm = tm; for (const v of views()) v.tm.textContent = tm; }
  }
  function syncBar() {
    const sp = S.mode === 'wpm' ? t('{n} ppm', { n: S.wpm }) : fmt(S.dur);
    const r = isRec();
    for (const v of views()) {
      v.play.innerHTML = svg(playing ? 'pause' : 'play');
      v.play.title = playing ? t('Pausar rolagem (Espaço)') : t('Rolar (Espaço)');
      v.play.setAttribute('aria-label', v.play.title);
      v.sp.textContent = sp;
      v.sp.title = S.mode === 'wpm' ? t('Palavras por minuto') : t('Duração total do texto');
      v.rec.innerHTML = svg('rec');
      v.rec.classList.toggle('on', r);
      v.rec.title = r ? t('Parar gravação') : t('Gravar com teleprompter');
      v.rec.setAttribute('aria-label', v.rec.title);
    }
    lastTm = ''; paint();
  }
  function refreshAll() { for (const v of [main, ext]) if (v) { renderText(v); applyStyle(v); } syncBar(); }

  /* ---------- rolagem (pela duração, como no TelePrompter Pro) ---------- */
  function loop() {
    raf = 0;
    if (!playing) return;
    // O relógio é sempre o desta página: a janela flutuante ou separada tem outro marco zero no performance.now().
    const now = performance.now();
    const dt = Math.max(0, now - last); last = now;
    p = clamp01(p + dt / 1000 / total());
    paint();
    if (p >= 1) { playing = false; syncBar(); onEnd(); return; }
    schedule();
  }
  function schedule() {
    const v = ext && !ext.root.hidden ? ext : main;
    const w = (v && v.win) || window;
    if (raf && rafWin) rafWin.cancelAnimationFrame(raf);
    rafWin = w; raf = w.requestAnimationFrame(loop);
  }
  function play() {
    if (!text.trim()) { openEditor(); return; }
    if (p >= 1) p = 0;
    playing = true; last = performance.now(); schedule(); syncBar();
  }
  function pause() { playing = false; if (raf && rafWin) rafWin.cancelAnimationFrame(raf); raf = 0; syncBar(); }
  function toggle() { playing ? pause() : play(); }
  function restart() { p = 0; last = performance.now(); paint(); }
  function onEnd() {
    if (S.stopEnd && isRec()) {
      clearTimeout(endTimer);
      toast(t('Texto terminado: a gravação para em 2 segundos.'), null, null, 2000);
      endTimer = setTimeout(() => { if (isRec()) stopRec(); }, 2000);
    }
  }
  function speed(d) {
    if (S.mode === 'wpm') S.wpm = Math.min(260, Math.max(60, S.wpm + d * 10));
    else S.dur = Math.min(3600, Math.max(10, S.dur - d * 5));
    save(); syncBar(); fillForm();
  }
  function font(d) { S.size = Math.min(120, Math.max(20, S.size + d * 4)); save(); for (const v of views()) applyStyle(v); fillForm(); }

  /* ---------- abrir, fechar, janelas ---------- */
  function show() {
    if (ext && !ext.win.closed) { ext.win.focus(); return; }
    if (ext) ext = null;
    if (!main) { main = makeView(document, false); document.body.append(main.root); }
    main.root.hidden = false; renderText(main); applyStyle(main); syncBar();
    if (playing) schedule();
  }
  function close() {
    pause();
    if (ext) closeExt();
    if (main) {
      if (document.fullscreenElement === main.root) document.exitFullscreen().catch(() => {});
      main.root.hidden = true;
    }
  }
  const isOpen = () => !!((main && !main.root.hidden) || (ext && !ext.win.closed));

  async function popOut(sep) {
    let w = null, pip = false;
    if (!sep && 'documentPictureInPicture' in window && !window.documentPictureInPicture.window) {
      try { w = await window.documentPictureInPicture.requestWindow({ width: 640, height: 300 }); pip = true; } catch (e) { w = null; }
    }
    if (!w) {
      w = window.open('', 'kastel-teleprompter', 'popup,width=900,height=520');
      if (!w) { toast(t('O navegador bloqueou a janela. Libere pop-ups para este site e tente de novo.')); return; }
    }
    if (ext && ext.win !== w) closeExt();
    const d = w.document;
    d.title = 'Kastel Teleprompter';
    d.documentElement.style.cssText = 'height:100%;background:#0b0c0e;color-scheme:dark';
    d.body.style.cssText = 'margin:0;height:100%;overflow:hidden';
    d.body.textContent = '';
    const s = d.createElement('style'); s.textContent = CSS; d.head.append(s);
    ext = makeView(d, true); ext.pip = pip;
    d.body.append(ext.root);
    w.addEventListener('pagehide', () => { if (ext && ext.win === w) { ext = null; show(); } });
    if (main) main.root.hidden = true;
    renderText(ext); applyStyle(ext); syncBar();
    if (playing) schedule();
    w.focus(); ext.vp.focus();
  }
  // Fecha a janela externa sem reabrir o painel (o pagehide só reabre quando a pessoa fecha a janela por conta própria).
  function closeExt() { if (!ext) return; const w = ext.win; ext = null; try { w.close(); } catch (e) {} }
  function dock() { closeExt(); show(); }
  function fullscreen(v) {
    const d = v.doc;
    if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
    else if (v.root.requestFullscreen) v.root.requestFullscreen().catch(() => toast(t('Tela cheia indisponível aqui.')));
  }

  function recGo() {
    if (isRec()) { stopRec(); return; }
    if (!text.trim()) { openEditor(); toast(t('Cole o texto do roteiro antes de gravar.')); return; }
    if (!isOpen()) show();
    armed = true; p = 0; paint();
    Promise.resolve(startRec()).finally(() => { armed = false; syncBar(); });
  }
  function act(a, v) {
    if (a === 'play') toggle();
    else if (a === 'back') restart();
    else if (a === 'slow') speed(-1);
    else if (a === 'fast') speed(1);
    else if (a === 'fdn') font(-1);
    else if (a === 'fup') font(1);
    else if (a === 'mir') { S.mx = !S.mx; save(); for (const x of views()) applyStyle(x); fillForm(); }
    else if (a === 'fs') fullscreen(v);
    else if (a === 'out') popOut(false);
    else if (a === 'dock') dock();
    else if (a === 'edit') { if (v.isExt) window.focus(); openEditor(); }
    else if (a === 'close') close();
    else if (a === 'rec') recGo();
  }

  /* ---------- gravação ---------- */
  function onRec(state) {
    if (state === 'start') {
      if (armed || (S.sync && isOpen() && text.trim())) { p = 0; play(); }
      syncBar();
    } else if (state === 'pause') {
      if (S.sync && playing) { pauseByRec = true; pause(); }
    } else if (state === 'resume') {
      if (pauseByRec) { pauseByRec = false; play(); }
    } else if (state === 'stop') {
      clearTimeout(endTimer); pauseByRec = false;
      if (S.sync && playing) pause();
      syncBar();
    }
  }

  /* ---------- teclado ---------- */
  // Devolve true quando a tecla foi do teleprompter.
  function onKey(e, modalOpen) {
    const tg = e.target;
    if (tg && tg.closest && tg.closest('input,textarea,select,[contenteditable]')) return false;
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyT') { e.preventDefault(); isOpen() ? close() : show(); return true; }
    if (!isOpen() || modalOpen || e.altKey || e.ctrlKey || e.metaKey) return false;
    const c = e.code, k = e.key;
    if (c === 'Space') { e.preventDefault(); toggle(); return true; }
    if (c === 'Home') { e.preventDefault(); restart(); return true; }
    if (k === '+' || c === 'NumpadAdd' || c === 'Equal') { e.preventDefault(); speed(1); return true; }
    if (k === '-' || c === 'NumpadSubtract' || c === 'Minus') { e.preventDefault(); speed(-1); return true; }
    if (c === 'Escape' && tg && tg.ownerDocument !== document) { e.preventDefault(); close(); return true; }
    return false;
  }

  /* ---------- editor (modal do estúdio) ---------- */
  const $ = s => document.getElementById(s);
  const md = $('mdTp');
  function fillForm() {
    if (!md) return;
    $('tpMode').value = S.mode; $('tpWpm').value = S.wpm; $('tpWpmL').textContent = S.wpm; $('tpDur').value = S.dur;
    $('tpSize').value = S.size; $('tpSizeL').textContent = S.size; $('tpLh').value = S.lh; $('tpLhL').textContent = S.lh.toFixed(1);
    $('tpWidth').value = S.width; $('tpWidthL').textContent = S.width; $('tpLine').value = S.line; $('tpLineL').textContent = S.line;
    $('tpFont').value = S.font; $('tpAlign').value = S.align;
    $('tpHl').checked = S.hl; $('tpMx').checked = S.mx; $('tpMy').checked = S.my; $('tpSync').checked = S.sync; $('tpStop').checked = S.stopEnd; $('tpRem').checked = S.rem;
    $('tpWpmF').hidden = S.mode !== 'wpm'; $('tpDurF').hidden = S.mode !== 'dur';
    summary();
  }
  function summary() {
    if (!md) return;
    const n = words();
    $('tpSum').textContent = n ? t('{w} palavras · cerca de {d}', { w: n, d: fmt(total()) }) : '';
  }
  function openEditor() { if (!md) return; fillForm(); $('tpText').value = text; $('tpText').placeholder = t('Cole aqui o texto que você vai ler…'); md.classList.add('on'); setTimeout(() => $('tpText').focus(), 30); }
  if (md) {
    const num = (id, k, isFloat) => $(id).addEventListener('input', e => {
      const lim = LIM[k], v = isFloat ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
      if (!Number.isFinite(v)) return;
      S[k] = Math.min(lim[1], Math.max(lim[0], v)); save(); fillForm(); for (const x of views()) applyStyle(x); syncBar();
    });
    num('tpWpm', 'wpm'); num('tpSize', 'size'); num('tpLh', 'lh', true); num('tpWidth', 'width'); num('tpLine', 'line');
    $('tpDur').addEventListener('change', e => { const v = parseInt(e.target.value, 10); if (Number.isFinite(v)) S.dur = Math.min(3600, Math.max(10, v)); save(); fillForm(); syncBar(); });
    $('tpMode').addEventListener('change', e => { S.mode = e.target.value === 'dur' ? 'dur' : 'wpm'; save(); fillForm(); syncBar(); });
    $('tpFont').addEventListener('change', e => { if (e.target.value in FONTS) S.font = e.target.value; save(); for (const x of views()) applyStyle(x); });
    $('tpAlign').addEventListener('change', e => { S.align = e.target.value === 'center' ? 'center' : 'left'; save(); for (const x of views()) applyStyle(x); });
    const ck = (id, k) => $(id).addEventListener('change', e => { S[k] = e.target.checked; save(); for (const x of views()) applyStyle(x); });
    ck('tpHl', 'hl'); ck('tpMx', 'mx'); ck('tpMy', 'my'); ck('tpSync', 'sync'); ck('tpStop', 'stopEnd'); ck('tpRem', 'rem');
    $('tpText').addEventListener('input', e => { text = e.target.value.slice(0, 200000); save(); summary(); for (const v of views()) { renderText(v); layout(v); } syncBar(); });
    const fi = $('tpFile');
    $('tpOpenF').onclick = () => fi.click();
    fi.onchange = async () => {
      const f = fi.files && fi.files[0]; fi.value = '';
      if (!f) return;
      if (f.size > 2e6) { toast(t('Arquivo grande demais para o teleprompter (máximo 2 MB).')); return; }
      text = (await f.text()).replace(/\r\n?/g, '\n').slice(0, 200000);
      $('tpText').value = text; save(); summary(); refreshAll();
    };
    $('tpSaveF').onclick = () => { if (text.trim()) saveBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'teleprompter.txt'); };
    $('tpClear').onclick = () => { text = ''; $('tpText').value = ''; p = 0; save(); summary(); pause(); refreshAll(); };
    $('tpShow').onclick = () => { md.classList.remove('on'); show(); };
    $('tpSep').onclick = () => { md.classList.remove('on'); popOut(true); };
    $('tpRecGo').onclick = () => { md.classList.remove('on'); recGo(); };
  }

  return { show, close, toggle: () => (isOpen() ? close() : show()), isOpen, onRec, onKey, openEditor, sync: syncBar,
    _state: () => ({ p, playing, S: { ...S }, text, total: total(), words: words(), ext: !!ext, main: !!(main && !main.root.hidden) }) };
}

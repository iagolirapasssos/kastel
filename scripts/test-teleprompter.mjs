// Testes do teleprompter (src/teleprompter.js) em jsdom: npm run test:teleprompter
// O jsdom não calcula layout, então alturas são simuladas; câmera, janela flutuante real e tela cheia precisam de navegador.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const html = fs.readFileSync(root + '/studio.html', 'utf8');
const mdHtml = html.slice(html.indexOf('<div class="md" id="mdTp">'), html.indexOf('<div class="cd" id="cd">'));

function makeDom() {
  const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>${mdHtml}</body></html>`, { url: 'https://kastel.web.app/studio', pretendToBeVisual: true });
  const w = dom.window;
  fakeLayout(w);
  return dom;
}
function fakeLayout(w) {
  w.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} };
  Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return this.classList.contains('tpvp') ? 300 : 0; } });
  // scrollHeight of the text = paddings + 1 line per 40 chars at the chosen line height.
  Object.defineProperty(w.HTMLElement.prototype, 'scrollHeight', { configurable: true, get() {
    if (!this.classList.contains('tptx')) return 0;
    const fs = parseFloat(this.style.fontSize) || 52, lh = parseFloat(this.style.lineHeight) || 1.5;
    const lines = Math.max(1, Math.ceil((this.textContent || '').length / 40));
    return (parseFloat(this.style.paddingTop) || 0) + (parseFloat(this.style.paddingBottom) || 0) + lines * fs * lh;
  } });
  w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 10, top: 20, width: 700, height: 330, right: 710, bottom: 350 }; };
  w.HTMLElement.prototype.setPointerCapture = function () {};
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
}

const dom = makeDom();
const w = dom.window;
// Globals the module touches.
globalThis.window = w; globalThis.document = w.document; globalThis.localStorage = w.localStorage;

const { initTeleprompter } = await import(root + '/src/teleprompter.js');

const log = { toast: [], saved: [], start: 0, stop: 0 };
let REC = false;
const t = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s;
const TP = initTeleprompter({
  t, toast: m => log.toast.push(m), saveBlob: (b, n) => log.saved.push(n),
  isRec: () => REC, startRec: async () => { log.start++; REC = true; TP.onRec('start'); }, stopRec: () => { log.stop++; REC = false; TP.onRec('stop'); }
});
const $ = id => w.document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const key = (code, extra = {}, target = w.document.body) => { const e = new w.KeyboardEvent('keydown', { code, key: extra.key || code, bubbles: true, cancelable: true, ...extra }); target.dispatchEvent(e); return e; };
// The studio's own onKey forwards to TP.onKey; emulate that.
w.document.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input,textarea,select')) return; if (TP.onKey(e, !!w.document.querySelector('.md.on'))) return; if (e.code === 'Escape' && TP.isOpen()) TP.close(); });

let n = 0; const ok = m => console.log(`ok ${++n} - ${m}`);

// 1. Opens empty, with the hint, and the editor shows.
TP.show();
const panel = w.document.querySelector('.tpw');
assert.ok(panel && !panel.hidden); assert.ok(panel.hasAttribute('data-raw'));
assert.match(panel.querySelector('.tptx').textContent, /lápis/);
ok('panel opens with an empty-state hint');
panel.querySelector('[data-a=play]').click();
assert.ok($('mdTp').classList.contains('on'), 'play without text opens the editor');
ok('play without text opens the editor');

// 2. Typing text: render, words, cues, no HTML injection.
const script = 'Olá, pessoal! [PAUSA] Hoje vamos aprender a gravar com o Kastel. <img src=x onerror=alert(1)> ' + 'palavra '.repeat(130);
$('tpText').value = script; $('tpText').dispatchEvent(new w.Event('input'));
const st0 = TP._state();
assert.equal(st0.words, 143, 'cue words are not counted');
const tx = panel.querySelector('.tptx');
assert.equal(tx.querySelectorAll('.cue').length, 1); assert.equal(tx.querySelector('.cue').textContent, '[PAUSA]');
assert.equal(tx.querySelector('img'), null, 'no HTML is created from the text');
assert.match($('tpSum').textContent, /143 palavras · cerca de 1:01/);
ok('text renders with [cues] in red, no HTML injection, word count and estimate');

// 3. Text is not stored unless "remember" is checked; settings are.
assert.equal(w.localStorage.getItem('kastel.tp.text'), null);
$('tpRem').checked = true; $('tpRem').dispatchEvent(new w.Event('change')); $('tpText').dispatchEvent(new w.Event('input'));
assert.equal(w.localStorage.getItem('kastel.tp.text'), script.slice(0, 200000));
$('tpRem').checked = false; $('tpRem').dispatchEvent(new w.Event('change'));
assert.equal(w.localStorage.getItem('kastel.tp.text'), null);
ok('script text is kept in the browser only with "remember" checked');

// 4. Scrolling by time (wpm), pause/resume with Space, speed with +/-, Home restarts.
$('mdTp').classList.remove('on');
key('Space');
assert.equal(TP._state().playing, true);
await sleep(600);
let s1 = TP._state();
const expected = 0.6 / s1.total;
assert.ok(s1.p > expected * 0.6 && s1.p < expected * 1.6, `progress ${s1.p} vs ${expected}`);
const tr = parseFloat(/translateY\((-?[\d.]+)px\)/.exec(tx.style.transform)[1]);
assert.ok(tr < 0, 'text moves up');
key('Space'); assert.equal(TP._state().playing, false);
const pPaused = TP._state().p; await sleep(250); assert.equal(TP._state().p, pPaused, 'stays still when paused');
const wpm0 = TP._state().S.wpm; key('Equal', { key: '+' }); assert.equal(TP._state().S.wpm, wpm0 + 10); key('Minus', { key: '-' }); key('Minus', { key: '-' }); assert.equal(TP._state().S.wpm, wpm0 - 10);
assert.match(panel.querySelector('.sp').textContent, /130 ppm/);
key('Home'); assert.equal(TP._state().p, 0);
ok('scrolls in time, Space pauses/resumes, + and − change speed, Home restarts');

// 5. Keys typed in the editor do not control the teleprompter.
$('tpText').focus(); key('Space', {}, $('tpText')); assert.equal(TP._state().playing, false);
ok('typing Space in the editor does not start scrolling');

// 6. Duration mode, like TelePrompter Pro: the whole text takes the chosen seconds.
$('tpMode').value = 'dur'; $('tpMode').dispatchEvent(new w.Event('change'));
$('tpDur').value = '2'; $('tpDur').dispatchEvent(new w.Event('change'));
assert.equal(TP._state().S.dur, 10, 'duration is clamped to 10 s minimum');
$('tpDur').value = '12'; $('tpDur').dispatchEvent(new w.Event('change'));
assert.equal(TP._state().total, 12);
assert.ok($('tpWpmF').hidden && !$('tpDurF').hidden);
ok('duration mode sets the total time and the form switches fields');

// 7. Recording sync: starts from the top with the recording, pauses and resumes with it, stops with it.
TP._state(); key('Home');
for (let i = 0; i < 20; i++) key('Space'), key('Space'); // toggles stay balanced
await sleep(50);
REC = true; TP.onRec('start');
assert.equal(TP._state().playing, true); assert.ok(TP._state().p < 0.02);
await sleep(200);
TP.onRec('pause'); assert.equal(TP._state().playing, false);
TP.onRec('resume'); assert.equal(TP._state().playing, true);
TP.onRec('stop'); REC = false; assert.equal(TP._state().playing, false);
ok('scroll follows recording start, pause, resume and stop');

// 8. "Record with teleprompter" calls the studio's record, and the teleprompter starts from the top.
key('Home'); TP.onRec('stop');
panel.querySelector('[data-a=rec]').click();
await sleep(20);
assert.equal(log.start, 1); assert.equal(REC, true); assert.equal(TP._state().playing, true);
assert.equal(panel.querySelector('[data-a=rec]').classList.contains('on'), true);
panel.querySelector('[data-a=rec]').click(); assert.equal(log.stop, 1); assert.equal(REC, false);
ok('"Record with teleprompter" starts the recording and the scroll together; pressing again stops');

// 9. Stop recording when the text ends (option).
$('tpStop').checked = true; $('tpStop').dispatchEvent(new w.Event('change'));
$('tpDur').value = '10'; $('tpDur').dispatchEvent(new w.Event('change'));
REC = true; TP.onRec('start');
// jump close to the end with the wheel
const vp = panel.querySelector('.tpvp');
vp.dispatchEvent(new w.WheelEvent('wheel', { deltaY: 100000, bubbles: true, cancelable: true }));
await sleep(150);
assert.equal(TP._state().p, 1); assert.equal(TP._state().playing, false);
assert.ok(log.toast.some(m => /a gravação para em 2 segundos/.test(m)));
await sleep(2100);
assert.equal(log.stop, 2, 'recording stopped after the text ended'); assert.equal(REC, false);
$('tpStop').checked = false; $('tpStop').dispatchEvent(new w.Event('change'));
ok('optional stop-recording-at-end works (2 s after the last line)');

// 10. Mirror, highlight, font size buttons.
panel.querySelector('[data-a=mir]').click();
assert.ok(panel.querySelector('.tpst').classList.contains('mx')); assert.equal($('tpMx').checked, true);
panel.querySelector('[data-a=mir]').click(); assert.ok(!panel.querySelector('.tpst').classList.contains('mx'));
const f0 = TP._state().S.size; panel.querySelector('[data-a=fup]').click(); assert.equal(TP._state().S.size, f0 + 4); assert.equal(tx.style.fontSize, (f0 + 4) + 'px');
$('tpHl').checked = false; $('tpHl').dispatchEvent(new w.Event('change')); assert.ok(panel.querySelector('.tpln').classList.contains('off'));
ok('mirror, reading-line highlight and font size apply to the panel');

// 11. Click on the text pauses/plays; drag moves the position.
key('Home');
vp.dispatchEvent(new w.MouseEvent('pointerdown', { button: 0, clientY: 100, bubbles: true }));
vp.dispatchEvent(new w.MouseEvent('pointerup', { button: 0, clientY: 100, bubbles: true }));
assert.equal(TP._state().playing, true);
vp.dispatchEvent(new w.MouseEvent('pointerdown', { button: 0, clientY: 100, bubbles: true }));
vp.dispatchEvent(new w.MouseEvent('pointerup', { button: 0, clientY: 100, bubbles: true }));
assert.equal(TP._state().playing, false);
key('Home');
vp.dispatchEvent(new w.MouseEvent('pointerdown', { button: 0, clientY: 300, bubbles: true }));
vp.dispatchEvent(new w.MouseEvent('pointermove', { button: 0, clientY: 200, bubbles: true }));
vp.dispatchEvent(new w.MouseEvent('pointerup', { button: 0, clientY: 200, bubbles: true }));
assert.ok(TP._state().p > 0 && TP._state().playing === false, 'drag moved without toggling');
ok('click on the text toggles; dragging adjusts the position');

// 12. Separate window: built in the other document, studio panel hides; closing the window brings the panel back.
const popDom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', { url: 'about:blank', pretendToBeVisual: true });
fakeLayout(popDom.window);
let opened = 0;
w.open = () => { opened++; return popDom.window; };
w.focus = () => {}; popDom.window.focus = () => {}; popDom.window.close = () => { popDom.window.dispatchEvent(new popDom.window.Event('pagehide')); };
$('tpSep').click();
await sleep(20);
assert.equal(opened, 1);
const extPanel = popDom.window.document.querySelector('.tpw.ext');
assert.ok(extPanel, 'panel built in the other window');
assert.ok(popDom.window.document.querySelector('style').textContent.includes('.tpw'), 'styles copied');
assert.ok(panel.hidden, 'studio panel hidden while the other window is open');
assert.equal(extPanel.querySelector('.tptx .cue').textContent, '[PAUSA]');
// Space inside the other window
const ke = new popDom.window.KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
popDom.window.document.body.dispatchEvent(ke);
assert.equal(TP._state().playing, true);
await sleep(200);
assert.notEqual(extPanel.querySelector('.tptx').style.transform, '', 'text moves in the other window');
// person closes the window → panel comes back in the studio
popDom.window.dispatchEvent(new popDom.window.Event('pagehide'));
assert.ok(!panel.hidden, 'panel back in the studio'); assert.equal(TP._state().ext, false);
ok('separate window works, Space works there, closing it returns the panel to the studio');

// 13. Dock button and Esc in the other window.
$('tpSep').click(); await sleep(10);
popDom.window.document.querySelector('[data-a=dock]').click();
assert.ok(!panel.hidden && TP._state().ext === false);
$('tpSep').click(); await sleep(10);
popDom.window.document.body.dispatchEvent(new popDom.window.KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
assert.equal(TP.isOpen(), false, 'Esc in the other window closes the teleprompter'); assert.ok(panel.hidden);
ok('dock button and Esc in the separate window');

// 14. Blocked pop-up shows a message.
w.open = () => null; $('tpSep').click(); await sleep(10);
assert.ok(log.toast.some(m => /bloqueou a janela/.test(m)));
ok('blocked pop-up gives a clear message');

// 15. Alt+T toggles; Esc closes; modal open blocks Space.
key('KeyT', { altKey: true, key: 't' }); assert.equal(TP.isOpen(), true);
$('mdTp').classList.add('on'); TP.onRec('stop'); key('Space'); assert.equal(TP._state().playing, false, 'Space ignored while a dialog is open'); $('mdTp').classList.remove('on');
key('Escape'); assert.equal(TP.isOpen(), false);
key('KeyT', { altKey: true, key: 't' }); assert.equal(TP.isOpen(), true);
key('KeyT', { altKey: true, key: 't' }); assert.equal(TP.isOpen(), false);
ok('Alt+T opens/closes, Esc closes, Space ignored while a dialog is open');

// 16. Save .txt and open .txt.
$('tpSaveF').click(); assert.deepEqual(log.saved, ['teleprompter.txt']);
const file = new File(['Linha 1\r\nLinha 2 [OLHAR A CÂMERA]'], 'roteiro.txt', { type: 'text/plain' });
Object.defineProperty($('tpFile'), 'files', { configurable: true, get: () => [file] });
$('tpFile').dispatchEvent(new w.Event('change')); await sleep(50);
assert.equal(TP._state().text, 'Linha 1\nLinha 2 [OLHAR A CÂMERA]');
assert.equal($('tpText').value, 'Linha 1\nLinha 2 [OLHAR A CÂMERA]');
ok('save and open .txt');

// 17. Settings survive a reload; bad stored values are clamped.
const saved = JSON.parse(w.localStorage.getItem('kastel.tp'));
assert.equal(saved.mode, 'dur'); assert.equal(saved.size, f0 + 4);
w.localStorage.setItem('kastel.tp', JSON.stringify({ size: 9999, wpm: 'x', font: '<script>', mode: 'evil', pos: { x: 'a' }, mx: 1 }));
const TP2 = initTeleprompter({ t, toast() {}, saveBlob() {}, isRec: () => false, startRec() {}, stopRec() {} });
const s2 = TP2._state().S;
assert.equal(s2.size, 120); assert.equal(s2.wpm, 140); assert.equal(s2.font, 'sans'); assert.equal(s2.mode, 'wpm'); assert.equal(s2.pos, null); assert.equal(s2.mx, true);
ok('settings persist; invalid stored values fall back to safe ones');

console.log(`\n${n} tests passed`);
process.exit(0);

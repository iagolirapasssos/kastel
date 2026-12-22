// Tests for the "Get the app" menu (src/desktop.js) in jsdom: npm run test:menu
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><head></head><body><header><span id="dlApp"></span></header></body></html>', { url: 'https://kastel.web.app/home' });
const w = dom.window;
globalThis.window = w; globalThis.document = w.document; globalThis.localStorage = w.localStorage;
let plat = 'Win32';
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get platform() { return plat; }, userAgent: 'Mozilla/5.0' } });
const { mountDesktopMenu, myOS } = await import('../src/desktop.js');
let n = 0; const ok = m => console.log(`ok ${++n} - ${m}`);

assert.equal(myOS(), 'win'); plat = 'MacIntel'; assert.equal(myOS(), 'mac'); plat = 'Linux x86_64'; assert.equal(myOS(), 'linux');
plat = 'iPhone'; assert.equal(myOS(), ''); plat = 'Win32';
ok('detects Windows, macOS, Linux and phones');

const box = mountDesktopMenu(document.getElementById('dlApp'));
const m = box.querySelector('.dlm'), b = box.querySelector('button');
const as = [...m.querySelectorAll('a')];
assert.equal(as.length, 6);
assert.equal(as[0].href, 'https://github.com/iagolirapasssos/kastel-desktop/releases/latest/download/Kastel-Windows-Setup.exe');
assert.ok(as[0].classList.contains('me') && !as[1].classList.contains('me'));
assert.ok(as.every(a => a.target === '_blank' && a.rel.includes('noopener')));
assert.equal(as[5].href, 'https://github.com/iagolirapasssos/kastel-desktop/releases/latest');
assert.equal(m.textContent.includes('✓') || /[\u{1F300}-\u{1FAFF}]/u.test(m.textContent), false, 'no emojis');
ok('lists the five downloads (Windows first on Windows) and the releases page, in new tabs, no emojis');

b.click(); assert.ok(m.classList.contains('on')); assert.equal(b.getAttribute('aria-expanded'), 'true'); assert.equal(document.activeElement, as[0]);
as[0].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); assert.equal(document.activeElement, as[1]);
as[1].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); assert.equal(document.activeElement, as[0]);
as[0].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert.ok(!m.classList.contains('on')); assert.equal(document.activeElement, b);
b.click(); document.body.click(); assert.ok(!m.classList.contains('on'));
ok('opens, moves with arrows, closes with Esc and with a click outside');

document.body.innerHTML = '<span id="x"></span>'; w.kastelDesktop = { version: '1.0.0' };
assert.equal(mountDesktopMenu(document.getElementById('x')), null); assert.equal(document.querySelector('.dlm'), null);
ok('hidden inside the desktop app');
console.log(`\n${n} tests passed`);

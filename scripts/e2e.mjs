// End-to-end test in a real browser (Chromium via Playwright), used by GitHub Actions:
//   npm run build && npx vite preview --port 4173 &   then   KASTEL_URL=http://localhost:4173/ node scripts/e2e.mjs
// Checks: the pages open with no sign-in and no console errors or CSP violations, the studio starts,
// a room opens and a second browser watches it through PeerJS with end-to-end encryption, and the teleprompter works.
import { chromium } from 'playwright';

const BASE = process.env.KASTEL_URL || 'http://localhost:4173/';
const errors = [];
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ locale: 'pt-BR' });
await ctx.addInitScript(() => { try { localStorage.setItem('kastel.lang', 'pt'); } catch (e) {} });
const watch = (page, name) => {
  page.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR_|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
};
let n = 0; const ok = m => console.log(`ok ${++n} - ${m}`);
const fail = m => { console.error('FAIL:', m); console.error(errors.join('\n')); process.exit(1); };

// 1. Landing page -> Home -> Studio, with no sign-in.
const page = await ctx.newPage(); watch(page, 'index');
await page.goto(BASE);
await page.getByRole('link', { name: 'Open Kastel' }).click();
await page.waitForURL(/home/);
if (!(await page.locator('#hello').textContent()).match(/!$/)) fail('home greeting');
if (await page.locator('#gIn, #out').count()) fail('sign-in or sign-out still on the page');
ok('landing page opens the Home with no sign-in');
await page.locator('a.tile.main').click();
await page.waitForURL(/studio/);
await page.waitForFunction(() => document.documentElement.classList.contains('authed') && +document.getElementById('stFps').textContent > 0, null, { timeout: 20000 });
ok('studio starts and the compositor runs');

// 2. Teleprompter.
await page.locator('#bTp').click();
await page.locator('#tpText').fill('Good morning, everyone. [PAUSE] ' + 'This is a test of the Kastel teleprompter. '.repeat(30));
await page.locator('#tpShow').click();
await page.locator('.tpw [data-a=play]').click();
await page.waitForTimeout(1500);
const tr = await page.locator('.tpw .tptx').evaluate(e => e.style.transform);
if (!/translateY\(-[1-9]/.test(tr)) fail('teleprompter did not scroll: ' + tr);
await page.keyboard.press('Escape');
ok('teleprompter scrolls in the studio');

// 3. Room: open in the studio, watch in a second browser.
await page.locator('#bLive').click();
await page.locator('#rOpen').click();
await page.waitForFunction(() => /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(document.getElementById('rCode').textContent), null, { timeout: 30000 }).catch(() => fail('room did not open'));
const code = (await page.locator('#rCode').textContent()).trim();
ok('room opened with code ' + code.replace(/[A-Z0-9]/g, '#'));
const ctx2 = await browser.newContext({ locale: 'pt-BR' });
await ctx2.addInitScript(() => { try { localStorage.setItem('kastel.lang', 'pt'); } catch (e) {} });
const viewer = await ctx2.newPage(); watch(viewer, 'watch');
await viewer.goto(new URL('watch#' + code, BASE).href);
await viewer.waitForFunction(() => document.getElementById('st').textContent === 'Live', null, { timeout: 45000 }).catch(async () => fail('viewer state: ' + await viewer.locator('#st').textContent() + ' / ' + await viewer.locator('#err').textContent()));
await viewer.waitForFunction(() => { const v = document.getElementById('vid'); return v.videoWidth > 0 && v.currentTime > 0.5; }, null, { timeout: 20000 }).catch(() => fail('no video frames'));
const sec = await viewer.locator('#sec').textContent();
const size = await viewer.locator('#vid').evaluate(v => v.videoWidth + 'x' + v.videoHeight);
ok(`viewer sees the program (${size}), ${sec}`);
await page.waitForFunction(() => /1/.test(document.getElementById('rCount').textContent), null, { timeout: 15000 }).catch(() => fail('host count'));
ok('studio shows 1 person watching');
// The code never goes to the signalling server: it is not in the viewer's address bar either.
if (viewer.url().includes(code)) fail('code left in the address bar');
ok('room code removed from the address bar');

// 4. Wrong code.
const v2 = await ctx2.newPage(); watch(v2, 'watch2');
await v2.goto(new URL('watch', BASE).href);
await v2.locator('#code').fill('AAAA-BBBB-CCCC');
await v2.locator('#go').click();
await v2.waitForFunction(() => /Room not found/.test(document.getElementById('err').textContent), null, { timeout: 30000 }).catch(async () => fail('wrong code: ' + await v2.locator('#err').textContent()));
ok('unknown code says the room was not found');

// 5. Close the room: the viewer sees it ended.
await page.locator('#rClose').click();
await viewer.waitForFunction(() => /ended|failed|unstable/i.test(document.getElementById('st').textContent), null, { timeout: 20000 }).catch(async () => fail('viewer after close: ' + await viewer.locator('#st').textContent()));
ok('closing the room ends it for the viewer');

// 6. Legal pages and anti-framing.
const H1 = { privacy: ['Privacy Policy', 'Política de Privacidade'], terms: ['Terms of Use', 'Termos de Uso'] };
for (const p of ['privacy', 'terms']) {
  const lp = await ctx.newPage(); watch(lp, p); await lp.goto(new URL(p, BASE).href);
  if ((await lp.locator('article').count()) !== 1 || (await lp.locator('h1').textContent()) !== H1[p][0]) fail(p + ' in English');
  await lp.evaluate(() => localStorage.setItem('kastel.lang', 'pt')); await lp.reload();
  if ((await lp.locator('h1').textContent()) !== H1[p][1]) fail(p + ' in Portuguese');
  await lp.evaluate(() => localStorage.removeItem('kastel.lang')); await lp.close();
}
ok('privacy and terms pages open, one language at a time');

const real = errors.filter(e => !/peer-unavailable|Could not connect to peer|Lost connection to server/i.test(e));
if (real.length) fail('console errors:\n' + real.join('\n'));
ok('no console errors or CSP violations');
await browser.close();
console.log(`\n${n} end-to-end checks passed`);

import './guard.js';
import './fonts.js';
import './base.css';
import { mountPlatforms } from './platforms.js';
import { startI18n, t, LOCALE } from './i18n.js';
import { stats, clearStats } from './stats.js';
import { decryptFile } from './crypto.js';
import { header, saveBlob } from './ui.js';
import { mountDesktopMenu } from './desktop.js';
import { vaultWipe } from './vault.js';

startI18n();
header();
mountDesktopMenu(document.getElementById('dlApp'));
const $ = id => document.getElementById(id);
const num = n => (n || 0).toLocaleString(LOCALE);
const h = new Date().getHours();
$('when').textContent = new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const greet = h < 5 ? t('Good evening') : h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
$('hello').textContent = greet + '!';
function showStats() {
  const d = stats();
  $('sRecs').textContent = num(d.recs);
  $('sHours').textContent = (d.recSec / 3600).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
  $('sLives').textContent = num(d.lives + d.yt);
}
showStats();

/* dicas */
const TIPS = [
  'Use Alt+R to start and stop recording, even with the mini controls open.',
  'In the studio, “Add source” → Camera lets you pick which camera to use. Repeat to put several in the same scene.',
  'Open a music folder in the Audio tab: the volume ducks automatically when you speak into the mic.',
  'The “Slides from a folder” source advances images by itself, with a fade between them.',
  'Camera with a green screen? Turn on chroma key in the camera\'s properties.',
  'Long recording? Tick “Save straight to disk” in the Output tab so you don\'t depend on memory.',
  '.kastel files are encrypted with Argon2id and AES-256. Without the password nobody can open them, not even you.',
  'Press Z and drag to zoom into an area while recording. Esc goes back.'
];
let ti = Math.floor(Math.random() * TIPS.length);
const showTip = () => { $('tip').textContent = t(TIPS[ti % TIPS.length]); };
showTip(); $('nextTip').onclick = () => { ti++; showTip(); };

/* abrir .kastel */
let url = null, plain = null, name = 'kastel';
$('dFile').onchange = () => { const f = $('dFile').files[0]; $('dName').textContent = f ? f.name : t('Choose a .kastel file'); };
$('dGo').onclick = async () => {
  const f = $('dFile').files[0], pw = $('dPw').value;
  $('dErr').textContent = '';
  if (!f) { $('dErr').textContent = t('Choose a .kastel file.'); return; }
  if (!pw) { $('dErr').textContent = t('Type the password.'); return; }
  $('dGo').disabled = true; $('dSt').textContent = t('Decrypting…');
  try {
    plain = await decryptFile(f, pw, p => { $('dSt').textContent = t('Decrypting… {p}%', { p: Math.round(p * 100) }); });
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(plain); $('dVid').src = url; $('dOut').hidden = false;
    name = f.name.replace(/\.kastel$/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-') || 'kastel';
    $('dSt').textContent = t('Done.'); $('dPw').value = '';
  } catch (e) { $('dErr').textContent = t(e.message); $('dSt').textContent = ''; }
  $('dGo').disabled = false;
};
$('dDl').onclick = () => { if (plain) saveBlob(plain, name + (/mp4/.test(plain.type) ? '.mp4' : '.webm')); };

/* erase what Kastel kept in this browser */
$('wipe').onclick = async () => {
  const b = $('wipe');
  if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = t('Click again to clear'); b.classList.add('danger'); setTimeout(() => { if (b.dataset.arm) { delete b.dataset.arm; b.textContent = t('Clear Kastel data in this browser'); b.classList.remove('danger'); } }, 5000); return; }
  b.disabled = true; $('meErr').textContent = '';
  try {
    await vaultWipe(); clearStats();
    for (const k of Object.keys(localStorage)) if (k.startsWith('kastel.')) localStorage.removeItem(k);
    delete b.dataset.arm; b.classList.remove('danger'); b.textContent = t('Data cleared');
    showStats();
  } catch (e) { b.disabled = false; $('meErr').textContent = t('Couldn\'t clear it right now. Try again.'); }
};
mountPlatforms();

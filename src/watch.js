import './guard.js';
import './fonts.js';
import './base.css';
import { mountPlatforms } from './platforms.js';
import { startI18n, t } from './i18n.js';
import { header, saveBlob, askPassword } from './ui.js';
import { joinRoom, normCode } from './signal.js';
import { encryptBlob } from './crypto.js';

startI18n(); header();
const $ = id => document.getElementById(id);
// The code may come in the link (#ABCD-EFGH-JK23). It is removed from the address bar right away.
const fromHash = normCode(decodeURIComponent(location.hash.slice(1)));
if (location.hash) history.replaceState(null, '', location.pathname);
if (fromHash) $('code').value = fromHash;

let room = null, stream = null, rec = null, got = null;
if (fromHash) join();

$('join').onsubmit = e => { e.preventDefault(); join(); };
async function join() {
  $('err').textContent = ''; $('go').disabled = true;
  leave();
  try {
    room = await joinRoom({
      code: $('code').value,
      onStream(ms) { stream = ms; if ($('vid').srcObject !== ms) $('vid').srcObject = ms; },
      onState(s) {
        const lbl = { connected: t('Live'), connecting: t('Connecting…'), disconnected: t('Unstable connection'), failed: t('Connection failed'), closed: t('Broadcast ended'), timeout: t('No answer from the host. Is the room still open?') }[s];
        if (lbl) { $('st').textContent = lbl; $('st').className = 'pill ' + (s === 'connected' ? 'ok' : s === 'connecting' ? 'wait' : 'bad'); }
        if (s === 'failed' || s === 'closed') stopRec();
      }
    });
    $('view').hidden = false; $('join').hidden = true;
    $('sec').innerHTML = '';
    const b = document.createElement('span');
    b.className = 'badge ' + (room.e2ee ? 'ok' : 'warn');
    b.textContent = room.e2ee ? t('End-to-end encryption on') : t('WebRTC encryption (DTLS-SRTP)');
    $('sec').append(b);
  } catch (e) { $('err').textContent = t(e.message || 'Couldn\'t join.'); }
  $('go').disabled = false;
}
function leave() { stopRec(); if (room) { room.stop(); room = null; } $('vid').srcObject = null; stream = null; }
$('leave').onclick = () => { leave(); $('view').hidden = true; $('join').hidden = false; };
$('fs').onclick = () => { const s = $('stage'); (s.requestFullscreen ? s.requestFullscreen() : Promise.reject()).catch(() => {}); };

/* record what you're watching (kept only in memory until you download it) */
// WebM copes with the resolution changes WebRTC makes during the broadcast.
const MIMES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
let tick = 0;
$('rec').onclick = () => { if (rec) { stopRec(); return; } startRec(); };
function startRec() {
  if (!stream || !stream.getTracks().length) { $('err').textContent = t('There\'s no video to record yet.'); return; }
  const mime = MIMES.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  const parts = [], mr = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
  const t0 = performance.now();
  mr.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  mr.onstop = () => { got = new Blob(parts, { type: (mr.mimeType || 'video/webm').split(';')[0] }); $('got').hidden = false; $('gotTxt').textContent = t('Recording ready: {s} MB. Download it before leaving the page.', { s: (got.size / 1e6).toFixed(1) }); };
  mr.start(1000); rec = mr;
  $('rec').textContent = t('Stop recording'); $('recT').hidden = false;
  tick = setInterval(() => { const s = (performance.now() - t0) / 1000 | 0; $('recTime').textContent = String(s / 60 | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }, 500);
}
function stopRec() { if (!rec) return; try { rec.stop(); } catch (e) {} rec = null; clearInterval(tick); $('rec').textContent = t('Record broadcast'); $('recT').hidden = true; }
const fname = () => 'kastel-transmissao-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
$('dl').onclick = () => got && saveBlob(got, fname() + (/mp4/.test(got.type) ? '.mp4' : '.webm'));
$('dlEnc').onclick = async () => {
  if (!got) return;
  const pw = await askPassword({ title: t('Encrypted file password'), confirm: true }); if (!pw) return;
  $('gotTxt').textContent = t('Encrypting…');
  const enc = await encryptBlob(got, pw); saveBlob(enc, fname() + '.kastel');
  $('gotTxt').textContent = t('Encrypted file downloaded.');
};
$('discard').onclick = () => { got = null; $('got').hidden = true; };
window.addEventListener('beforeunload', e => { if (rec || got) { e.preventDefault(); e.returnValue = ''; } });
mountPlatforms();

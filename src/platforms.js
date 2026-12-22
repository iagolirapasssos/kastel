// Footer: "More platforms" button that opens a list of the same author's other platforms
// (source: https://profiagolira.web.app/). The links open in another tab, without sending the referring page.
import { t } from './i18n.js';

const SITE = 'https://profiagolira.web.app/';
const LIST = [
  ['ArduBlock Studio', 'https://ardublockstudio.com.br/', 'Block programming for Arduino, ESP32 and educational robotics.'],
  ['Vector 3D Pro', 'https://vector3dpro.app/', '2D/3D CAD in the browser for laser cutting and 3D printing.'],
  ['Physics Portal', 'https://physicsportal.web.app/', 'Virtual physics labs and interactive classroom simulations.'],
  ['Symbion CAS Studio', 'https://symbion.web.app/', 'Symbolic and numerical computer algebra system for physics.'],
  ['VoltCraft Studio', 'https://voltcraft.web.app/', 'Circuit and Arduino Uno simulator in the browser.'],
  ['Murale', 'https://murale.web.app/', 'Collaborative digital boards for classes and teams.'],
  ['CodeKids Brasil', 'https://codekidsbr.web.app/', '90 modular Blockly and AI-literacy lessons aligned with Brazil\'s BNCC.'],
  ['PiskelKids Studio', 'https://piskelkids.web.app/', 'Pixel art, sprite animation, color-by-number and a 3D voxel editor, offline.'],
  ['ATTM · Tênis de Mesa', 'https://attmpi.web.app/', 'Teresina table tennis association portal: tournaments, live scores and rankings.']
];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function openPlatforms() {
  const m = document.createElement('div');
  m.className = 'gate on plats'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'platT');
  m.innerHTML = `<div class="gatec wide"><div class="row"><h2 id="platT">${esc(t('More platforms'))}</h2><span class="sp"></span><button class="ib" data-x aria-label="${esc(t('Close'))}">✕</button></div>
    <p class="hint">${esc(t('Other free tools by Kastel\'s author, for education, coding and science.'))}</p>
    <ul class="platl">${LIST.map(([n, u, d]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b data-raw>${esc(n)}</b><span>${esc(t(d))}</span><small data-raw>${esc(u.replace(/^https:\/\/|\/$/g, ''))}</small></a></li>`).join('')}</ul>
    <a class="btn" href="${SITE}" target="_blank" rel="noopener noreferrer">${esc(t('See everything at profiagolira.web.app'))} ↗</a></div>`;
  const close = () => { m.remove(); document.removeEventListener('keydown', key); last && last.focus(); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const last = document.activeElement;
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-x]')) close(); });
  document.addEventListener('keydown', key);
  document.body.append(m); m.querySelector('[data-x]').focus();
}
export function mountPlatforms(where = document.querySelector('.foot')) {
  if (!where) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'lnkbtn'; b.textContent = t('More platforms');
  b.onclick = openPlatforms; where.append(b);
}

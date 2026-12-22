// Menu "Baixar app": links para o Kastel de computador (Windows, macOS e Linux), publicado nas Releases
// do repositório kastel-desktop. Os links "latest/download" sempre levam à versão mais nova.
// Dentro do próprio app de computador (window.kastelDesktop) o menu não aparece.
import { t } from './i18n.js';

const REPO = 'https://github.com/iagolirapasssos/kastel-desktop/releases';
const DL = f => `${REPO}/latest/download/${f}`;
const ITEMS = [
  ['win', 'Windows', 'Instalador (.exe)', 'Kastel-Windows-Setup.exe'],
  ['win', 'Windows', 'Sem instalar (.exe portátil)', 'Kastel-Windows-Portable.exe'],
  ['mac', 'macOS', 'Intel e Apple Silicon (.dmg)', 'Kastel-macOS.dmg'],
  ['linux', 'Linux', 'Qualquer distribuição (.AppImage)', 'Kastel-Linux.AppImage'],
  ['linux', 'Linux', 'Ubuntu, Debian e Mint (.deb)', 'Kastel-Linux.deb']
];
const ICON = {
  dl: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  win: 'M4 5.5 11 4.5v7H4zM13 4.2 20 3v8.5h-7zM4 12.5h7v7L4 18.5zM13 12.5h7V21l-7-1z',
  mac: 'M16 3c0 1.7-1.3 3.2-3 3.3-.2-1.7 1.3-3.2 3-3.3zM12.5 7.6c1 0 2-.7 3.3-.7 1 0 2.4.5 3.2 1.8-2.8 1.6-2.3 5.6.5 6.6-.6 1.6-1.9 4-3.4 4-1.2 0-1.6-.8-3.1-.8s-2 .8-3.1.8C8.3 19.3 6 15.7 6 12.6c0-3 2-4.7 3.8-4.7 1.2 0 2 .7 2.7.7z',
  linux: 'M12 3c-2 0-3 1.6-3 4 0 1.3.3 2.3-.6 3.6C7 12.6 6 14.5 6 16.5c0 .9.2 1.6.6 2.2L5 20h4.2c.8.6 1.8.9 2.8.9s2-.3 2.8-.9H19l-1.6-1.3c.4-.6.6-1.3.6-2.2 0-2-1-3.9-2.4-5.9-.9-1.3-.6-2.3-.6-3.6 0-2.4-1-4-3-4z',
  ext: 'M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'
};
const svg = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const CSS = `
.dlw{position:relative;display:inline-flex}
.dlm{position:absolute;right:0;top:calc(100% + 6px);z-index:40;min-width:300px;max-width:calc(100vw - 16px);background:var(--pn);border:1px solid var(--ln);border-radius:12px;box-shadow:0 18px 40px -14px #000b;padding:6px;display:none;flex-direction:column;gap:2px}
.dlm.on{display:flex}
.dlm a{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;text-decoration:none;color:var(--ink);font-weight:600;min-height:44px}
.dlm a:hover,.dlm a:focus-visible{background:var(--pn2);outline:none}
.dlm a span{display:flex;flex-direction:column;line-height:1.25}
.dlm a small{color:var(--mu);font-weight:500;font-size:12px}
.dlm a.me{box-shadow:inset 0 0 0 1px var(--rec2)}
.dlm a .tag{margin-left:auto;font-size:11px;font-weight:700;color:var(--rec2);white-space:nowrap}
.dlm .dli{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.dlm hr{border:0;border-top:1px solid var(--ln);margin:4px 2px}
.dlm p{margin:4px 10px 6px;font-size:12px;color:var(--mu);line-height:1.4}
`;

export function myOS() {
  const p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '').toLowerCase();
  if (/android|iphone|ipad|ipod|cros/.test(p) || /android|iphone|ipad/.test((navigator.userAgent || '').toLowerCase())) return '';
  return /win/.test(p) ? 'win' : /mac/.test(p) ? 'mac' : /linux|x11/.test(p) ? 'linux' : '';
}

// Coloca o botão "Baixar app" dentro de `where` (um elemento do cabeçalho). compact: só o ícone em telas pequenas.
export function mountDesktopMenu(where) {
  if (!where || window.kastelDesktop) return null;
  if (!document.getElementById('kastel-dl-css')) { const s = document.createElement('style'); s.id = 'kastel-dl-css'; s.textContent = CSS; document.head.append(s); }
  const os = myOS();
  const w = document.createElement('span'); w.className = 'dlw';
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'bDlApp'; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
  b.title = t('Kastel para computador: Windows, macOS e Linux');
  b.innerHTML = `${svg('dl')}<span class="lbl">${t('Baixar app')}</span>`;
  const m = document.createElement('div'); m.className = 'dlm'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', t('Baixar o Kastel para computador'));
  const order = os ? [...ITEMS.filter(i => i[0] === os), ...ITEMS.filter(i => i[0] !== os)] : ITEMS;
  let first = true;
  m.innerHTML = order.map(([k, name, what, file]) => {
    const me = k === os && first; if (me) first = false;
    return `<a role="menuitem" href="${DL(file)}" target="_blank" rel="noopener noreferrer"${me ? ' class="me"' : ''} data-raw>${svg(k, 'dli')}<span>${name}<small>${t(what)}</small></span>${me ? `<b class="tag">${t('Seu sistema')}</b>` : ''}</a>`;
  }).join('') + `<hr><a role="menuitem" href="${REPO}/latest" target="_blank" rel="noopener noreferrer" data-raw>${svg('ext', 'dli')}<span>${t('Todas as versões e instruções')}<small>GitHub</small></span></a><p data-raw>${t('O app abre o Kastel com a sua conta e precisa de internet. Na primeira vez, o Windows e o macOS podem pedir confirmação porque o app não tem certificado pago.')}</p>`;
  w.append(b, m);
  where.append(w);
  const close = (focus) => { m.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); if (focus) b.focus(); };
  const open = () => { m.classList.add('on'); b.setAttribute('aria-expanded', 'true'); const a = m.querySelector('a'); a && a.focus(); };
  b.onclick = e => { e.stopPropagation(); m.classList.contains('on') ? close() : open(); };
  m.addEventListener('click', e => { if (e.target.closest('a')) close(); });
  document.addEventListener('click', e => { if (!w.contains(e.target)) close(); });
  m.addEventListener('keydown', e => {
    const as = [...m.querySelectorAll('a')], i = as.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); as[(i + 1) % as.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); as[(i - 1 + as.length) % as.length].focus(); }
    else if (e.key === 'Tab') close();
  });
  return w;
}

// Rodapé: botão "Mais plataformas" que abre uma lista das outras plataformas do mesmo autor
// (fonte: https://profiagolira.web.app/). Os links abrem em outra aba, sem enviar a página de origem.
import { t } from './i18n.js';

const SITE = 'https://profiagolira.web.app/';
const LIST = [
  ['ArduBlock Studio', 'https://ardublockstudio.com.br/', 'Programação em blocos para Arduino, ESP32 e robótica educacional.'],
  ['Vector 3D Pro', 'https://vector3dpro.app/', 'CAD 2D/3D no navegador para corte a laser e impressão 3D.'],
  ['Physics Portal', 'https://physicsportal.web.app/', 'Laboratórios virtuais de física e simulações interativas para a sala de aula.'],
  ['Symbion CAS Studio', 'https://symbion.web.app/', 'Sistema de álgebra computacional simbólica e numérica para física.'],
  ['VoltCraft Studio', 'https://voltcraft.web.app/', 'Simulador de circuitos e de Arduino Uno no navegador.'],
  ['Murale', 'https://murale.web.app/', 'Murais digitais colaborativos para turmas e equipes.'],
  ['CodeKids Brasil', 'https://codekidsbr.web.app/', '90 aulas modulares de Blockly e letramento em IA alinhadas à BNCC.'],
  ['PiskelKids Studio', 'https://piskelkids.web.app/', 'Pixel art, animação de sprites, pintura por números e editor 3D voxel, offline.'],
  ['ATTM · Tênis de Mesa', 'https://attmpi.web.app/', 'Portal da associação de tênis de mesa de Teresina: torneios, placares ao vivo e rankings.']
];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function openPlatforms() {
  const m = document.createElement('div');
  m.className = 'gate on plats'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'platT');
  m.innerHTML = `<div class="gatec wide"><div class="row"><h2 id="platT">${esc(t('Mais plataformas'))}</h2><span class="sp"></span><button class="ib" data-x aria-label="${esc(t('Fechar'))}">✕</button></div>
    <p class="hint">${esc(t('Outras ferramentas gratuitas do mesmo autor do Kastel, para educação, programação e ciência.'))}</p>
    <ul class="platl">${LIST.map(([n, u, d]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b data-raw>${esc(n)}</b><span>${esc(t(d))}</span><small data-raw>${esc(u.replace(/^https:\/\/|\/$/g, ''))}</small></a></li>`).join('')}</ul>
    <a class="btn" href="${SITE}" target="_blank" rel="noopener noreferrer">${esc(t('Ver tudo em profiagolira.web.app'))} ↗</a></div>`;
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
  b.type = 'button'; b.className = 'lnkbtn'; b.textContent = t('Mais plataformas');
  b.onclick = openPlatforms; where.append(b);
}

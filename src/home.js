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
const greet = h < 5 ? t('Boa noite') : h < 12 ? t('Bom dia') : h < 18 ? t('Boa tarde') : t('Boa noite');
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
  'Use Alt+R para começar e parar a gravação, mesmo com os mini controles abertos.',
  'No estúdio, “Adicionar fonte” → Câmera deixa escolher qual câmera usar. Repita para colocar várias na mesma cena.',
  'Abra uma pasta de músicas na aba Áudio: o volume abaixa sozinho quando você fala no microfone.',
  'A fonte “Slides de uma pasta” passa as imagens sozinha, com esmaecer entre elas.',
  'Câmera com fundo verde? Ligue o chroma key nas propriedades da câmera.',
  'Gravação longa? Marque “Salvar direto no disco” na aba Saída para não depender da memória.',
  'Arquivos .kastel são criptografados com Argon2id e AES-256. Sem a senha, ninguém abre, nem você.',
  'Aperte Z e arraste para dar zoom numa área da tela durante a gravação. Esc volta.'
];
let ti = Math.floor(Math.random() * TIPS.length);
const showTip = () => { $('tip').textContent = t(TIPS[ti % TIPS.length]); };
showTip(); $('nextTip').onclick = () => { ti++; showTip(); };

/* abrir .kastel */
let url = null, plain = null, name = 'kastel';
$('dFile').onchange = () => { const f = $('dFile').files[0]; $('dName').textContent = f ? f.name : t('Escolher arquivo .kastel'); };
$('dGo').onclick = async () => {
  const f = $('dFile').files[0], pw = $('dPw').value;
  $('dErr').textContent = '';
  if (!f) { $('dErr').textContent = t('Escolha um arquivo .kastel.'); return; }
  if (!pw) { $('dErr').textContent = t('Digite a senha.'); return; }
  $('dGo').disabled = true; $('dSt').textContent = t('Descriptografando…');
  try {
    plain = await decryptFile(f, pw, p => { $('dSt').textContent = t('Descriptografando… {p}%', { p: Math.round(p * 100) }); });
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(plain); $('dVid').src = url; $('dOut').hidden = false;
    name = f.name.replace(/\.kastel$/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-') || 'kastel';
    $('dSt').textContent = t('Pronto.'); $('dPw').value = '';
  } catch (e) { $('dErr').textContent = t(e.message); $('dSt').textContent = ''; }
  $('dGo').disabled = false;
};
$('dDl').onclick = () => { if (plain) saveBlob(plain, name + (/mp4/.test(plain.type) ? '.mp4' : '.webm')); };

/* apagar o que o Kastel guardou neste navegador */
$('wipe').onclick = async () => {
  const b = $('wipe');
  if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = t('Clique de novo para apagar'); b.classList.add('danger'); setTimeout(() => { if (b.dataset.arm) { delete b.dataset.arm; b.textContent = t('Apagar os dados do Kastel neste navegador'); b.classList.remove('danger'); } }, 5000); return; }
  b.disabled = true; $('meErr').textContent = '';
  try {
    await vaultWipe(); clearStats();
    for (const k of Object.keys(localStorage)) if (k.startsWith('kastel.')) localStorage.removeItem(k);
    delete b.dataset.arm; b.classList.remove('danger'); b.textContent = t('Dados apagados');
    showStats();
  } catch (e) { b.disabled = false; $('meErr').textContent = t('Não foi possível apagar agora. Tente de novo.'); }
};
mountPlatforms();

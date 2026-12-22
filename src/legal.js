import './guard.js';
import './fonts.js';
import './base.css';
import { mountPlatforms } from './platforms.js';
import { startI18n, langPicker, t, LANG } from './i18n.js';

document.getElementById('lang').append(langPicker());
startI18n();
if (LANG !== 'pt') {
  const n = document.getElementById('trn');
  n.className = 'note'; n.textContent = t('Este documento está disponível apenas em português do Brasil, idioma que prevalece. Ele segue as leis brasileiras de proteção de dados e do consumidor. Use o tradutor do seu navegador se precisar.');
}
mountPlatforms();

import './guard.js';
// Página de apresentação (pública). O Kastel não tem login: os botões levam direto para a página inicial.
import './fonts.js';
import './base.css';
import { mountPlatforms } from './platforms.js';
import { startI18n, langPicker } from './i18n.js';
import { mountDesktopMenu } from './desktop.js';

document.getElementById('lang').append(langPicker());
startI18n();
mountDesktopMenu(document.getElementById('dlApp'));
mountPlatforms();

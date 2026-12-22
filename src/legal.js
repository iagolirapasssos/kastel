import './guard.js';
import './fonts.js';
import './base.css';
import { mountPlatforms } from './platforms.js';
import { startI18n, langPicker, LANG } from './i18n.js';

document.getElementById('lang').append(langPicker());
// The legal text is written out in each language (not machine-translated): keep only the chosen one,
// so section ids such as #risks stay unique.
for (const a of document.querySelectorAll('article[data-lang]')) {
  if (a.dataset.lang === LANG) a.hidden = false; else a.remove();
}
startI18n();
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
mountPlatforms();

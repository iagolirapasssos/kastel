import './guard.js';
// Landing page (public). Kastel has no sign-in: the buttons go straight to the home page.
import './fonts.js';
import './base.css';
import { mountPlatforms } from './platforms.js';
import { startI18n, langPicker } from './i18n.js';
import { mountDesktopMenu } from './desktop.js';

document.getElementById('lang').append(langPicker());
startI18n();
mountDesktopMenu(document.getElementById('dlApp'));
mountPlatforms();

// Studio fonts (SIL OFL license). The files are only downloaded when the font is used in a text.
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource-variable/montserrat/wght-italic.css';
import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource-variable/lora/wght.css';
import '@fontsource-variable/lora/wght-italic.css';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/dm-sans/wght-italic.css';
import '@fontsource-variable/sora/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import '@fontsource-variable/oswald/wght.css';
import '@fontsource-variable/caveat/wght.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/400-italic.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/800.css';
import '@fontsource/poppins/800-italic.css';
import '@fontsource/poppins/900.css';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/anton/400.css';
import '@fontsource/pacifico/400.css';
import '@fontsource/permanent-marker/400.css';

// [label, CSS family, category]
export const FONTS = [
  ['Manrope', 'Manrope', 'Sans serif'], ['Inter', 'Inter Variable', 'Sans serif'], ['Poppins', 'Poppins', 'Sans serif'],
  ['Montserrat', 'Montserrat Variable', 'Sans serif'], ['Outfit', 'Outfit Variable', 'Sans serif'], ['Sora', 'Sora Variable', 'Sans serif'],
  ['Space Grotesk', 'Space Grotesk Variable', 'Sans serif'], ['DM Sans', 'DM Sans Variable', 'Sans serif'],
  ['Bebas Neue', 'Bebas Neue', 'Display'], ['Anton', 'Anton', 'Display'], ['Oswald', 'Oswald Variable', 'Display'],
  ['Playfair Display', 'Playfair Display Variable', 'Serif'], ['Lora', 'Lora Variable', 'Serif'],
  ['Caveat', 'Caveat Variable', 'Handwriting'], ['Pacifico', 'Pacifico', 'Handwriting'], ['Permanent Marker', 'Permanent Marker', 'Handwriting'],
  ['JetBrains Mono', 'JetBrains Mono', 'Monospace'], ['Georgia', 'Georgia', 'System'], ['Arial Black', 'Arial Black', 'System'], ['Impact', 'Impact', 'System']
];
// Ready-made text styles.
export const TEXT_PRESETS = {
  title: ['Bold title', { font: 'Bebas Neue', weight: 400, upper: true, ls: 2, color: '#ffffff', bgA: 0, shadow: true, shc: '#000000', shb: 30, sw: 0, grad: false }],
  lower: ['Name strap (lower third)', { font: 'Inter Variable', weight: 700, upper: false, ls: 0, color: '#ffffff', bg: '#ff3b2f', bgA: 1, shadow: false, sw: 0, grad: false }],
  neon: ['Neon', { font: 'Pacifico', weight: 400, upper: false, ls: 0, color: '#ffffff', bgA: 0, shadow: true, shc: '#ff2bd6', shb: 60, sw: 0, grad: false }],
  outline: ['Outline', { font: 'Anton', weight: 400, upper: true, ls: 1, color: '#ffd23f', bgA: 0, shadow: false, sw: 6, sc: '#111111', grad: false }],
  grad: ['Gradient', { font: 'Outfit Variable', weight: 800, upper: false, ls: -1, color: '#ff3b2f', c2: '#ffd23f', grad: true, bgA: 0, shadow: true, shc: '#000000', shb: 20, sw: 0 }],
  caption: ['Caption', { font: 'Manrope', weight: 600, upper: false, ls: 0, color: '#ffffff', bg: '#000000', bgA: .65, shadow: false, sw: 0, grad: false }],
  hand: ['Handwritten note', { font: 'Caveat Variable', weight: 700, upper: false, ls: 0, color: '#ffd23f', bgA: 0, shadow: true, shc: '#000000', shb: 12, sw: 0, grad: false }],
  mono: ['Terminal', { font: 'JetBrains Mono', weight: 700, upper: false, ls: 0, color: '#5fd39a', bg: '#0b0c0e', bgA: .9, shadow: false, sw: 0, grad: false }]
};

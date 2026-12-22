// Languages: English (default and source language), Portuguese (Brazil) and Spanish.
// The source text in the code and HTML is English. The dictionary translates t() calls and the text of the
// HTML, including text added later (through a MutationObserver). Elements marked data-raw are left alone.
import DICT from './i18n-dict.js';

export const LANGS = { en: 'English', pt: 'Português', es: 'Español' };
export const LANG = (() => { try { const s = localStorage.getItem('kastel.lang'); if (s in LANGS) return s; } catch (e) {} return 'en'; })();
export const LOCALE = { en: 'en-US', pt: 'pt-BR', es: 'es-ES' }[LANG];
const IDX = { pt: 0, es: 1 }[LANG];

export function t(en, vars) {
  let s = en;
  if (LANG !== 'en') { const e = DICT[en]; if (e && e[IDX]) s = e[IDX]; }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}
function tr(s) {
  const k = s.trim(); if (!k) return s;
  const e = DICT[k]; return e && e[IDX] ? s.replace(k, e[IDX]) : s;
}
const ATTR = ['title', 'placeholder', 'aria-label'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE']);
function walk(n) {
  if (n.nodeType === 3) { const p = n.parentNode; if (p && (SKIP.has(p.nodeName) || p.closest && p.closest('[data-raw]'))) return; const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
  if (n.nodeType !== 1 || SKIP.has(n.nodeName) || n.hasAttribute('data-raw')) return;
  for (const a of ATTR) { const v = n.getAttribute(a); if (v) { const nv = tr(v); if (nv !== v) n.setAttribute(a, nv); } }
  for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
}
export function translateNode(n) { if (LANG !== 'en') walk(n); }
export function startI18n() {
  document.documentElement.lang = { en: 'en', pt: 'pt-BR', es: 'es' }[LANG];
  document.title = t(document.title);
  if (LANG === 'en') return;
  walk(document.body);
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v) { const nv = tr(v); if (nv !== v) m.target.setAttribute(m.attributeName, nv); } }
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ATTR });
}
export function langPicker() {
  const s = document.createElement('select');
  s.className = 'lang'; s.setAttribute('aria-label', t('Language'));
  s.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === LANG ? 'selected' : ''}>${v}</option>`).join('');
  s.onchange = () => { try { localStorage.setItem('kastel.lang', s.value); } catch (e) {} location.reload(); };
  return s;
}

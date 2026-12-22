// Interface pieces shared by the pages.
import { langPicker, t } from './i18n.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function header() {
  const l = document.getElementById('lang'); if (l) l.append(langPicker());
}
export function saveBlob(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
// Asks for a password in its own dialog (with confirmation when creating).
export function askPassword({ title, confirm }) {
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'gate on';
    m.innerHTML = `<form class="gatec"><h2>${esc(title)}</h2>
      <p class="hint">${esc(t('Use at least 10 characters. Without the password nobody can open the file, not even you: there is no recovery.'))}</p>
      <input type="password" name="a" autocomplete="new-password" placeholder="${esc(t('Password'))}" required>
      ${confirm ? `<input type="password" name="b" autocomplete="new-password" placeholder="${esc(t('Repeat the password'))}" required>` : ''}
      <p class="err" role="alert"></p><div class="row"><button class="go" type="submit">${esc(t('Continue'))}</button><button type="button" data-x>${esc(t('Cancel'))}</button></div></form>`;
    document.body.append(m);
    const f = m.querySelector('form'); f.a.focus();
    const done = v => { m.remove(); res(v); };
    m.querySelector('[data-x]').onclick = () => done(null);
    m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
    f.onsubmit = e => {
      e.preventDefault();
      const a = f.a.value;
      if (a.length < 10) { f.querySelector('.err').textContent = t('The password must have at least 10 characters.'); return; }
      if (confirm && a !== f.b.value) { f.querySelector('.err').textContent = t('The passwords don\'t match.'); return; }
      done(a);
    };
  });
}

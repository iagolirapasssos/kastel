// Contadores de uso só deste navegador (localStorage), mostrados na página inicial. Nada sai do computador.
const K = 'kastel.stats';
export function stats() {
  try { const s = JSON.parse(localStorage.getItem(K) || '{}'); return { recs: +s.recs || 0, recSec: +s.recSec || 0, lives: +s.lives || 0, yt: +s.yt || 0 }; } catch (e) { return { recs: 0, recSec: 0, lives: 0, yt: 0 }; }
}
export function track(kind, sec = 0) {
  const s = stats();
  if (kind === 'recs') { s.recs++; s.recSec += Math.max(0, Math.round(+sec || 0)); }
  else if (kind === 'live') s.lives++;
  else if (kind === 'yt') s.yt++;
  try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) {}
}
export function clearStats() { try { localStorage.removeItem(K); } catch (e) {} }

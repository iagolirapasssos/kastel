// Cofre local para segredos pequenos (como a chave de transmissão do YouTube), só quando a pessoa pede para lembrar.
// O texto fica cifrado (AES-GCM 256) no localStorage; a chave que decifra é gerada aqui como NÃO exportável e
// guardada no IndexedDB como objeto CryptoKey, então nem o próprio site consegue ler os bytes dela.
// Protege contra quem copia os arquivos do navegador; não protege contra malware no computador ou extensões maliciosas.
const DB = 'kastel-vault', ST = 'keys', KID = 'k1';
function idb() {
  return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function tx(db, mode, fn) { return new Promise((res, rej) => { const t = db.transaction(ST, mode), s = t.objectStore(ST), r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); }
async function key(create) {
  const db = await idb();
  let k = await tx(db, 'readonly', s => s.get(KID));
  if (!k && create) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await tx(db, 'readwrite', s => s.put(k, KID)); }
  db.close(); return k || null;
}
const b64 = u8 => btoa(String.fromCharCode(...u8)), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function vaultSet(name, text) {
  const k = await key(true), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, k, new TextEncoder().encode(text)));
  localStorage.setItem('kastel.v.' + name, b64(iv) + '.' + b64(ct));
}
export async function vaultGet(name) {
  try {
    const v = localStorage.getItem('kastel.v.' + name); if (!v) return null;
    const [iv, ct] = v.split('.').map(unb64), k = await key(false); if (!k) return null;
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, k, ct));
  } catch (e) { return null; }
}
export function vaultDel(name) { try { localStorage.removeItem('kastel.v.' + name); } catch (e) {} }
export async function vaultWipe() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('kastel.v.')) localStorage.removeItem(k); } catch (e) {}
  try { indexedDB.deleteDatabase(DB); } catch (e) {}
}

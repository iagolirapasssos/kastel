// Criptografia do Kastel, tudo no navegador: WebCrypto nativo (AES-GCM 256, HKDF-SHA-256) e Argon2id (WebAssembly)
// para transformar senhas em chaves. Nenhuma chave ou senha sai do dispositivo.
import { argon2id } from 'hash-wasm';
const te = new TextEncoder();
const td = new TextDecoder();
const S = crypto.subtle;

export const b64u = {
  enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(s) { const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
};

/* ---------- códigos de sala ---------- */
// 32 símbolos sem I, O, 0 e 1 (fáceis de confundir). 12 símbolos = 60 bits de entropia.
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(12));
  const c = Array.from(r, b => ALPH[b & 31]).join('');
  return c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8);
}
export function normCode(s) {
  const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 12 || [...c].some(ch => !ALPH.includes(ch))) return null;
  return c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8);
}

// Do código saem três segredos independentes (HKDF): o id do documento de sinalização,
// a chave que cifra a sinalização e a chave que cifra cada quadro de áudio e vídeo.
// O servidor só vê o id derivado e textos cifrados; o código nunca sai do navegador.
export async function roomKeys(code) {
  const base = await S.importKey('raw', te.encode('kastel:' + code), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const p = info => ({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('kastel-sala-v1'), info: te.encode(info) });
  const id = b64u.enc(new Uint8Array(await S.deriveBits(p('id'), base, 128)));
  const sdp = await S.deriveKey(p('sinalizacao'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const media = new Uint8Array(await S.deriveBits(p('midia'), base, 256));
  return { id, sdp, media };
}
export async function sealText(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, te.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64u.enc(out);
}
export async function openText(key, sealed) {
  const u = b64u.dec(sealed);
  return td.decode(await S.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12)));
}

/* ---------- arquivos .kastel (gravações criptografadas com senha) ----------
   Versão 2 (padrão desde dez/2026):
     Cabeçalho: "KSTL" | 2 | KDF (1 = Argon2id) | sal (16) | memória KiB (4, BE) | iterações (4, BE) | paralelismo (1)
                | chave do arquivo embrulhada: IV (12) + cifrado (48) | tamanho do tipo (1) | tipo MIME
     A chave do arquivo (DEK, 256 bits aleatórios) é cifrada com a chave da senha (KEK = Argon2id), usando como AAD
     o cabeçalho até ali. Cada registro é cifrado com a DEK.
   Versão 1 (só leitura): PBKDF2-SHA-256 600 mil iterações direto na senha.
   Registros (v1 e v2): tamanho do cifrado (4, BE) | IV (12) | cifrado AES-GCM
   AAD de cada registro = índice (4, BE) + marca de final (1) [+ cabeçalho inteiro na v2]: impede reordenar,
   trocar ou cortar pedaços e amarra os pedaços ao cabeçalho. */
const MAGIC = [0x4b, 0x53, 0x54, 0x4c];
const ITER = 600000;
const SLICE = 4 * 1024 * 1024;
export const ARGON = { m: 65536, t: 3, p: 1 }; // 64 MiB e 3 passagens (perfil da RFC 9106 para pouca memória, acima do mínimo da OWASP)
async function pwKeyV1(pw, salt, iter) {
  const b = await S.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return S.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function kek(pw, salt, m, t, p) {
  const raw = await argon2id({ password: pw.normalize('NFC'), salt, parallelism: p, iterations: t, memorySize: m, hashLength: 32, outputType: 'binary' });
  const k = await S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  raw.fill(0);
  return k;
}
const aad = (i, fin, hdr) => { const a = new Uint8Array(5 + (hdr ? hdr.length : 0)); new DataView(a.buffer).setUint32(0, i); a[4] = fin ? 1 : 0; if (hdr) a.set(hdr, 5); return a; };

export class Sealer {
  static async create(pw, mime) {
    const s = new Sealer();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const m = te.encode(String(mime || 'video/webm').slice(0, 200));
    const pre = new Uint8Array(4 + 1 + 1 + 16 + 4 + 4 + 1);
    pre.set(MAGIC); pre[4] = 2; pre[5] = 1; pre.set(salt, 6);
    const dv = new DataView(pre.buffer); dv.setUint32(22, ARGON.m); dv.setUint32(26, ARGON.t); pre[30] = ARGON.p;
    const k = await kek(pw, salt, ARGON.m, ARGON.t, ARGON.p);
    const dekRaw = crypto.getRandomValues(new Uint8Array(32));
    const wiv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: wiv, additionalData: pre }, k, dekRaw));
    s.key = await S.importKey('raw', dekRaw, 'AES-GCM', false, ['encrypt']); dekRaw.fill(0);
    const h = new Uint8Array(pre.length + 12 + wrapped.length + 1 + m.length);
    h.set(pre); h.set(wiv, pre.length); h.set(wrapped, pre.length + 12); h[pre.length + 60] = m.length; h.set(m, pre.length + 61);
    s.header = h; s.i = 0;
    return s;
  }
  async seal(u8, fin) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv, additionalData: aad(this.i++, fin, this.header) }, this.key, u8));
    const out = new Uint8Array(4 + 12 + ct.length);
    new DataView(out.buffer).setUint32(0, ct.length); out.set(iv, 4); out.set(ct, 16);
    return out;
  }
}
export async function encryptBlob(blob, pw, onProg) {
  const s = await Sealer.create(pw, blob.type);
  const parts = [s.header];
  for (let off = 0; ; off += SLICE) {
    const end = Math.min(blob.size, off + SLICE), fin = end >= blob.size;
    parts.push(await s.seal(new Uint8Array(await blob.slice(off, end).arrayBuffer()), fin));
    onProg && onProg(end / Math.max(1, blob.size));
    if (fin) break;
  }
  return new Blob(parts, { type: 'application/octet-stream' });
}
// Lê o cabeçalho e devolve a chave dos registros (v1: a da senha; v2: a DEK desembrulhada).
async function openHeader(file, pw) {
  const head = new Uint8Array(await file.slice(0, 92 + 255).arrayBuffer());
  if (head.length < 26 || MAGIC.some((b, i) => head[i] !== b)) throw new Error('Este não é um arquivo .kastel válido.');
  const dv = new DataView(head.buffer);
  if (head[4] === 1) {
    const salt = head.slice(5, 21), iter = dv.getUint32(21), ml = head[25];
    if (iter < 100000 || iter > 5000000) throw new Error('Arquivo .kastel com parâmetros inválidos.');
    return { key: await pwKeyV1(pw, salt, iter), mime: td.decode(head.subarray(26, 26 + ml)), off: 26 + ml, hdr: null };
  }
  if (head[4] !== 2 || head[5] !== 1 || head.length < 92) throw new Error('Versão de arquivo .kastel desconhecida. Atualize a página.');
  const salt = head.slice(6, 22), m = dv.getUint32(22), t = dv.getUint32(26), p = head[30];
  if (m < 19456 || m > 1048576 || t < 1 || t > 20 || p < 1 || p > 8) throw new Error('Arquivo .kastel com parâmetros inválidos.');
  const k = await kek(pw, salt, m, t, p);
  let dekRaw;
  try { dekRaw = new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: head.subarray(31, 43), additionalData: head.subarray(0, 31) }, k, head.subarray(43, 91))); }
  catch (e) { throw new Error('Senha incorreta.'); }
  const key = await S.importKey('raw', dekRaw, 'AES-GCM', false, ['decrypt']); dekRaw.fill(0);
  const ml = head[91], off = 92 + ml;
  return { key, mime: td.decode(head.subarray(92, off)), off, hdr: head.slice(0, off) };
}
export async function decryptFile(file, pw, onProg) {
  const { key, mime, off: start, hdr } = await openHeader(file, pw);
  const out = []; let off = start, i = 0, done = false;
  while (off < file.size) {
    const lenB = new Uint8Array(await file.slice(off, off + 16).arrayBuffer());
    if (lenB.length < 16) throw new Error('Arquivo incompleto.');
    const n = new DataView(lenB.buffer).getUint32(0), iv = lenB.subarray(4, 16);
    const ct = new Uint8Array(await file.slice(off + 16, off + 16 + n).arrayBuffer());
    if (ct.length !== n) throw new Error('Arquivo incompleto.');
    off += 16 + n; const fin = off >= file.size;
    try { out.push(new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv, additionalData: aad(i++, fin, hdr) }, key, ct))); }
    catch (e) { throw new Error(i === 1 && !hdr ? 'Senha incorreta.' : 'Arquivo corrompido ou alterado.'); }
    onProg && onProg(off / file.size);
    if (fin) done = true;
  }
  if (!done) throw new Error('Arquivo incompleto.');
  return new Blob(out, { type: /^(video|audio)\/[\w.+-]+$/.test(mime) ? mime : 'video/webm' });
}

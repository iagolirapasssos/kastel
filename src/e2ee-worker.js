// Encrypts/decrypts each media frame (AES-GCM 256) before it reaches the network.
// The first bytes of each VP8 video frame (10 on key frames, 3 on the others) and 1 byte of audio
// stay in the clear so the RTP packetizer works; they are included as authenticated data (AAD).
let key = null;
const hdr = f => f.type === undefined ? 1 : f.type === 'key' ? 10 : 3;
async function enc(f, c) {
  if (!key) return;
  const d = new Uint8Array(f.data), n = Math.min(hdr(f), d.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: d.subarray(0, n) }, key, d.subarray(n)));
  const o = new Uint8Array(n + ct.length + 12); o.set(d.subarray(0, n)); o.set(ct, n); o.set(iv, n + ct.length);
  f.data = o.buffer; c.enqueue(f);
}
async function dec(f, c) {
  if (!key) return;
  const d = new Uint8Array(f.data), n = hdr(f);
  if (d.length < n + 28) return;
  try {
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(d.length - 12), additionalData: d.subarray(0, n) }, key, d.subarray(n, d.length - 12)));
    const o = new Uint8Array(n + pt.length); o.set(d.subarray(0, n)); o.set(pt, n);
    f.data = o.buffer; c.enqueue(f);
  } catch (e) { /* quadro adulterado ou chave errada: descartado */ }
}
function pipe(r, w, op) { r.pipeThrough(new TransformStream({ transform: op === 'enc' ? enc : dec })).pipeTo(w).catch(() => {}); }
self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'key') key = await crypto.subtle.importKey('raw', m.key, 'AES-GCM', false, ['encrypt', 'decrypt']);
  else if (m.type === 'stream') pipe(m.readable, m.writable, m.op);
};
self.onrtctransform = e => { const t = e.transformer; pipe(t.readable, t.writable, t.options.op); };

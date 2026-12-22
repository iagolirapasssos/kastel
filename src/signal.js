// Salas com código curto, sem servidor próprio e sem login.
// O PeerJS (servidor público de sinalização) só apresenta os dois navegadores: quem transmite se registra com
// um id que sai do código por HKDF (o código em si nunca sai do navegador). Pelo canal de dados que o PeerJS
// abre, os dois trocam a negociação do vídeo (oferta e resposta), cifrada com outra chave que também sai do código.
// O vídeo e o áudio vão numa conexão WebRTC separada, cifrada quadro a quadro com uma terceira chave (ponta a ponta).
import { Peer } from 'peerjs';
import { roomKeys, sealText, openText, newCode, normCode } from './crypto.js';
import { E2EE_MODE, pcExtra, makeCrypter, preferVP8 } from './e2ee.js';

export const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const e2eeAvailable = !!E2EE_MODE;
export { newCode, normCode };
const PREFIX = 'kastel-v2-';
const MAX_VIEWERS = 50;
const MAX_MSG = 64 * 1024;
// Servidor de sinalização: o público do PeerJS por padrão; dá para apontar outro (peerjs-server próprio)
// salvando {"host":"...","port":443,"path":"/"} em localStorage "kastel.peer".
export function peerOptions() {
  const o = { config: { iceServers: ICE }, debug: 0 };
  try {
    const s = JSON.parse(localStorage.getItem('kastel.peer') || 'null');
    if (s && typeof s.host === 'string' && /^[a-z0-9.-]{3,253}$/i.test(s.host)) Object.assign(o, { host: s.host, port: +s.port || 443, path: typeof s.path === 'string' && /^\/[\w\-/]*$/.test(s.path) ? s.path : '/', secure: true });
  } catch (e) {}
  return o;
}
const idFor = k => PREFIX + k.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);

export function iceDone(pc, ms = 4000) {
  return new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}
function openPeer(id) {
  return new Promise((res, rej) => {
    const p = id ? new Peer(id, peerOptions()) : new Peer(peerOptions());
    const to = setTimeout(() => { p.destroy(); rej(new Error('Sem conexão com o servidor de sinalização. Confira a internet e tente de novo.')); }, 15000);
    p.once('open', () => { clearTimeout(to); res(p); });
    p.once('error', e => { clearTimeout(to); p.destroy(); rej(e); });
  });
}
const send = (c, o) => { try { if (c.open) c.send(JSON.stringify(o)); } catch (e) {} };
const parse = d => { if (typeof d !== 'string' || d.length > MAX_MSG) return null; try { const o = JSON.parse(d); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };

/* ---------- quem transmite ---------- */
export async function hostRoom({ getTracks, maxBitrate, onChange, onClosed }) {
  // Um código novo por sala; se o id derivado já estiver ocupado no servidor (raríssimo), sorteia outro.
  let code, k, peer;
  for (let i = 0; i < 3 && !peer; i++) {
    code = newCode(); k = await roomKeys(code);
    try { peer = await openPeer(idFor(k)); }
    catch (e) { if (!e || e.type !== 'unavailable-id' || i === 2) throw new Error(e && e.type === 'unavailable-id' ? 'Não foi possível abrir a sala. Tente de novo.' : (e && e.message) || 'Falhou.'); }
  }
  const e2ee = !!E2EE_MODE;
  const crypter = e2ee ? makeCrypter(k.media) : null;
  const peers = new Map(); // conexão de dados -> RTCPeerConnection
  let stopped = false;
  const count = () => [...peers.values()].filter(p => p && p.connectionState === 'connected').length;
  const emit = () => { onChange && onChange(count(), peers.size); };
  function drop(conn) { const pc = peers.get(conn); if (pc) pc.close(); peers.delete(conn); try { conn.close(); } catch (e) {} emit(); }

  peer.on('connection', conn => {
    if (stopped || peers.size >= MAX_VIEWERS) { conn.on('open', () => { send(conn, { t: 'full' }); setTimeout(() => conn.close(), 500); }); return; }
    peers.set(conn, null);
    const kill = setTimeout(() => { const pc = peers.get(conn); if (!pc || pc.connectionState !== 'connected') drop(conn); }, 45000);
    conn.on('open', () => send(conn, { t: 'hello', e2ee, v: 2 }));
    conn.on('data', async raw => {
      const m = parse(raw); if (!m || m.t !== 'offer' || typeof m.d !== 'string' || peers.get(conn)) return;
      try {
        const offer = JSON.parse(await openText(k.sdp, m.d)); // só quem tem o código consegue cifrar uma oferta válida
        if (!offer || offer.type !== 'offer' || typeof offer.sdp !== 'string') throw new Error('oferta');
        const pc = new RTCPeerConnection({ iceServers: ICE, ...(e2ee ? pcExtra() : {}) });
        peers.set(conn, pc);
        await pc.setRemoteDescription(offer);
        const tracks = getTracks();
        for (const tr of pc.getTransceivers()) {
          const kind = tr.receiver.track.kind, t = tracks.find(x => x.kind === kind);
          if (!t) { tr.direction = 'inactive'; continue; }
          await tr.sender.replaceTrack(t); tr.direction = 'sendonly';
          if (kind === 'video') preferVP8(tr);
          if (crypter) crypter.attach(tr.sender, 'enc');
        }
        await pc.setLocalDescription(await pc.createAnswer());
        await iceDone(pc);
        send(conn, { t: 'answer', d: await sealText(k.sdp, JSON.stringify(pc.localDescription)) });
        pc.onconnectionstatechange = () => {
          const s = pc.connectionState;
          if (s === 'connected') {
            clearTimeout(kill);
            for (const sd of pc.getSenders()) if (sd.track && sd.track.kind === 'video') { const p = sd.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}]; p.encodings[0].maxBitrate = maxBitrate; sd.setParameters(p).catch(() => {}); }
          }
          if (s === 'failed' || s === 'closed') drop(conn);
          emit();
        };
        emit();
      } catch (e) { drop(conn); }
    });
    conn.on('close', () => { clearTimeout(kill); if (peers.has(conn)) drop(conn); });
    conn.on('error', () => { if (peers.has(conn)) drop(conn); });
    emit();
  });
  // Se a conexão com o servidor de sinalização cair, quem já assiste continua; novos espectadores esperam a reconexão.
  peer.on('disconnected', () => { if (!stopped) setTimeout(() => { try { if (!stopped && peer.disconnected) peer.reconnect(); } catch (e) {} }, 2000); });
  peer.on('error', e => { if (e && (e.type === 'unavailable-id' || e.type === 'browser-incompatible') && !stopped) { stop(); onClosed && onClosed(); } });
  function stop() {
    if (stopped) return; stopped = true;
    for (const [conn, pc] of peers) { send(conn, { t: 'bye' }); if (pc) pc.close(); }
    peers.clear(); crypter && crypter.close();
    setTimeout(() => peer.destroy(), 300);
  }
  return { code, e2ee, stop, kick() { for (const [conn, pc] of peers) { send(conn, { t: 'bye' }); if (pc) pc.close(); try { conn.close(); } catch (e) {} } peers.clear(); emit(); } };
}

/* ---------- quem assiste ---------- */
export async function joinRoom({ code, onStream, onState }) {
  const c = normCode(code);
  if (!c) throw new Error('Código inválido. Ele tem 12 letras e números, como ABCD-EFGH-JK23.');
  const k = await roomKeys(c);
  const peer = await openPeer(null);
  let pc = null, crypter = null, closed = false, to = 0;
  const conn = peer.connect(idFor(k), { reliable: true, serialization: 'raw' });
  const hello = await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('Sala não encontrada ou já encerrada.')), 15000);
    peer.once('error', e => { clearTimeout(t); rej(new Error(e && e.type === 'peer-unavailable' ? 'Sala não encontrada ou já encerrada.' : 'A conexão falhou')); });
    conn.on('data', raw => { const m = parse(raw); if (!m) return; if (m.t === 'hello') { clearTimeout(t); res(m); } else if (m.t === 'full') { clearTimeout(t); rej(new Error('A sala está cheia.')); } });
  }).catch(e => { peer.destroy(); throw e; });
  const e2ee = !!hello.e2ee;
  if (e2ee && !E2EE_MODE) { peer.destroy(); throw new Error('Esta sala usa criptografia de ponta a ponta que o seu navegador não suporta. Use Chrome, Edge, Firefox ou Safari atualizados.'); }
  crypter = e2ee ? makeCrypter(k.media) : null;
  pc = new RTCPeerConnection({ iceServers: ICE, ...(e2ee ? pcExtra() : {}) });
  const tv = pc.addTransceiver('video', { direction: 'recvonly' }); preferVP8(tv);
  pc.addTransceiver('audio', { direction: 'recvonly' });
  const ms = new MediaStream(), done = new Set();
  pc.ontrack = e => {
    if (crypter && !done.has(e.receiver)) { done.add(e.receiver); crypter.attach(e.receiver, 'dec'); }
    ms.addTrack(e.track); onStream(ms);
  };
  conn.on('data', async raw => {
    const m = parse(raw); if (!m) return;
    if (m.t === 'answer' && typeof m.d === 'string' && !pc.remoteDescription) {
      try { const a = JSON.parse(await openText(k.sdp, m.d)); if (!a || a.type !== 'answer') throw new Error('resposta'); await pc.setRemoteDescription(a); } catch (e) { onState && onState('failed'); }
    } else if (m.t === 'bye') { onState && onState('closed'); stop(); }
  });
  conn.on('close', () => { if (!closed && pc && pc.connectionState !== 'connected') onState && onState('closed'); });
  pc.onconnectionstatechange = () => { onState && onState(pc.connectionState); };
  await pc.setLocalDescription(await pc.createOffer());
  await iceDone(pc);
  send(conn, { t: 'offer', d: await sealText(k.sdp, JSON.stringify(pc.localDescription)) });
  to = setTimeout(() => { if (pc.connectionState !== 'connected') { onState && onState('timeout'); } }, 30000);
  function stop() { if (closed) return; closed = true; clearTimeout(to); try { conn.close(); } catch (e) {} pc && pc.close(); crypter && crypter.close(); setTimeout(() => peer.destroy(), 200); }
  return { e2ee, stop };
}

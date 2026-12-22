// Kastel Relay: navegadores não falam RTMP. Este servidor recebe o programa do estúdio por WebSocket seguro (WSS/TLS),
// converte com ffmpeg para H.264 + AAC e entrega ao YouTube por RTMPS (ou RTMP, se você escolher).
//
// Segurança:
//  - Só aceita quem manda a senha do retransmissor (variável RELAY_TOKEN, comparada em tempo constante).
//    Sem RELAY_TOKEN o servidor não inicia (a não ser no modo de teste local KASTEL_RELAY_INSECURE_TEST=1).
//  - Só aceita páginas do próprio Kastel (cabeçalho Origin) e só envia para servidores de ingestão do YouTube
//    (lista fixa abaixo; dá para ampliar com a variável RTMP_HOSTS). Não vira um retransmissor aberto.
//  - A chave de transmissão vive só na memória do processo durante a transmissão: não é gravada em disco
//    nem aparece em logs (mensagens do ffmpeg passam por um filtro que a apaga).
//  - Nada do vídeo é gravado: ele entra, é convertido em memória e sai.
//  - Limites: sessões simultâneas por instância, duração máxima e fila máxima de dados.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { createHash, timingSafeEqual } from 'node:crypto';

const PORT = +process.env.PORT || 8080;
const MAX_SESSIONS = +process.env.MAX_SESSIONS || 2;
const MAX_HOURS = +process.env.MAX_HOURS || 12;
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://kastel.web.app,https://kastel.firebaseapp.com,https://iagolirapasssos.github.io,http://localhost:5173,http://localhost:4173,http://localhost:5000,http://127.0.0.1:5000').split(',').map(s => s.trim()).filter(Boolean);
const HOSTS = new Set(['a.rtmp.youtube.com', 'b.rtmp.youtube.com', 'a.rtmps.youtube.com', 'b.rtmps.youtube.com', ...(process.env.RTMP_HOSTS || '').split(',').map(s => s.trim()).filter(Boolean)]);
const TOKEN = process.env.RELAY_TOKEN || '';
const SKIP_AUTH = process.env.KASTEL_RELAY_INSECURE_TEST === '1'; // só para teste local; nunca em produção

if (!SKIP_AUTH && TOKEN.length < 16) { console.error('RELAY_TOKEN ausente ou curto demais (mínimo 16 caracteres). Ex.: RELAY_TOKEN=$(openssl rand -base64 24)'); process.exit(1); }
const digest = v => createHash('sha256').update(String(v || '')).digest();
const TOKEN_D = digest(TOKEN);
let sessions = 0;
const log = (...a) => console.log(new Date().toISOString(), ...a);

function target(url, key) {
  let u;
  try { u = new URL(String(url)); } catch (e) { return null; }
  if (!/^rtmps?:$/.test(u.protocol) || !HOSTS.has(u.hostname)) return null;
  if (u.protocol === 'rtmps:' && u.port && u.port !== '443') return null;
  if (!/^\/live2\/?$/.test(u.pathname) || u.username || u.password || u.hash) return null;
  if (u.search && u.search !== '?backup=1') return null;
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(String(key || ''))) return null;
  return `${u.protocol}//${u.host}/live2${u.search}/${key}`;
}
// Compara os resumos SHA-256 em tempo constante (não revela o tamanho nem os caracteres certos).
// Pausa curta em cada senha errada, para dificultar tentativas em sequência.
async function allowed(token) {
  if (SKIP_AUTH) return { uid: 'teste' };
  if (timingSafeEqual(digest(token), TOKEN_D)) return { uid: 'relay' };
  await new Promise(r => setTimeout(r, 1000));
  throw new Error('senha');
}
const n = (v, a, b, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };

const server = http.createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/' || req.url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, sessions, max: MAX_SESSIONS })); return; }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 * 1024 });

wss.on('connection', (ws, req) => {
  const origin = req.headers.origin || '';
  const send = o => { try { ws.readyState === 1 && ws.send(JSON.stringify(o)); } catch (e) {} };
  if (!ORIGINS.includes(origin)) { send({ type: 'error', code: 'origin' }); ws.close(1008, 'origin'); return; }
  let ff = null, who = null, started = false, ended = false, queued = 0, t0 = 0, timer = null, secret = '';
  const redact = s => (secret ? String(s).split(secret).join('***') : String(s));
  const hello = setTimeout(() => { if (!started) ws.close(1008, 'timeout'); }, 15000);

  function stop(reason) {
    if (ended) return; ended = true; clearTimeout(hello); clearTimeout(timer);
    if (started) { sessions--; log('fim', who && who.uid, reason || '', Math.round((Date.now() - t0) / 1000) + 's'); }
    if (ff) { try { ff.stdin.end(); } catch (e) {} const p = ff; setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 5000); }
    secret = '';
    if (ws.readyState === 1) ws.close(1000, String(reason || 'fim').slice(0, 60));
  }

  ws.on('message', async (data, isBinary) => {
    if (!started) {
      if (isBinary) { ws.close(1008, 'protocolo'); return; }
      let m; try { m = JSON.parse(String(data)); } catch (e) { ws.close(1008, 'protocolo'); return; }
      if (m.type !== 'start') { ws.close(1008, 'protocolo'); return; }
      started = true; // evita dois "start" em paralelo
      try { who = await allowed(m.token); } catch (e) { send({ type: 'error', code: 'auth' }); started = false; ws.close(1008, 'auth'); return; }
      const out = target(m.url, m.key);
      if (!out) { send({ type: 'error', code: 'target' }); started = false; ws.close(1008, 'destino'); return; }
      if (sessions >= MAX_SESSIONS) { send({ type: 'error', code: 'busy' }); started = false; ws.close(1013, 'ocupado'); return; }
      sessions++; t0 = Date.now(); secret = String(m.key); clearTimeout(hello);
      const fps = n(m.fps, 15, 60, 30), vk = n(m.vbr, 1000, 20000, 6800), ak = [96, 128, 160, 192, 256, 320].includes(+m.abr) ? +m.abr : 128;
      const args = ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1',
        '-fflags', '+genpts+discardcorrupt', '-thread_queue_size', '1024', '-i', 'pipe:0',
        '-map', '0:v:0', '-map', '0:a:0?',
        '-c:v', 'libx264', '-preset', process.env.X264_PRESET || 'veryfast', '-tune', 'zerolatency', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-vf', `fps=${fps}`, '-g', String(fps * 2), '-keyint_min', String(fps * 2), '-sc_threshold', '0',
        // CBR com preenchimento (como o OBS faz): mantém a taxa que o YouTube recomenda mesmo com imagem parada.
        '-b:v', vk + 'k', '-minrate', vk + 'k', '-maxrate', vk + 'k', '-bufsize', vk + 'k', '-x264-params', 'nal-hrd=cbr:force-cfr=1',
        '-c:a', 'aac', '-b:a', ak + 'k', '-ar', '44100', '-ac', '2',
        '-f', 'flv', '-flvflags', 'no_duration_filesize', out];
      ff = spawn(process.env.FFMPEG || 'ffmpeg', args, { stdio: ['pipe', 'pipe', 'pipe'] });
      log('início', who.uid, new URL(String(m.url)).host, `${fps}fps ${vk}k`);
      let prog = {}, errTail = '';
      ff.stdout.on('data', b => { for (const line of String(b).split('\n')) { const [k, v] = line.split('='); if (!k || v === undefined) continue; prog[k.trim()] = v.trim(); if (k === 'progress') { send({ type: 'stats', time: Math.round((+prog.out_time_us || 0) / 1e6), fps: +prog.fps || 0, kbps: parseFloat(prog.bitrate) || 0, speed: parseFloat(prog.speed) || 0 }); } } });
      ff.stderr.on('data', b => { errTail = (errTail + redact(b)).slice(-600); });
      ff.stdin.on('error', () => {});
      ff.stdin.on('drain', () => { queued = 0; });
      ff.on('close', code => { if (!ended) { send({ type: 'error', code: 'ffmpeg', detail: redact(errTail).slice(-300), exit: code }); stop('ffmpeg ' + code); } });
      timer = setTimeout(() => { send({ type: 'error', code: 'limit' }); stop('limite'); }, MAX_HOURS * 3600e3);
      // Se o YouTube não aceitar a conexão, o ffmpeg fica parado sem saída: avisa e encerra em vez de fingir que está no ar.
      const watch = setTimeout(() => { if (!ended && !((+prog.out_time_us || 0) > 0)) { send({ type: 'error', code: 'connect' }); stop('sem resposta do destino'); } }, 30000);
      ff.on('close', () => clearTimeout(watch));
      send({ type: 'ready' });
      return;
    }
    if (!ff || !isBinary) return;
    queued += data.length;
    if (queued > 48 * 1024 * 1024) { send({ type: 'error', code: 'slow' }); stop('fila'); return; } // servidor não está dando conta
    ff.stdin.write(data);
  });
  ws.on('close', () => stop('cliente'));
  ws.on('error', () => stop('erro'));
});

// Mantém conexões vivas atrás de proxies e derruba as mortas.
setInterval(() => { for (const c of wss.clients) { if (c.isAlive === false) { c.terminate(); continue; } c.isAlive = false; try { c.ping(); } catch (e) {} } }, 25000);
wss.on('connection', c => { c.isAlive = true; c.on('pong', () => { c.isAlive = true; }); });
server.listen(PORT, () => log(`Kastel relay na porta ${PORT}; destinos: ${[...HOSTS].join(', ')}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { log('encerrando'); for (const c of wss.clients) c.close(1001, 'reinício'); setTimeout(() => process.exit(0), 3000); });

// Kastel Relay: browsers don't speak RTMP. This server receives the studio's program over secure WebSocket (WSS/TLS),
// converts it with ffmpeg to H.264 + AAC and delivers it to YouTube over RTMPS (or RTMP, if you choose it).
//
// Security:
//  - Only accepts clients that send the relay password (RELAY_TOKEN variable, compared in constant time).
//    Without RELAY_TOKEN the server won't start (except in the local test mode KASTEL_RELAY_INSECURE_TEST=1).
//  - Only accepts Kastel's own pages (Origin header) and only sends to YouTube ingest servers
//    (fixed list below; extend it with the RTMP_HOSTS variable). It can't be used as an open relay.
//  - The stream key lives only in the process memory during the broadcast: it isn't written to disk
//    and doesn't appear in logs (ffmpeg messages go through a filter that removes it).
//  - No video is stored: it comes in, is converted in memory and goes out.
//  - Limits: concurrent sessions per instance, maximum duration and maximum data queue.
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
const SKIP_AUTH = process.env.KASTEL_RELAY_INSECURE_TEST === '1'; // local testing only; never in production

if (!SKIP_AUTH && TOKEN.length < 16) { console.error('RELAY_TOKEN is missing or too short (16 characters minimum). Example: RELAY_TOKEN=$(openssl rand -base64 24)'); process.exit(1); }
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
// Compares the SHA-256 digests in constant time (reveals neither the length nor which characters match).
// Short pause on every wrong password, to slow down repeated attempts.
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
    if (started) { sessions--; log('end', who && who.uid, reason || '', Math.round((Date.now() - t0) / 1000) + 's'); }
    if (ff) { try { ff.stdin.end(); } catch (e) {} const p = ff; setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 5000); }
    secret = '';
    if (ws.readyState === 1) ws.close(1000, String(reason || 'fim').slice(0, 60));
  }

  ws.on('message', async (data, isBinary) => {
    if (!started) {
      if (isBinary) { ws.close(1008, 'protocolo'); return; }
      let m; try { m = JSON.parse(String(data)); } catch (e) { ws.close(1008, 'protocolo'); return; }
      if (m.type !== 'start') { ws.close(1008, 'protocolo'); return; }
      started = true; // prevents two "start" messages running in parallel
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
        // CBR with filler (as OBS does): keeps the bitrate YouTube recommends even with a still picture.
        '-b:v', vk + 'k', '-minrate', vk + 'k', '-maxrate', vk + 'k', '-bufsize', vk + 'k', '-x264-params', 'nal-hrd=cbr:force-cfr=1',
        '-c:a', 'aac', '-b:a', ak + 'k', '-ar', '44100', '-ac', '2',
        '-f', 'flv', '-flvflags', 'no_duration_filesize', out];
      ff = spawn(process.env.FFMPEG || 'ffmpeg', args, { stdio: ['pipe', 'pipe', 'pipe'] });
      log('start', who.uid, new URL(String(m.url)).host, `${fps}fps ${vk}k`);
      let prog = {}, errTail = '';
      ff.stdout.on('data', b => { for (const line of String(b).split('\n')) { const [k, v] = line.split('='); if (!k || v === undefined) continue; prog[k.trim()] = v.trim(); if (k === 'progress') { send({ type: 'stats', time: Math.round((+prog.out_time_us || 0) / 1e6), fps: +prog.fps || 0, kbps: parseFloat(prog.bitrate) || 0, speed: parseFloat(prog.speed) || 0 }); } } });
      ff.stderr.on('data', b => { errTail = (errTail + redact(b)).slice(-600); });
      ff.stdin.on('error', () => {});
      ff.stdin.on('drain', () => { queued = 0; });
      ff.on('close', code => { if (!ended) { send({ type: 'error', code: 'ffmpeg', detail: redact(errTail).slice(-300), exit: code }); stop('ffmpeg ' + code); } });
      timer = setTimeout(() => { send({ type: 'error', code: 'limit' }); stop('limit'); }, MAX_HOURS * 3600e3);
      // If YouTube doesn't accept the connection, ffmpeg sits idle with no output: report it and stop instead of pretending to be live.
      const watch = setTimeout(() => { if (!ended && !((+prog.out_time_us || 0) > 0)) { send({ type: 'error', code: 'connect' }); stop('no answer from the destination'); } }, 30000);
      ff.on('close', () => clearTimeout(watch));
      send({ type: 'ready' });
      return;
    }
    if (!ff || !isBinary) return;
    queued += data.length;
    if (queued > 48 * 1024 * 1024) { send({ type: 'error', code: 'slow' }); stop('queue'); return; } // the server can't keep up
    ff.stdin.write(data);
  });
  ws.on('close', () => stop('client'));
  ws.on('error', () => stop('error'));
});

// Keeps connections alive behind proxies and drops dead ones.
setInterval(() => { for (const c of wss.clients) { if (c.isAlive === false) { c.terminate(); continue; } c.isAlive = false; try { c.ping(); } catch (e) {} } }, 25000);
wss.on('connection', c => { c.isAlive = true; c.on('pong', () => { c.isAlive = true; }); });
server.listen(PORT, () => log(`Kastel relay on port ${PORT}; destinations: ${[...HOSTS].join(', ')}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { log('shutting down'); for (const c of wss.clients) c.close(1001, 'restart'); setTimeout(() => process.exit(0), 3000); });

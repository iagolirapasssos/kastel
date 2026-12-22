// Streaming to YouTube through the relay server (relay/). The browser records the program in chunks
// (MediaRecorder) and sends them over secure WebSocket; the relay converts them and delivers them to YouTube over RTMP/RTMPS.
// The stream key only travels inside the encrypted (TLS) connection and isn't stored on the server.
const MIMES = ['video/webm;codecs=h264,opus', 'video/webm;codecs=avc1,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
export const ytMime = () => MIMES.find(m => { try { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';

export function startYouTube({ stream, relay, url, key, token, fps, vbr, abr, onState, onStats }) {
  let ws = null, mr = null, stopped = false, tries = 0, t0 = 0, liveSince = 0, retryT = 0, watch = 0, flowing = false;
  const mime = ytMime();
  if (!mime) throw new Error('mime');
  const state = (s, d) => onState && onState(s, d);

  async function connect() {
    if (stopped) return;
    state(tries ? 'reconnecting' : 'connecting');
    const tk = await token();
    ws = new WebSocket(relay); const sock0 = ws;
    ws.binaryType = 'arraybuffer';
    let ready = false;
    ws.onopen = () => ws.send(JSON.stringify({ type: 'start', token: tk, url, key, fps, vbr: Math.round(vbr * 1000), abr, mime }));
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      // "ready" only means the relay accepted; "live" only shows once ffmpeg is already delivering video to YouTube.
      if (m.type === 'ready') { ready = true; flowing = false; t0 = t0 || Date.now(); liveSince = Date.now(); record(); state('sending');
        clearTimeout(watch); watch = setTimeout(() => { if (!flowing && ws === sock0) { ws.fatal = true; state('error', { code: 'connect' }); try { ws.close(4000, 'no answer'); } catch (x) {} } }, 25000); }
      else if (m.type === 'stats') { if (!flowing && m.time >= 2) { flowing = true; tries = 0; clearTimeout(watch); state('live'); } onStats && onStats({ ...m, total: Math.round((Date.now() - t0) / 1000) }); }
      else if (m.type === 'error') { ws.fatal = ['auth', 'target', 'origin', 'limit', 'connect'].includes(m.code); state('error', m); }
    };
    ws.onclose = ev => {
      stopRec(); clearTimeout(watch);
      if (stopped) return;
      // Connection dropped (Cloud Run closes connections after 60 min, networks flicker): try to reconnect on its own.
      if (!ws.fatal && tries < 6 && (ready || tries > 0 || Date.now() - liveSince < 6e4)) { tries++; state('reconnecting'); retryT = setTimeout(connect, Math.min(8000, 1000 * tries)); return; }
      stopped = true; state('closed', { code: ev.code, reason: ev.reason });
    };
  }
  function record() {
    stopRec();
    mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(Math.max(vbr * 1.5, 4) * 1e6), audioBitsPerSecond: 192000, videoKeyFrameIntervalDuration: 1000 });
    let q = Promise.resolve(); const sock = ws; // chunks in the right order, only for the current connection
    mr.ondataavailable = e => {
      if (!e.data || !e.data.size) return;
      const d = e.data;
      q = q.then(async () => { const b = await d.arrayBuffer(); if (sock.readyState !== 1) return; if (sock.bufferedAmount > 24 * 1024 * 1024) state('slow'); sock.send(b); }).catch(() => {});
    };
    mr.start(250);
  }
  function stopRec() { if (mr && mr.state !== 'inactive') { try { mr.stop(); } catch (e) {} } mr = null; }
  connect().catch(e => state('error', { code: 'net', detail: e.message }));
  return {
    mime,
    get seconds() { return t0 ? Math.round((Date.now() - t0) / 1000) : 0; },
    stop() { stopped = true; clearTimeout(retryT); clearTimeout(watch); stopRec(); try { ws && ws.close(1000, 'fim'); } catch (e) {} state('closed', { code: 1000 }); }
  };
}

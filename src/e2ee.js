// Detects the browser's frame transform API and starts the encryption worker.
export const E2EE_MODE = typeof window.RTCRtpScriptTransform === 'function' ? 'script'
  : (window.RTCRtpSender && 'createEncodedStreams' in RTCRtpSender.prototype) ? 'legacy' : null;
export const pcExtra = () => (E2EE_MODE === 'legacy' ? { encodedInsertableStreams: true } : {});
export function makeCrypter(rawKey) {
  const w = new Worker(new URL('./e2ee-worker.js', import.meta.url), { type: 'module' });
  w.postMessage({ type: 'key', key: rawKey });
  return {
    attach(x, op) {
      if (E2EE_MODE === 'script') x.transform = new RTCRtpScriptTransform(w, { op });
      else { const { readable, writable } = x.createEncodedStreams(); w.postMessage({ type: 'stream', op, readable, writable }, [readable, writable]); }
    },
    close() { w.terminate(); }
  };
}
// VP8 first: the format of the encrypted frames depends on the VP8 header.
export function preferVP8(t) {
  try {
    const caps = RTCRtpReceiver.getCapabilities('video');
    if (!caps) return;
    const vp8 = caps.codecs.filter(c => /vp8/i.test(c.mimeType)), rest = caps.codecs.filter(c => !/vp8|h264|vp9|av1|h265/i.test(c.mimeType));
    if (vp8.length) t.setCodecPreferences([...vp8, ...rest]);
  } catch (e) {}
}

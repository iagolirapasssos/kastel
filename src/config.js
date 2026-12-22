// Site configuration (public values; nothing here is a secret).
// Default address of the YouTube relay server (relay/ folder), with wss:// and /ws at the end, for example
// 'wss://kastel-relay-abc123-rj.a.run.app/ws'. It's empty in the open project: each person enters their own on the
// broadcast screen (saved only in that browser). The relay password (RELAY_TOKEN) never goes into the code.
export const RELAY_URL = ''; // empty: each person enters their own relay on the broadcast screen
// Destinations the relay accepts (the list that really counts is the server's, in relay/server.js).
// RTMPS only: plain RTMP (rtmp://a.rtmp.youtube.com/live2) uses the same key, but didn't reach YouTube from
// Cloud Run in tests; RTMPS works and is encrypted too. Anyone with RTMP saved is moved to RTMPS.
export const YT_INGEST = [
  ['rtmps://a.rtmps.youtube.com:443/live2', 'YouTube · RTMPS (encrypted, recommended)'],
  ['rtmps://b.rtmps.youtube.com:443/live2?backup=1', 'YouTube · RTMPS backup']
];
export const YT_ALIAS = { 'rtmp://a.rtmp.youtube.com/live2': 'rtmps://a.rtmps.youtube.com:443/live2', 'rtmp://b.rtmp.youtube.com/live2?backup=1': 'rtmps://b.rtmps.youtube.com:443/live2?backup=1' };

# Kastel

**Kastel** is a free, open-source screen recording and streaming studio that runs entirely in the browser. Build scenes with your screen, several cameras and microphones, music, slides and text; draw on top, zoom in, read from a teleprompter, record in up to 4K to your own disk, and stream to a private room with end-to-end encryption or to YouTube.

No sign-in, no ads, no trackers and no server that stores anything about the people who use it.

- **Live app:** https://iagolirapasssos.github.io/kastel/ (GitHub Pages)
- **Desktop app (Windows, macOS, Linux):** [kastel-desktop](https://github.com/iagolirapasssos/kastel-desktop/releases/latest)
- **Interface languages:** English (default), Portuguese (Brazil) and Spanish. The privacy policy and terms are written out in all three.

---

## Contents

1. [Features](#features)
2. [Quick start](#quick-start)
3. [Project structure](#project-structure)
4. [How it works](#how-it-works)
5. [Security model](#security-model)
6. [Deploying](#deploying)
7. [The YouTube relay](#the-youtube-relay)
8. [Testing](#testing)
9. [Internationalization](#internationalization)
10. [Conventions](#conventions)
11. [Contributing](#contributing)
12. [License](#license)

---

## Features

| Area | What it does |
|---|---|
| **Scenes** | Any number of scenes with layers you can drag, resize, lock, reorder and switch with transitions (cut, fade, slide). 15 ready-made templates (tutorial, class with slides, podcast, vlog, gameplay, product, intro/outro, break, video wall…). |
| **Sources** | Screen, window or tab; cameras (several at once, with chroma key); images and background images; video files; slides from a folder or from PDFs (rendered locally with pdf.js); text with 18 fonts and styles; clock/stopwatch; colors and gradients; announcement overlays shown with a click or Shift+1…9. |
| **Audio** | Mixer with one channel per microphone, noise and echo suppression, master compressor, computer audio, background music from a folder, files or web playlists (M3U/PLS, online radio) with automatic ducking under the voice. |
| **Drawing** | Pen, highlighter, arrows, shapes, laser pointer, eraser and smooth zoom on any area, live and in the recording. |
| **Teleprompter** | Script that scrolls by total time or words per minute, reading line, mirror for teleprompter glass, [notes in brackets] in red, floating window and separate window for a second monitor, starts/pauses/stops with the recording. Only you see it: it is not part of the program. |
| **Recording** | MediaRecorder in MP4 (H.264/AAC) or WebM (VP9/AV1/VP8), up to 4K and 60 fps, chapter markers, countdown, auto-stop, straight to disk while recording (File System Access API), optional password encryption into `.kastel` files. |
| **Rooms** | Share a 12-character code; viewers open a link and watch in their browser, with end-to-end encryption. Viewers can record what they watch. |
| **YouTube** | Live to your channel through a relay you deploy yourself (`relay/`). |
| **WHIP** | Send WebRTC to your own media server (MediaMTX, Janus, LiveKit, Cloudflare Stream…). |
| **Home** | Start page with shortcuts, tips, local usage counters, opening `.kastel` files and a button to clear everything Kastel stored in the browser. |

---

## Quick start

Requirements: **Node.js 22 or newer** (24 recommended) and npm.

```bash
git clone https://github.com/iagolirapasssos/kastel.git
cd kastel
npm install
npm run dev          # http://localhost:5173
```

Other commands:

```bash
npm run build        # production build in dist/
npm run preview      # serves dist/ at http://localhost:4173
npm test             # unit tests (jsdom)
npm run test:e2e     # end-to-end test in Chromium (see Testing)
```

Camera, microphone, screen capture and WebRTC need a secure context: `localhost` works; any other address must be served over HTTPS.

---

## Project structure

```
index.html            Landing page (public, indexable)
home.html             Home: start page with shortcuts, tips, counters and .kastel opener
studio.html           The studio
watch.html            Watch a room
privacy.html          Privacy policy (English, Portuguese and Spanish)
terms.html            Terms of use (English, Portuguese and Spanish)

src/
  studio.js           Studio: compositor (canvas), sources, scenes, audio graph, recording, rooms, YouTube, WHIP
  studio.css          Studio styles
  teleprompter.js     Teleprompter engine and panel (works in the page, a floating window or a pop-up)
  signal.js           Rooms: PeerJS signalling + WebRTC with end-to-end encryption
  e2ee.js, e2ee-worker.js   Frame encryption (Encoded Transform / Insertable Streams)
  crypto.js           Room keys (HKDF), sealed signalling (AES-GCM), .kastel files (Argon2id + AES-256-GCM)
  vault.js            Encrypted local storage for the YouTube key and relay password
  youtube.js          Client for the relay (WebSocket)
  pdf.js              PDF pages as slides (pdf.js, loaded on demand)
  desktop.js          "Get the app" menu (links to kastel-desktop releases)
  stats.js            Local usage counters shown on the Home
  home.js, watch.js, login.js, legal.js   Page scripts
  guard.js            Anti-framing protection
  ui.js, platforms.js, fonts.js, studio-fonts.js, config.js
  i18n.js, i18n-dict.js     Translations (English source text → Portuguese, Spanish)
  base.css            Shared styles for the simple pages

relay/                YouTube relay (Node + ffmpeg, Dockerfile for Cloud Run)
scripts/              copy-pdfjs.mjs, check-env.sh, tests
public/               favicon.svg, robots.txt (pdf.js assets are copied to public/pdfjs at build time)
firebase.json         Optional Firebase Hosting config with strict security headers
.github/workflows/    CI and GitHub Pages deployment
```

The code, comments and source text are in English; Portuguese and Spanish come from the dictionary (see [Internationalization](#internationalization)).

---

## How it works

### Compositor

`studio.js` draws every scene on a `<canvas>` (the program monitor) at the output resolution. A Web Worker timer drives the frames so the compositor keeps running when the tab is in the background. Annotations are drawn on a second canvas and merged into the program.

### Audio

All sources go through a Web Audio graph: each microphone has its own channel with gain and meter, music is ducked under the voice, and the master (optionally compressed) feeds a `MediaStreamAudioDestinationNode` used by recording, rooms, YouTube and WHIP.

### Recording

`canvas.captureStream()` plus the master audio go to `MediaRecorder`. Chunks are written to memory or straight to a file chosen by the user. With encryption on, every chunk is sealed before it is stored (memory or disk), so the clear video never piles up in the tab.

### Rooms

1. The host creates a random 12-character code (60 bits of entropy). From it, HKDF-SHA-256 derives three independent secrets: a **room id**, a **signalling key** and a **media key**.
2. The host registers on the PeerJS server with `kastel-v2-<room id>`. The code itself never leaves the browser.
3. A viewer with the code derives the same secrets, connects to the host through PeerJS (data channel) and sends a WebRTC offer **sealed with AES-GCM** under the signalling key. Only someone with the code can produce a valid offer.
4. The host answers (also sealed) and the media flows over a separate `RTCPeerConnection`. Every audio and video frame is encrypted with AES-GCM under the media key (Encoded Transforms / Insertable Streams), on top of WebRTC's own DTLS-SRTP.
5. Each viewer gets the stream straight from the host's browser (mesh). The limit is 50 viewers per room; in practice the host's upload is the limit.

To use your own signalling server instead of the public PeerJS cloud, run [peerjs-server](https://github.com/peers/peerjs-server) and, in the browser console, set:

```js
localStorage.setItem('kastel.peer', JSON.stringify({ host: 'peer.example.com', port: 443, path: '/' }))
```

### `.kastel` files

The password goes through Argon2id (64 MiB, 3 passes) to protect a random AES-256-GCM key. The video is split into chunks; each chunk is authenticated together with the header, its index and an end marker, so chunks can't be reordered, dropped or truncated without detection. Files are opened on the Home page, locally.

### Teleprompter

`teleprompter.js` renders the script outside the program canvas, so it never appears in recordings or streams. Progress is time-based (`performance.now()` of the studio page), so it stays in sync even when drawn in a floating Document Picture-in-Picture window or a separate pop-up.

---

## Security model

Kastel is a static site: there is no backend, no database and no account. That removes most of the attack surface of the previous paid version (sign-in, access rules, admin panel, access logs).

What protects users now:

- **Everything runs locally.** Video and audio never go to a Kastel server. Recordings stay in memory or in files the user chooses.
- **Content-Security-Policy** in every page (`<meta http-equiv>`), because GitHub Pages can't send headers: scripts only from the site itself (`script-src 'self' 'wasm-unsafe-eval'` for Argon2), no plugins, no frames, `base-uri` and `form-action` locked to the site. Network connections are limited to HTTPS/WSS.
- **Anti-framing** (`src/guard.js`): the app refuses to run inside another site's frame (clickjacking). On Firebase Hosting, `firebase.json` also sends `frame-ancestors 'none'`, `X-Frame-Options: DENY`, HSTS, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP and CORP headers.
- **No referrer** is sent to other sites (`<meta name="referrer" content="no-referrer">`), and links to other sites use `rel="noopener noreferrer"`.
- **Rooms:** the signalling server sees only a derived id and ciphertext; media is end-to-end encrypted. Anyone with the code can watch, so the code must be shared only with intended viewers.
- **Secrets in the browser:** the YouTube stream key and relay password are only kept if the user asks, encrypted with AES-GCM under a non-extractable key stored in IndexedDB.
- **Relay:** protected by a password (`RELAY_TOKEN`, compared in constant time with a delay after each failure), an origin allowlist, a destination allowlist (YouTube ingest servers only), session and duration limits, and redaction of the stream key from logs.
- **No personal data in the repository.** No emails, phone numbers, admin lists or API keys. There is nothing secret to configure for the web app.
- **Dependencies:** three runtime libraries (PeerJS, hash-wasm, pdf.js) plus fonts. Dependabot alerts should be kept at zero.

Known limits (also explained to users in the privacy policy):

- The public PeerJS server, the STUN servers and the host see IP addresses. Viewers in a room can see each other's and the host's IP.
- YouTube streaming is not end-to-end: the relay and YouTube see the video.
- A compromised computer or a malicious browser extension can see everything before encryption.
- Because the code is public, anyone can publish a modified copy. Tell users to use the official address.

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

---

## Deploying

The build uses relative paths (`base: './'`), so the same `dist/` works at a domain root and in a subfolder.

### GitHub Pages (default, free)

The workflow `.github/workflows/ci.yml` tests, builds and publishes on every push to `main`.

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions** (once).
2. Push to `main`. The site goes to `https://<user>.github.io/<repo>/`.

GitHub Pages serves `home.html` at `/home`, `studio.html` at `/studio`, and so on.

### Firebase Hosting (optional, adds HTTP security headers)

```bash
npm install -g firebase-tools      # or use npx
firebase login
firebase hosting:sites:create <site-name> --project <project-id>
# set "site" in firebase.json to <site-name>
FIREBASE_PROJECT=<project-id> npm run deploy:hosting
```

Only Hosting is used; no Authentication, Firestore or Functions.

### Any static host

Upload the contents of `dist/` to any HTTPS host. Make sure extensionless URLs (`/studio`) resolve to `studio.html`, or link to the `.html` files.

---

## The YouTube relay

Browsers can't speak RTMP, so YouTube streaming needs a small server. Kastel ships one in `relay/` but **doesn't run a public relay**: an open relay would let anyone use your server. Each person or school deploys their own.

How it works: the studio sends the program as WebM chunks over a secure WebSocket; the relay pipes them into ffmpeg, which encodes H.264 (CBR) + AAC and pushes to YouTube over RTMPS. Nothing is written to disk.

### Deploy on Google Cloud Run

```bash
export RELAY_TOKEN="$(openssl rand -base64 24)"   # keep it: users type it in the studio
export GCP_PROJECT=<your-project-id>
npm run deploy:relay
```

Copy the service URL, change `https://` to `wss://` and add `/ws` (for example `wss://kastel-relay-abc123-uc.a.run.app/ws`). In the studio: **Broadcast → YouTube → Relay server**, paste the address and the password. To make it the default for your own deployment, set `RELAY_URL` in `src/config.js` (never put the password in the code).

For production, prefer Secret Manager over a plain environment variable:

```bash
printf %s "$RELAY_TOKEN" | gcloud secrets create kastel-relay-token --data-file=-
gcloud run deploy kastel-relay --source relay --set-secrets RELAY_TOKEN=kastel-relay-token:latest ...
```

### Run anywhere with Docker

```bash
docker build -t kastel-relay relay
docker run -p 8080:8080 -e RELAY_TOKEN=... -e ALLOWED_ORIGINS=https://your-site.example kastel-relay
```

Put it behind HTTPS (the studio requires `wss://` except on localhost).

### Relay settings

| Variable | Default | Meaning |
|---|---|---|
| `RELAY_TOKEN` | (required) | Password, at least 16 characters. |
| `ALLOWED_ORIGINS` | kastel.web.app, the GitHub Pages origin and localhost ports | Comma-separated list of sites allowed to connect. |
| `RTMP_HOSTS` | YouTube ingest hosts | Extra allowed RTMP(S) hosts. |
| `MAX_SESSIONS` | 2 | Streams at once per instance. |
| `MAX_HOURS` | 12 | Longest stream. |
| `X264_PRESET` | veryfast | x264 speed/quality preset. |
| `KASTEL_RELAY_INSECURE_TEST` | – | `1` disables the password, **local testing only** (`npm run relay:dev`). |

Cost note (Cloud Run, 2 vCPU + 2 GiB): roughly US$ 0.20–0.30 per hour of live streaming beyond the free tier; nothing when idle.

---

## Testing

- `npm test`: jsdom tests for the teleprompter (18) and the download menu (4).
- `npm run test:e2e`: real Chromium (Playwright). Opens the landing page, Home and studio with no sign-in, scrolls the teleprompter, opens a room and watches it from a second browser through the public PeerJS server, checks end-to-end encryption, wrong codes, closing the room, the legal pages, and that there are no console errors or CSP violations. Run it against a preview build:

  ```bash
  npm run build && (npx vite preview --port 4173 &) && npm i --no-save playwright && npx playwright install chromium
  KASTEL_URL=http://localhost:4173/ npm run test:e2e
  ```

GitHub Actions runs both on every push and pull request.

---

## Internationalization

The source text in HTML and in `t('…')` calls is English. `src/i18n.js` translates it at runtime when the user picks Portuguese or Spanish:

- `t(text, vars)` looks up `text` in the dictionary and replaces `{name}` placeholders.
- Static HTML is translated by walking the DOM (text, `title`, `placeholder`, `aria-label`), and a `MutationObserver` translates content added later. Mark user content with `data-raw` so it is never translated.
- Dictionary: `src/i18n-dict.js`, each entry `"English text": ["Portuguese (Brazil)", "Spanish"]`. A string with no entry simply shows in English.
- The privacy policy and terms are not translated by the dictionary: each page holds one `<article data-lang="…">` per language and `src/legal.js` keeps the chosen one.
- To add a language: add it to `LANGS` and `LOCALE` in `src/i18n.js`, add a column to every dictionary entry (and its index to `IDX`), and add an article to the legal pages.
- The language is saved in `localStorage` (`kastel.lang`); English is the default.

---

## Conventions

- **No emojis in the interface.** Use the inline SVG icon set (`<symbol id="i-…">` in `studio.html`) or SVG paths like the ones in `teleprompter.js` and `desktop.js`.
- Plain ES modules, no framework. Keep the studio fast: the compositor runs 30–60 times per second.
- Escape any text that goes into `innerHTML` (`esc()`), or use `textContent`.
- Don't add third-party scripts, analytics or remote fonts: they would break the CSP and the privacy promise.
- Write every user-facing string in English, keep it translatable (`t()` or plain HTML text) and add the Portuguese and Spanish versions to `src/i18n-dict.js`.

---

## Contributing

1. Fork the repository and create a branch.
2. `npm install`, make your change, run `npm test` and `npm run build`.
3. Open a pull request describing what changed and how you tested it.

Bug reports and ideas: [issues](https://github.com/iagolirapasssos/kastel/issues). Security problems: [SECURITY.md](SECURITY.md).

---

## License

Kastel is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE): free for personal use, study, research, schools, charities and government. Commercial use needs a license from the author, see [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md). Third-party components keep their own licenses: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Made by [Francisco Iago Lira Passos](https://github.com/iagolirapasssos) (Prof. Iago Lira) · Contact: [iagolirapassos@gmail.com](mailto:iagolirapassos@gmail.com)

# Changelog

## 3.0.0 (2026-12-22): open source

- Kastel is now free, open source and has no sign-in. The Home page stays as the start page.
- Removed Firebase Authentication, Firestore, Cloud Functions, the waiting room, the admin panel, access logs, IP blocking and every server that stored data about people.
- Rooms now use PeerJS for signalling instead of Firestore. The room code still never leaves the browser, the signalling is encrypted, and media keeps end-to-end encryption.
- The YouTube relay is self-hosted and protected by a password (`RELAY_TOKEN`); the site no longer points to a relay by default.
- Home: usage counters are kept only in the browser, with a button to clear everything Kastel stored there.
- Security for a public site: Content-Security-Policy in every page (GitHub Pages can't send headers), anti-framing script, no personal data in the code, no obfuscation (the code is public).
- Builds with relative paths, so the same build works at a domain root and on GitHub Pages (`/kastel/`).
- New privacy policy and terms for a service without accounts.
- English is the project language: code, comments and source text are in English, and the interface offers English (default), Portuguese and Spanish. The privacy policy and terms are written out in all three.
- Pages renamed to `watch`, `privacy` and `terms`. On Firebase Hosting the old addresses (`/assistir`, `/privacidade`, `/termos`) redirect to the new ones.

## 2.4 (2026-12-22)

- "Get the app" menu with Windows, macOS and Linux downloads from [kastel-desktop](https://github.com/iagolirapasssos/kastel-desktop).

## 2.3 (2026-12-22)

- Teleprompter from TelePrompter Pro: timed scrolling, reading line, mirror, floating and separate windows, scrolls with the recording.

## 2.2 and earlier

- PDF slides, system audio, web playlists, admin tabs, templates, ad overlays, frames and shapes, chroma key, encrypted `.kastel` files, YouTube relay and rooms with end-to-end encryption.

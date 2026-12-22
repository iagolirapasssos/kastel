// Protections GitHub Pages doesn't let us put in HTTP headers:
// - don't open Kastel inside a frame (iframe) on another site, against clickjacking;
// the Content Security Policy (CSP) goes in a <meta> on each page. On Firebase Hosting the headers in firebase.json apply too.
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.self.location.href); } catch (e) { /* framed by another site: the page stays blank */ }
}

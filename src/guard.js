// Proteções que o GitHub Pages não deixa pôr nos cabeçalhos HTTP:
// - não abrir o Kastel dentro de uma moldura (iframe) de outro site, contra clickjacking;
// a política de conteúdo (CSP) vai numa <meta> em cada página. No Firebase Hosting os cabeçalhos de firebase.json também valem.
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.self.location.href); } catch (e) { /* moldura de outro site: a página fica em branco */ }
}

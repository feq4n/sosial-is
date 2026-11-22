/* Şriftlər render-i bloklamasın deyə stil faylı sonradan qoşulur (CSP inline onload-a icazə vermir). */
(function () {
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Manrope:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
})();

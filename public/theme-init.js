try {
  var boot = null;
  try { boot = JSON.parse(localStorage.getItem('sosial-is-site-boot') || 'null'); } catch (e) {}
  var p = localStorage.getItem('sosial-is-theme');
  var mode = boot && (boot.mode === 'light' || boot.mode === 'dark') ? boot.mode : 'system';
  var d = p === 'dark' || (p !== 'light' && (p == null && mode !== 'system' ? mode === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches));
  var r = document.documentElement;
  if (d) r.classList.add('dark');
  r.style.colorScheme = d ? 'dark' : 'light';
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', d ? (boot && boot.dark) || '#0f1311' : (boot && boot.light) || '#087A50');
  /* Admin rəngləri: CSP <style> elementini bloklayır, ona görə CSSOM (constructable stylesheet) ilə tətbiq olunur. */
  if (boot && typeof boot.css === 'string' && boot.css && typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype && Array.isArray(document.adoptedStyleSheets)) {
    var s = new CSSStyleSheet();
    s.replaceSync(boot.css);
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat([s]);
    window.__siteSheet = s;
  }
} catch (e) {}

try { if (localStorage.getItem("eye") === "1") document.documentElement.classList.add("eye"); } catch (e) {}

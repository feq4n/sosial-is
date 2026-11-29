import { useEffect } from 'react';
import { FONTS, fontHref } from '@/lib/siteConfig';
import { setBellSlots } from '@/lib/bells';
import { applyCss, buildThemeRules } from '@/lib/themeCss';
import { useSiteConfig } from '@/services/siteConfig';

const LINK_ATTR = 'data-site-font';

function ensureFont(key: string) {
  const href = fontHref(key);
  if (!href || document.head.querySelector(`link[${LINK_ATTR}="${CSS.escape(key)}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  l.setAttribute(LINK_ATTR, key);
  document.head.appendChild(l);
}

/** Admin tənzimləmələrini sənədə tətbiq edir: rəng/forma CSS-i, seçilmiş şriftlərin yüklənməsi, favicon. Görünən nəticə yoxdur. */
export function SiteConfigEffects() {
  const cfg = useSiteConfig();

  useEffect(() => { applyCss(buildThemeRules(cfg)); }, [cfg]);

  const bells = cfg.schedule.bells;
  useEffect(() => { setBellSlots(bells); }, [bells]);

  const { fontSans, fontDisplay } = cfg.theme;
  useEffect(() => {
    for (const k of [fontSans, fontDisplay]) if (k && FONTS[k]) ensureFont(k);
  }, [fontSans, fontDisplay]);

  const favicon = cfg.branding.faviconUrl;
  useEffect(() => {
    if (!favicon) return;
    const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
    const prev = links.map((l) => [l, l.href] as const);
    for (const l of links) { l.href = favicon; l.removeAttribute('sizes'); l.removeAttribute('type'); }
    return () => { for (const [l, h] of prev) l.href = h; };
  }, [favicon]);

  return null;
}

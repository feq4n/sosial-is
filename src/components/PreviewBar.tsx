import { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { fetchPreviewConfig, setPreviewConfig } from '@/services/siteConfig';

const KEY = 'sosial-is-preview';

const readId = (): string | null => {
  try {
    const q = new URLSearchParams(window.location.search).get('preview');
    if (q) {
      sessionStorage.setItem(KEY, q);
      const u = new URL(window.location.href);
      u.searchParams.delete('preview');
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
      return q;
    }
    return sessionStorage.getItem(KEY);
  } catch { return null; }
};

/**
 * `/?preview=<id>` linki ilə açılan sayt admin qaralamasını göstərir (dərc olunmayıb). Bu brauzer sessiyası üçün qalır, “Bağla” ilə söndürülür.
 * Önizləmə axtarış motorlarına bağlıdır (noindex) və yalnız bu brauzerdə təsir edir.
 */
export function PreviewBar() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const id = readId();
    if (!id) return;
    let alive = true;
    fetchPreviewConfig(id).then((c) => {
      if (!alive) return;
      if (c) { setPreviewConfig(c); setActive(true); }
      else { try { sessionStorage.removeItem(KEY); } catch { /* məxfi rejim */ } }
    }).catch(() => { /* link köhnəlib və ya baza əlçatmazdır: sayt adi görünür */ });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!active) return;
    const m = document.createElement('meta');
    m.name = 'robots'; m.content = 'noindex, nofollow';
    document.head.appendChild(m);
    return () => { m.remove(); };
  }, [active]);

  if (!active) return null;
  const close = () => {
    try { sessionStorage.removeItem(KEY); } catch { /* məxfi rejim */ }
    setPreviewConfig(null);
    setActive(false);
  };
  return (
    <div role="status" className="fixed inset-x-3 bottom-3 z-[70] mx-auto flex w-fit max-w-full items-center gap-3 rounded-full border border-warn-line bg-warn-soft px-4 py-2 text-sm font-semibold text-warn shadow-lg">
      <Eye className="size-4 shrink-0" aria-hidden />
      <span>Önizləmə: bu dəyişikliklər hələ saytda dərc olunmayıb</span>
      <button type="button" onClick={close} className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-warn-line/40" aria-label="Önizləməni bağla"><X className="size-4" aria-hidden /></button>
    </div>
  );
}

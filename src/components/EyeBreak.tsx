import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEyeMode } from '@/lib/eyeMode';

const EVERY = 20 * 60; // saniyə
const REST = 20;
// Mənbə: en.wikipedia.org/wiki/Computer_vision_syndrome
const TIPS = [
  'Arada bir şüurlu şəkildə gözlərinizi qırpın, bu quruluğu azaldır.',
  'Ekrana işıq əks olunmasın və tavandan çox parlaq işıq düşməsin.',
  'Ventilyator və ya kondisionerin havası birbaşa gözünüzə dəyməsin.',
  'Gecə tünd temanı açın və telefona qaranlıqda uzun müddət baxmayın.',
];

/** 20-20-20 xatırlatması: rejim açıqdırsa, ekranda keçən hər 20 dəqiqədən bir fasilə təklif edir. */
export function EyeBreak() {
  const on = useEyeMode();
  const [show, setShow] = useState(false);
  const [tip, setTip] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const close = () => { setShow(false); setLeft(null); setTip((t) => (t + 1) % TIPS.length); };
  useEffect(() => {
    if (left === null) return;
    if (left === 0) { close(); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  useEffect(() => {
    if (!on) { setShow(false); setLeft(null); return; }
    let secs = 0;
    let hiddenAt = 0;
    const t = setInterval(() => {
      // Ekrandan 20 saniyədən çox ayrılıbsa, fasilə artıq verilib
      if (document.visibilityState !== 'visible') { hiddenAt ||= Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt >= REST * 1000) secs = 0;
      hiddenAt = 0;
      secs += 1;
      if (secs >= EVERY) { secs = 0; setShow(true); }
    }, 1000);
    return () => clearInterval(t);
  }, [on]);
  if (!show) return null;
  return createPortal(
    <div role="status" className="fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-ink shadow-lg">
      <div className="flex-1">
        <p className="font-semibold">20 saniyə uzağa (təxminən 6 metr) baxın.</p>
        <p className="mt-1 text-muted">{TIPS[tip]}</p>
      </div>
      <button type="button" className="min-h-11 rounded-xl bg-brand px-4 font-semibold text-brand-ink" onClick={() => (left === null ? setLeft(REST) : close())}>{left === null ? 'Başla' : `${left} s`}</button>
    </div>, document.body);
}

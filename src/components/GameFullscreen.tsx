import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { fsElement, fsSet } from '../lib/fullscreen';

/** Oyun gedərkən tam ekran; komponent ekrandan çıxanda normal rejim qayıdır. */
export default function GameFullscreen() {
  const [full, setFull] = useState(() => !!fsElement());
  useEffect(() => {
    const sync = () => setFull(!!fsElement());
    // Oyunu başqası başladıbsa brauzer yalnız toxunuşdan sonra icazə verir
    const first = (e: Event) => { if (!(e.target as Element).closest?.('[data-fs]')) fsSet(true); };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    document.addEventListener('pointerup', first, { once: true });
    fsSet(true);
    // Oyun gedərkən ekran sönməsin
    let lock: WakeLockSentinel | undefined, closed = false;
    const wake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { if (closed) void l.release(); else lock = l; }, () => {}); };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      closed = true;
      void lock?.release();
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('pointerup', first);
      fsSet(false);
    };
  }, []);
  if (!('requestFullscreen' in document.documentElement) && !('webkitRequestFullscreen' in document.documentElement)) return null;
  return createPortal(
    <button type="button" data-fs onClick={() => fsSet(!full)} className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 z-[44] min-h-11 rounded-full border border-line bg-surface px-4 text-xs font-bold text-ink shadow-lg">
      {full ? 'Tam ekrandan çıx' : 'Tam ekran'}
    </button>, document.body);
}

import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Internet varsa, köhnə keşi silib səhifəni təzədən yükləyir. Cavablar və statistika (localStorage) qalır. */
async function freshReload() {
  if (navigator.onLine && 'caches' in window) await caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => undefined);
  location.reload();
}
/** Yeni versiyadan sonra köhnə fayl tapılmayanda çıxan xətalar. */
const STALE = /dynamically imported module|Importing a module script failed|module script|preload CSS|ChunkLoadError|valid JavaScript MIME/i;

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; reason: string }> {
  state = { failed: false, reason: '' };
  static getDerivedStateFromError(err: Error) { return { failed: true, reason: String(err?.message ?? err).slice(0, 160) }; }
  componentDidCatch(err: Error, info: ErrorInfo) {
    // Production-da da yazılır: Vercel/brauzer monitorinqi və istifadəçi ekran görüntüləri üçün izdir.
    console.error('[ErrorBoundary]', err.message, import.meta.env.DEV ? info.componentStack : '');
    // Dövrəyə düşməmək üçün dəqiqədə bir dəfədən çox avtomatik yenilənmir
    try {
      if (STALE.test(err.message) && navigator.onLine && Date.now() - Number(sessionStorage.getItem('stale-reload') ?? 0) > 60_000) {
        sessionStorage.setItem('stale-reload', String(Date.now()));
        void freshReload();
      }
    } catch { /* sessionStorage bağlıdır: düymə qalır */ }
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center bg-bg px-4 text-center text-ink">
        <div>
          <h1 className="text-2xl font-extrabold">Gözlənilməz xəta baş verdi</h1>
          <p className="mt-2 text-muted">Səhifəni yeniləyib yenidən cəhd edin.</p>
          <button className="mt-5 h-11 rounded-xl bg-brand px-5 font-semibold text-brand-ink" onClick={() => void freshReload()}>Səhifəni yenilə</button>
          {/* Ekran görüntüsündən səbəbi tapmaq üçün */}
          <p className="mx-auto mt-4 max-w-xs break-words text-xs text-muted">{this.state.reason}</p>
        </div>
      </div>
    );
  }
}

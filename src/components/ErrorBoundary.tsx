import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Köhnə səhifə keşini silib yeniləyir. İnternet yoxdursa keş saxlanılır. localStorage-a toxunmur. */
async function freshReload() {
  try {
    if (navigator.onLine && 'caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } finally {
    location.reload();
  }
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; reason: string }> {
  state = { failed: false, reason: '' };
  static getDerivedStateFromError(err: unknown) { return { failed: true, reason: String((err as Error)?.message ?? err).slice(0, 200) }; }
  componentDidCatch(err: Error, info: ErrorInfo) {
    // Sayt yeniləndikdən sonra köhnə fayllar tapılmır: bir dəfə avtomatik yenilə
    if (/dynamically imported module|Importing a module script|preload CSS/i.test(err.message)) {
      try {
        if (Date.now() - Number(sessionStorage.getItem('chunk-reload') ?? 0) > 60_000) {
          sessionStorage.setItem('chunk-reload', String(Date.now()));
          void freshReload();
        }
      } catch { /* yaddaş bağlıdır: istifadəçi düymə ilə yeniləyir */ }
    }
    // Production-da da yazılır: Vercel/brauzer monitorinqi və istifadəçi ekran görüntüləri üçün izdir.
    console.error('[ErrorBoundary]', err.message, import.meta.env.DEV ? info.componentStack : '');
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center bg-bg px-4 text-center text-ink">
        <div>
          <h1 className="text-2xl font-extrabold">Gözlənilməz xəta baş verdi</h1>
          <p className="mt-2 text-muted">Səhifəni yeniləyib yenidən cəhd edin.</p>
          <button className="mt-5 h-11 rounded-xl bg-brand px-5 font-semibold text-brand-ink" onClick={() => void freshReload()}>Səhifəni yenilə</button>
          <p className="mt-4 break-words text-xs text-muted">{this.state.reason}</p>
        </div>
      </div>
    );
  }
}

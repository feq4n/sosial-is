import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Cloudflare Turnstile (CAPTCHA). Sayt açarı (ictimai) VITE_TURNSTILE_SITE_KEY ilə verilir.
 * Açar boşdursa CAPTCHA söndürülür (lokal inkişaf və testlər), heç nə göstərilmir.
 * Token yalnız bir dəfə işləyir: hər cəhddən sonra `reset()` çağırın.
 */
export const TURNSTILE_SITE_KEY = ((import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '').trim();
// MÜVƏQQƏTİ: CAPTCHA-nı geri qaytarmaq üçün `false` edin (api/guest-message.ts-də də).
const CAPTCHA_TEMPORARILY_DISABLED: boolean = true;
export const captchaEnabled = !CAPTCHA_TEMPORARILY_DISABLED && TURNSTILE_SITE_KEY !== '';
export const CAPTCHA_REQUIRED_MESSAGE = 'Təhlükəsizlik yoxlamasını (CAPTCHA) tamamlayın.';

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loader: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loader ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile-unavailable')));
    s.onerror = () => { loader = null; s.remove(); reject(new Error('turnstile-unavailable')); };
    document.head.appendChild(s);
  });
  return loader;
}

/** Forma üçün CAPTCHA vəziyyəti: token, sıfırlama və "tamamlanmayıb" bayrağı. */
export function useCaptcha() {
  const [token, setToken] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const reset = useCallback(() => { setToken(null); setResetSignal((n) => n + 1); }, []);
  return { token, setToken, resetSignal, reset, missing: captchaEnabled && !token };
}

interface Props { onToken: (token: string | null) => void; resetSignal?: number; className?: string }

export function Turnstile({ onToken, resetSignal = 0, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const cb = useRef(onToken);
  const [failed, setFailed] = useState(false);
  useEffect(() => { cb.current = onToken; }, [onToken]);

  useEffect(() => {
    if (!captchaEnabled) return;
    let alive = true;
    loadTurnstile().then((api) => {
      if (!alive || !box.current) return;
      widget.current = api.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'auto',
        callback: (t: string) => cb.current(t),
        'expired-callback': () => cb.current(null),
        'timeout-callback': () => cb.current(null),
        'error-callback': () => { cb.current(null); },
      });
    }).catch(() => { if (alive) setFailed(true); });
    return () => {
      alive = false;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (widget.current && window.turnstile) window.turnstile.reset(widget.current);
  }, [resetSignal]);

  if (!captchaEnabled) return null;
  return (
    <div className={className}>
      <div ref={box} data-testid="turnstile" className="min-h-[65px]" />
      {failed && <p role="alert" className="text-sm text-danger">Təhlükəsizlik yoxlaması yüklənmədi. Səhifəni yeniləyin və ya reklam bloklayıcını söndürün.</p>}
    </div>
  );
}

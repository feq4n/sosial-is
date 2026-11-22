import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cx } from '@/components/ui';

export const CODE_LENGTH = 6;

/** Mübadilə buferindəki mətndən 6 rəqəmli kodu çıxarır (məs. "Kodunuz: 123456" və ya "123 456"). */
function extractCode(text: string): string | null {
  const t = text.trim();
  const exact = t.replace(/[\s-]/g, '');
  if (/^\d{6}$/.test(exact)) return exact;
  return t.match(/(?<!\d)\d{6}(?!\d)/)?.[0] ?? null;
}

/** 6 ayrıca xana kimi görünür, amma altında tək şəffaf input var: yapışdırma, avtodoldurma (SMS/e-poçt kodu) və klaviatura adi qaydada işləyir. */
export function CodeInput({ value, onChange, disabled, label = 'Təsdiq kodu' }: { value: string; onChange: (v: string) => void; disabled?: boolean; label?: string }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [pasteHint, setPasteHint] = useState('');
  const lastAuto = useRef('');
  const valueRef = useRef(value);
  valueRef.current = value;

  /** Buferdən kodu oxuyub sahəyə yazır. Brauzer icazə istəyə bilər; rədd olunarsa səssiz keçilir. */
  const pasteFromClipboard = useCallback(async (manual: boolean) => {
    if (disabled || !navigator.clipboard?.readText) { if (manual) setPasteHint('Brauzer avtomatik yapışdırmanı dəstəkləmir, kodu əllə yapışdırın.'); return; }
    try {
      const code = extractCode(await navigator.clipboard.readText());
      if (code && (manual || code !== lastAuto.current)) { lastAuto.current = code; onChange(code); setPasteHint(''); }
      else if (manual) setPasteHint('Buferdə 6 rəqəmli kod tapılmadı. Əvvəlcə məktubdakı kodu kopyalayın.');
    } catch { if (manual) setPasteHint('Buferə giriş icazəsi verilmədi.'); }
  }, [disabled, onChange]);

  // Məktub tətbiqindən saytın tabına qayıdanda (icazə əvvəlcədən verilibsə) kodu avtomatik yaz.
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible' || valueRef.current) return;
      try {
        const st = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
        if (st.state === 'granted') void pasteFromClipboard(false);
      } catch { /* Firefox/Safari: yalnız toxunuşla */ }
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [pasteFromClipboard]);

  return (
    <div className="grid gap-2.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="relative">
        <div className="flex justify-center gap-2 sm:gap-3" aria-hidden>
          {Array.from({ length: CODE_LENGTH }, (_, i) => {
            const active = focused && i === Math.min(value.length, CODE_LENGTH - 1);
            return (
              <div key={i} className={cx(
                'grid h-14 w-11 place-items-center rounded-xl border-2 font-mono text-2xl font-bold text-ink transition sm:h-16 sm:w-12',
                active ? 'border-brand bg-field shadow-[0_0_0_4px_color-mix(in_srgb,var(--brand)_18%,transparent)]' : value[i] ? 'border-brand/40 bg-brand-soft' : 'border-field-line bg-field',
                disabled && 'opacity-60',
              )}>
                {value[i] ?? (active && <span className="h-6 w-0.5 animate-pulse rounded bg-brand" />)}
              </div>
            );
          })}
        </div>
        <input id={id} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          onClick={() => { if (!value) void pasteFromClipboard(false); }}
          onFocus={(e) => { setFocused(true); const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); }} onBlur={() => setFocused(false)}
          inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH} autoFocus disabled={disabled}
          className="absolute inset-0 size-full cursor-text opacity-0 disabled:cursor-not-allowed" />
      </div>
      <button type="button" onClick={() => void pasteFromClipboard(true)} disabled={disabled}
        className="mx-auto rounded-lg px-3 py-1.5 text-sm font-semibold text-brand hover:underline disabled:opacity-60">Kopyalanmış kodu yapışdır</button>
      <p className="text-center text-xs text-muted" aria-live="polite">{pasteHint || 'E-poçtunuza gələn 6 rəqəmli kodu yazın, yapışdırın və ya xanalara toxunun (kopyaladığınız kod avtomatik yazılacaq).'}</p>
    </div>
  );
}

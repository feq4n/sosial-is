import { useId, useState } from 'react';
import { cx } from '@/components/ui';

export const CODE_LENGTH = 6;

/** 6 ayrıca xana kimi görünür, amma altında tək şəffaf input var: yapışdırma, avtodoldurma (SMS/e-poçt kodu) və klaviatura adi qaydada işləyir. */
export function CodeInput({ value, onChange, disabled, label = 'Təsdiq kodu' }: { value: string; onChange: (v: string) => void; disabled?: boolean; label?: string }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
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
          onFocus={(e) => { setFocused(true); const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); }} onBlur={() => setFocused(false)}
          inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH} autoFocus disabled={disabled}
          className="absolute inset-0 size-full cursor-text opacity-0 disabled:cursor-not-allowed" />
      </div>
      <p className="text-center text-xs text-muted">E-poçtunuza gələn 6 rəqəmli kodu yazın və ya yapışdırın.</p>
    </div>
  );
}

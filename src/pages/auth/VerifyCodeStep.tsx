import { useEffect, useId, useState, type FormEvent } from 'react';
import { Button, ErrorBanner, SuccessBanner, cx } from '@/components/ui';
import { CAPTCHA_REQUIRED_MESSAGE, Turnstile, useCaptcha } from '@/components/Turnstile';
import { useAuth } from '@/context/AuthContext';
import { friendlyError } from '@/utils/errors';

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

/** 6 ayrıca xana kimi görünür, amma altında tək şəffaf input var: yapışdırma, avtodoldurma (SMS/e-poçt kodu) və klaviatura adi qaydada işləyir. */
function CodeInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  return (
    <div className="grid gap-2.5">
      <label htmlFor={id} className="text-sm font-semibold">Təsdiq kodu</label>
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

interface Props { email: string; onVerified: () => void; onBack: () => void }

/** Qeydiyyatdan sonra: e-poçta gələn 6 rəqəmli kodu daxil etmə. Uğurlu olduqda Supabase sessiyası açılır (hesab aktivləşir). */
export function VerifyCodeStep({ email, onVerified, onBack }: Props) {
  const { verifySignupCode, resendSignupCode } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [wait, setWait] = useState(RESEND_SECONDS);
  const cap = useCaptcha();

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr(''); setInfo('');
    if (!/^\d{6}$/.test(code)) { setErr('6 rəqəmli kodu daxil edin.'); return; }
    setBusy(true);
    try { await verifySignupCode(email, code); onVerified(); }
    catch (error) { setErr(friendlyError(error)); }
    finally { setBusy(false); }
  };

  const resend = async () => {
    if (busy || wait > 0) return;
    setErr(''); setInfo('');
    if (cap.missing) { setErr(CAPTCHA_REQUIRED_MESSAGE); return; }
    setBusy(true);
    try {
      await resendSignupCode(email, cap.token ?? undefined);
      setCode(''); setWait(RESEND_SECONDS); setInfo('Yeni kod göndərildi.');
    } catch (error) { setErr(friendlyError(error)); }
    finally { cap.reset(); setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <CodeInput value={code} onChange={setCode} disabled={busy} />
      <Turnstile onToken={cap.setToken} resetSignal={cap.resetSignal} />
      {err && <ErrorBanner>{err}</ErrorBanner>}
      {info && <SuccessBanner>{info}</SuccessBanner>}
      <Button type="submit" size="lg" loading={busy}>Təsdiqlə</Button>
      <Button type="button" variant="secondary" onClick={resend} disabled={busy || wait > 0}>
        {wait > 0 ? `Kodu yenidən göndər (${wait} san)` : 'Kodu yenidən göndər'}
      </Button>
      <p className="text-center text-sm text-muted">Kod gəlmədi? Spam qovluğuna baxın. E-poçtu səhv yazmısınızsa, <button type="button" className="font-semibold text-brand hover:underline" onClick={onBack}>geri qayıdın</button>.</p>
    </form>
  );
}

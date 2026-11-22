import { useEffect, useState, type FormEvent } from 'react';
import { Button, ErrorBanner, SuccessBanner, TextField } from '@/components/ui';
import { CAPTCHA_REQUIRED_MESSAGE, Turnstile, useCaptcha } from '@/components/Turnstile';
import { useAuth } from '@/context/AuthContext';
import { friendlyError } from '@/utils/errors';

const RESEND_SECONDS = 60;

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
      <TextField label="Təsdiq kodu" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="______" autoFocus disabled={busy} />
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

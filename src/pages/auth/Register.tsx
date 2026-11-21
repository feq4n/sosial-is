import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSeo } from '@/hooks/useSeo';
import { Button, ErrorBanner, SuccessBanner, TextField } from '@/components/ui';
import { hasPlacementErrors, PlacementFields, validatePlacement, type Placement, type PlacementErrors } from '@/components/PlacementFields';
import { ALLOWED_EMAIL_DOMAINS } from '@/config/site';
import { isEmailDomainAllowed } from '@/lib/emailDomain';
import { friendlyError } from '@/utils/errors';
import { CAPTCHA_REQUIRED_MESSAGE, Turnstile, useCaptcha } from '@/components/Turnstile';
import { AuthLayout } from './AuthLayout';

interface Form { firstName: string; lastName: string; email: string; password: string; confirm: string }

export default function Register() {
  useSeo('Qeydiyyat', undefined, { noindex: true });
  const { register: signUp } = useAuth();
  const nav = useNavigate();
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>();
  const [placement, setPlacement] = useState<Placement>({ specialty: '', group: '' });
  const [placementErrors, setPlacementErrors] = useState<PlacementErrors>({});
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const cap = useCaptcha();

  const run = handleSubmit(async (v) => {
    setErr('');
    if (hasPlacementErrors(validatePlacement(placement))) return;
    if (cap.missing) { setErr(CAPTCHA_REQUIRED_MESSAGE); return; }
    try {
      const res = await signUp({ firstName: v.firstName, lastName: v.lastName, email: v.email, password: v.password, specialty: placement.specialty, group: placement.group, captchaToken: cap.token ?? undefined });
      // Supabase-də e-poçt təsdiqi aktivdirsə, sessiya təsdiq keçidindən sonra açılır.
      if (res?.needsEmailConfirmation) { setInfo('Hesab yaradıldı. E-poçtunuza göndərilən təsdiq keçidinə klikləyin, sonra daxil olun.'); return; }
      nav('/dashboard', { replace: true });
    } catch (e) { setErr(friendlyError(e)); cap.reset(); }
  });

  const onSubmit = (e: React.FormEvent) => {
    setPlacementErrors(validatePlacement(placement));
    return run(e);
  };

  return (
    <AuthLayout title="Qeydiyyat" text="Tələbə hesabı yaradın. Hər yeni hesab “Tələbə” rolu ilə açılır.">
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Ad" autoComplete="given-name" error={errors.firstName?.message} {...register('firstName', { required: 'Adı yazın', maxLength: { value: 60, message: 'Ən çox 60 simvol' } })} />
          <TextField label="Soyad" autoComplete="family-name" error={errors.lastName?.message} {...register('lastName', { required: 'Soyadı yazın', maxLength: { value: 60, message: 'Ən çox 60 simvol' } })} />
        </div>
        <TextField label="E-poçt ünvanı" type="email" autoComplete="email" error={errors.email?.message} {...register('email', { required: 'E-poçt ünvanını yazın', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'E-poçt ünvanı düzgün deyil' }, validate: (e) => isEmailDomainAllowed(e, ALLOWED_EMAIL_DOMAINS) || `Qeydiyyat yalnız bu e-poçt domenləri üçün açıqdır: ${ALLOWED_EMAIL_DOMAINS.join(', ')}` })} />
        <PlacementFields value={placement} errors={placementErrors} onChange={(v) => { setPlacement(v); setPlacementErrors({}); }} />
        <TextField label="Şifrə" type="password" autoComplete="new-password" hint="Ən azı 8 simvol, hərf və rəqəm" error={errors.password?.message}
          {...register('password', { required: 'Şifrəni yazın', minLength: { value: 8, message: 'Şifrə ən azı 8 simvol olmalıdır' }, validate: (p) => (/[A-Za-zƏəİıÖöÜüŞşÇçĞğ]/.test(p) && /\d/.test(p)) || 'Şifrədə hərf və rəqəm olmalıdır' })} />
        <TextField label="Şifrəni təkrarlayın" type="password" autoComplete="new-password" error={errors.confirm?.message}
          {...register('confirm', { required: 'Şifrəni təkrar yazın', validate: (c) => c === watch('password') || 'Şifrələr eyni deyil' })} />
        <Turnstile onToken={cap.setToken} resetSignal={cap.resetSignal} />
        {err && <ErrorBanner>{err}</ErrorBanner>}
        {info && <SuccessBanner>{info}</SuccessBanner>}
        <Button type="submit" size="lg" loading={isSubmitting} disabled={!!info}>Hesab yarat</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">Artıq hesabınız var? <Link to="/login" className="font-semibold text-brand hover:underline">Daxil olun</Link></p>
    </AuthLayout>
  );
}

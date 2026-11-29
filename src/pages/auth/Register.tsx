import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSeo } from '@/hooks/useSeo';
import { Button, ErrorBanner, TextField } from '@/components/ui';
import { hasPlacementErrors, PlacementFields, validatePlacement, type Placement, type PlacementErrors } from '@/components/PlacementFields';
import { isEmailDomainAllowed } from '@/lib/emailDomain';
import { friendlyError } from '@/utils/errors';
import { CAPTCHA_REQUIRED_MESSAGE, Turnstile, useCaptcha } from '@/components/Turnstile';
import { useAuthRules, useFeatures, useText } from '@/services/siteConfig';
import { AuthLayout } from './AuthLayout';
import { VerifyCodeStep } from './VerifyCodeStep';

interface Form { firstName: string; lastName: string; email: string; password: string; confirm: string }

export default function Register() {
  useSeo('Qeydiyyat', undefined, { noindex: true });
  const { register: signUp } = useAuth();
  const nav = useNavigate();
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>();
  const [placement, setPlacement] = useState<Placement>({ specialty: '', group: '' });
  const [placementErrors, setPlacementErrors] = useState<PlacementErrors>({});
  const [err, setErr] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const cap = useCaptcha();
  const t = useText();
  const { registration } = useFeatures();
  const rules = useAuthRules();

  const run = handleSubmit(async (v) => {
    setErr('');
    if (hasPlacementErrors(validatePlacement(placement, rules))) return;
    if (cap.missing) { setErr(CAPTCHA_REQUIRED_MESSAGE); return; }
    try {
      const res = await signUp({ firstName: v.firstName, lastName: v.lastName, email: v.email, password: v.password, specialty: placement.specialty, group: placement.group, captchaToken: cap.token ?? undefined });
      // Supabase-də e-poçt təsdiqi aktivdirsə, sessiya e-poçta gələn 6 rəqəmli kod təsdiqlənəndən sonra açılır.
      if (res?.needsEmailConfirmation) { cap.reset(); setPendingEmail(v.email.trim()); return; }
      nav('/dashboard', { replace: true });
    } catch (e) { setErr(friendlyError(e)); cap.reset(); }
  });

  const onSubmit = (e: React.FormEvent) => {
    setPlacementErrors(validatePlacement(placement, rules));
    return run(e);
  };

  if (!registration && !pendingEmail) {
    return (
      <AuthLayout title={t('auth.register.title')} text={t('auth.register.closed')}>
        <p className="text-center text-sm text-muted"><Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.login.title')}</Link> · <Link to="/contact" className="font-semibold text-brand hover:underline">{t('page.contact.title')}</Link></p>
      </AuthLayout>
    );
  }

  if (pendingEmail) {
    return (
      <AuthLayout title="E-poçtu təsdiqləyin" text={`${pendingEmail} ünvanına 6 rəqəmli təsdiq kodu göndərildi. Kodu aşağıya yazın, hesabınız açılacaq.`}>
        <VerifyCodeStep email={pendingEmail} onVerified={() => nav('/dashboard', { replace: true })} onBack={() => setPendingEmail('')} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('auth.register.title')} text={t('auth.register.text')}>
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Ad" autoComplete="given-name" error={errors.firstName?.message} {...register('firstName', { required: 'Adı yazın', maxLength: { value: 60, message: 'Ən çox 60 simvol' } })} />
          <TextField label="Soyad" autoComplete="family-name" error={errors.lastName?.message} {...register('lastName', { required: 'Soyadı yazın', maxLength: { value: 60, message: 'Ən çox 60 simvol' } })} />
        </div>
        <TextField label="E-poçt ünvanı" type="email" autoComplete="email" error={errors.email?.message} {...register('email', { required: 'E-poçt ünvanını yazın', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'E-poçt ünvanı düzgün deyil' }, validate: (e) => isEmailDomainAllowed(e, rules.allowedDomains) || `Qeydiyyat yalnız bu e-poçt domenləri üçün açıqdır: ${rules.allowedDomains.join(', ')}` })} />
        <PlacementFields value={placement} errors={placementErrors} onChange={(v) => { setPlacement(v); setPlacementErrors({}); }} />
        <TextField label="Şifrə" type="password" autoComplete="new-password" hint="Ən azı 8 simvol, hərf və rəqəm" error={errors.password?.message}
          {...register('password', { required: 'Şifrəni yazın', minLength: { value: 8, message: 'Şifrə ən azı 8 simvol olmalıdır' }, validate: (p) => (/[A-Za-zƏəİıÖöÜüŞşÇçĞğ]/.test(p) && /\d/.test(p)) || 'Şifrədə hərf və rəqəm olmalıdır' })} />
        <TextField label="Şifrəni təkrarlayın" type="password" autoComplete="new-password" error={errors.confirm?.message}
          {...register('confirm', { required: 'Şifrəni təkrar yazın', validate: (c) => c === watch('password') || 'Şifrələr eyni deyil' })} />
        <Turnstile onToken={cap.setToken} resetSignal={cap.resetSignal} />
        {err && <ErrorBanner>{err}{err === friendlyError({ message: 'registration-rejected' }) && <> <Link to="/contact" className="font-semibold underline">Şöbəyə yazın</Link></>}</ErrorBanner>}
        <Button type="submit" size="lg" loading={isSubmitting}>Hesab yarat</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">Artıq hesabınız var? <Link to="/login" className="font-semibold text-brand hover:underline">Daxil olun</Link></p>
    </AuthLayout>
  );
}

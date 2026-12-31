import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSeo } from '@/hooks/useSeo';
import { Button, ErrorBanner, TextField } from '@/components/ui';
import { friendlyError } from '@/utils/errors';
import { CAPTCHA_REQUIRED_MESSAGE, Turnstile, useCaptcha } from '@/components/Turnstile';
import { useFeatures, useText } from '@/services/siteConfig';
import { AuthLayout } from './AuthLayout';

export default function Login() {
  const t = useText();
  const { registration } = useFeatures();
  useSeo('Daxil ol', undefined, { noindex: true });
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string; password: string }>();
  const [err, setErr] = useState('');
  const cap = useCaptcha();

  const onSubmit = handleSubmit(async (v) => {
    setErr('');
    if (cap.missing) { setErr(CAPTCHA_REQUIRED_MESSAGE); return; }
    try { await login(v.email, v.password, cap.token ?? undefined); nav((loc.state as { from?: string } | null)?.from ?? '/dashboard', { replace: true }); }
    catch (e) { setErr(friendlyError(e)); cap.reset(); }
  });

  return (
    <AuthLayout title={t('auth.login.title')} text={t('auth.login.text')}>
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <TextField label="E-poçt ünvanı" type="email" autoComplete="email" error={errors.email?.message} {...register('email', { required: 'E-poçt ünvanını yazın', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'E-poçt ünvanı düzgün deyil' } })} />
        <TextField label="Şifrə" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password', { required: 'Şifrəni yazın' })} />
        <Link to="/forgot-password" className="-my-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">Şifrəni unutmusunuz?</Link>
        <Turnstile onToken={cap.setToken} resetSignal={cap.resetSignal} />
        {err && <ErrorBanner>{err}</ErrorBanner>}
        <Button type="submit" size="lg" loading={isSubmitting}>{t('auth.login.title')}</Button>
      </form>
      {registration && <p className="mt-6 text-center text-sm text-muted">{t('auth.login.noAccount')} <Link to="/register" className="font-semibold text-brand hover:underline">{t('auth.login.registerLink')}</Link></p>}
    </AuthLayout>
  );
}

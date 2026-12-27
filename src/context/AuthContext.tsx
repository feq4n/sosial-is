import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isConfigured, NotConfiguredError } from '@/lib/supabase';
import { dropCache, readCache, writeCache } from '@/lib/offline';
import { fetchProfile, updateOwnProfile, type ProfileUpdate } from '@/services/profiles';
import { isValidPlacement } from '@/data/timetable';
import { ALLOWED_EMAIL_DOMAINS } from '@/config/site';
import { getSavedConfig } from '@/services/siteConfig';
import { isEmailDomainAllowed } from '@/lib/emailDomain';
import type { AuthUser, Role, UserProfile } from '@/types';

export interface RegisterInput {
  firstName: string; lastName: string; email: string; password: string;
  specialty: string; group: string;
  /** Cloudflare Turnstile tokeni (Supabase Auth → Attack Protection ilə yoxlanılır). */
  captchaToken?: string;
}
export type { ProfileUpdate };

const invalidPlacement = () => Object.assign(new Error('invalid-placement'), { code: 'invalid-placement' });

const rejectedByRoster = (e: unknown) => {
  const x = (typeof e === 'object' && e ? e : {}) as { code?: unknown; message?: unknown };
  return x.code === 'unexpected_failure' || /database error saving new user/i.test(String(x.message ?? ''))
    ? Object.assign(new Error('registration-rejected'), { code: 'registration-rejected' }) : null;
};

/** E-poçt təsdiqi Supabase-də aktivdirsə, qeydiyyatdan sonra sessiya təsdiq keçidinə qədər açılmır. */
export interface RegisterResult { needsEmailConfirmation: boolean }

interface AuthState {
  user: AuthUser | null;
  profile: UserProfile | null;
  role: Role;
  loading: boolean;
  configured: boolean;
  login: (email: string, password: string, captchaToken?: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<RegisterResult>;
  /** Qeydiyyatdan sonra e-poçta gələn 6 rəqəmli kodu təsdiqləyir; uğurlu olarsa sessiya açılır. */
  verifySignupCode: (email: string, code: string) => Promise<void>;
  resendSignupCode: (email: string, captchaToken?: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string, captchaToken?: string) => Promise<void>;
  verifyRecoveryCode: (email: string, code: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  updateProfile: (data: ProfileUpdate) => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth yalnız AuthProvider daxilində istifadə olunur');
  return v;
}

const toAuthUser = (u: User | null | undefined): AuthUser | null => (u ? { uid: u.id, email: u.email ?? null } : null);
const origin = () => (typeof window !== 'undefined' ? window.location.origin : '');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(isConfigured);
  const uidRef = useRef<string | null>(null);

  // Sessiya: ilkin yükləmə, giriş/çıxış və tokenin avtomatik yenilənməsi eyni abunəlikdən gəlir.
  // Qeyd: bu callback daxilində Supabase sorğusu GÖZLƏNİLMİR (kilidlənmənin qarşısı); profil ayrıca effektdə yüklənir.
  useEffect(() => {
    if (!isConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) writeCache('user', toAuthUser(session.user));
      else if (event === 'SIGNED_OUT') dropCache('user');
      const next = toAuthUser(session?.user) ?? (event !== 'SIGNED_OUT' && !navigator.onLine ? readCache<AuthUser>('user') ?? null : null);
      if (next?.uid !== uidRef.current) {
        uidRef.current = next?.uid ?? null;
        setLoading(next !== null); // profil yüklənənə qədər qorunan səhifələr yönləndirməsin
        if (!next) setProfile(null);
      }
      setUser((prev) => (prev?.uid === next?.uid && prev?.email === next?.email ? prev : next));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!isConfigured || !uid) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Keçici şəbəkə xətasında profil bir neçə dəfə təkrar yüklənir; əks halda admin səhvən "icazə yoxdur" görərdi.
    const load = (initial: boolean, attempt = 0): void => {
      fetchProfile(uid)
        .then((p) => { writeCache(`profile:${uid}`, p); if (alive) setProfile(p); if (alive && initial) setLoading(false); })
        .catch(() => {
          if (!alive) return;
          if (attempt < 2) { timer = setTimeout(() => load(initial, attempt + 1), 1000 * (attempt + 1)); return; }
          if (initial) { setProfile((!navigator.onLine && readCache<Awaited<ReturnType<typeof fetchProfile>>>(`profile:${uid}`)) || null); setLoading(false); }
        });
    };
    load(true);
    // Rol admin tərəfindən dəyişdirilibsə, səhifəyə qayıdanda yenilənir (əvvəlki canlı abunəliyin əvəzinə).
    const onVisible = () => { if (document.visibilityState === 'visible') load(false); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [uid]);

  const value = useMemo<AuthState>(() => ({
    user,
    profile,
    // Rol yalnız serverdən oxunan profildən gəlir; interfeys üçün istifadə olunur,
    // həqiqi icazələr Postgres RLS siyasətləri ilə serverdə yoxlanılır.
    role: profile?.role ?? 'student',
    loading,
    configured: isConfigured,
    async login(email, password, captchaToken) {
      if (!isConfigured) throw new NotConfiguredError();
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, ...(captchaToken ? { options: { captchaToken } } : {}) });
      if (error) throw error;
    },
    async register(input) {
      if (!isConfigured) throw new NotConfiguredError();
      // Admin qaydaları (Görünüş → Qeydiyyat); domen siyahısı boşdursa env dəyəri qüvvədədir. Seçilmiş ixtisas/qrup cütü həmişə düzgün olmalıdır.
      const rules = getSavedConfig().auth;
      const domains = rules.allowedDomains.length ? rules.allowedDomains : ALLOWED_EMAIL_DOMAINS;
      if (input.group ? !isValidPlacement(input.specialty, input.group) : (rules.requireGroup || (rules.requireSpecialty && !input.specialty))) throw invalidPlacement();
      if (!isEmailDomainAllowed(input.email, domains)) throw Object.assign(new Error('email-domain-not-allowed'), { code: 'email-domain-not-allowed' });
      // Profil sətri verilənlər bazasındakı tətik ilə yaranır; rol həmişə "student"-dir (metadata-dan oxunmur).
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          emailRedirectTo: `${origin()}/login`,
          ...(input.captchaToken ? { captchaToken: input.captchaToken } : {}),
          data: {
            first_name: input.firstName.trim(),
            last_name: input.lastName.trim(),
            specialty: input.specialty,
            group: input.group,
          },
        },
      });
      const rejected = rejectedByRoster(error);
      if (rejected) {
        void Promise.resolve(supabase.rpc('log_registration_rejected', {
          p_first: input.firstName.trim(), p_last: input.lastName.trim(), p_group: input.group, p_email: input.email.trim(),
        })).then(() => undefined, () => undefined);
        throw rejected;
      }
      if (error) throw error;
      // E-poçt təsdiqi aktivdirsə, mövcud e-poçt xəta vermir, lakin identities boş qayıdır.
      if (data.user && data.user.identities?.length === 0) throw { code: 'user_already_exists', message: 'user_already_exists' };
      return { needsEmailConfirmation: !data.session };
    },
    async verifySignupCode(email, code) {
      if (!isConfigured) throw new NotConfiguredError();
      const token = code.replace(/\s/g, '');
      if (!/^\d{6}$/.test(token)) throw Object.assign(new Error('otp-invalid'), { code: 'otp_invalid' });
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'signup' });
      if (error) throw error;
    },
    async resendSignupCode(email, captchaToken) {
      if (!isConfigured) throw new NotConfiguredError();
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), ...(captchaToken ? { options: { captchaToken } } : {}) });
      if (error) throw error;
    },
    async logout() {
      dropCache('user');
      if (isConfigured) await supabase.auth.signOut();
    },
    async resetPassword(email, captchaToken) {
      if (!isConfigured) throw new NotConfiguredError();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${origin()}/reset-password`, ...(captchaToken ? { captchaToken } : {}) });
      if (error) throw error;
    },
    async verifyRecoveryCode(email, code) {
      if (!isConfigured) throw new NotConfiguredError();
      const token = code.replace(/\s/g, '');
      if (!/^\d{6}$/.test(token)) throw Object.assign(new Error('otp-invalid'), { code: 'otp_invalid' });
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'recovery' });
      if (error) throw error;
    },
    async updatePassword(password) {
      if (!isConfigured) throw new NotConfiguredError();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
    async updateProfile(data) {
      if (!isConfigured || !user) throw new NotConfiguredError();
      if ((data.specialty !== undefined || data.group !== undefined) && !isValidPlacement(data.specialty ?? '', data.group ?? '')) throw invalidPlacement();
      setProfile(await updateOwnProfile(user.uid, data));
    },
  }), [user, profile, loading]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

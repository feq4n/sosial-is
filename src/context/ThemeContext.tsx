import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_DARK, DEFAULT_LIGHT } from '@/lib/siteConfig';
import { useSiteConfig } from '@/services/siteConfig';

export type ThemePreference = 'light' | 'dark' | 'system';
type Theme = 'light' | 'dark';

const KEY = 'sosial-is-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

interface ThemeValue {
  /** İstifadəçinin seçimi (light | dark | system). */
  preference: ThemePreference;
  /** Faktiki tətbiq olunan tema (system olduqda cihazın seçimi). */
  theme: Theme;
  setPreference: (p: ThemePreference) => void;
}

const Ctx = createContext<ThemeValue | null>(null);

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme yalnız ThemeProvider daxilində istifadə olunur');
  return v;
}

/** İstifadəçinin öz seçimi yoxdursa (ilk ziyarət) adminin təyin etdiyi standart rejim (system | light | dark) işləyir. */
function readPreference(fallback: ThemePreference): ThemePreference {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : fallback;
  } catch { return fallback; }
}

const hasOwnChoice = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark'; } catch { return false; } }

const systemTheme = (): Theme => (typeof window !== 'undefined' && window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light');

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { theme: cfg } = useSiteConfig();
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readPreference(cfg.defaultMode));
  const [system, setSystem] = useState<Theme>(systemTheme);

  // Admin standart rejimi sonradan dəyişəndə (və ya konfiqurasiya gec yüklənəndə) istifadəçi özü seçməyibsə izləyir.
  useEffect(() => { if (!hasOwnChoice()) setPreferenceState(cfg.defaultMode); }, [cfg.defaultMode]);

  // Cihaz teması dəyişəndə (yalnız «system» seçilibsə təsir edir)
  useEffect(() => {
    const mq = window.matchMedia?.(DARK_QUERY);
    if (!mq?.addEventListener) return;
    const on = () => setSystem(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const theme: Theme = preference === 'system' ? system : preference;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    const color = theme === 'dark' ? (cfg.dark.bg ?? DEFAULT_DARK.bg) : (cfg.light.brand ?? DEFAULT_LIGHT.brand);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [theme, cfg.dark.bg, cfg.light.brand]);

  const setPreference = useCallback((p: ThemePreference) => {
    setPreferenceState(p);
    try {
      if (p === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p);
    } catch { /* brauzer saxlama qadağandır */ }
  }, []);

  const value = useMemo(() => ({ preference, theme, setPreference }), [preference, theme, setPreference]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

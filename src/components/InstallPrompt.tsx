import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bell, CalendarDays, Download, X, Zap } from 'lucide-react';
import { Button } from '@/components/ui';

/** Chrome-un `beforeinstallprompt` hadisəsi (hələ standart tipdə yoxdur). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'adpk-install-dismissed';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 8000;
const BENEFITS = [
  { icon: Zap, text: 'Ana ekrandan bir toxunuşla açılır' },
  { icon: CalendarDays, text: 'Dərs cədvəli həmişə əlinizdə' },
  { icon: Bell, text: 'Elan və bildirişlər tez çatır' },
];

const snoozed = () => {
  try { const t = Number(localStorage.getItem(DISMISS_KEY)); return Number.isFinite(t) && t > 0 && Date.now() - t < SNOOZE_MS; } catch { return false; }
};
const snooze = () => { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* məxfi rejim */ } };
const isInstalled = () => typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/**
 * Chrome (Android/masaüstü) saytı tətbiq kimi quraşdırmağa icazə verəndə qısa bir pop-up göstərir.
 * Quraşdırılıbsa, istifadəçi “İndi yox” deyibsə (14 gün) və ya brauzer bu imkanı vermirsə (Safari, Firefox) heç nə göstərilmir.
 */
export function InstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const installRef = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (isInstalled()) return;
    let timer: number | undefined;
    const onPrompt = (e: Event) => {
      e.preventDefault(); // Chrome-un öz mini-paneli çıxmasın, bizimki çıxsın
      setEvent(e as BeforeInstallPromptEvent);
      if (!snoozed()) timer = window.setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    };
    const onInstalled = () => { setOpen(false); setEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  const later = useCallback(() => { snooze(); setOpen(false); }, []);
  const install = useCallback(async () => {
    if (!event) return;
    setOpen(false);
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'dismissed') snooze();
    } catch { /* hadisə artıq istifadə olunub */ }
    setEvent(null); // hadisə yalnız bir dəfə istifadə oluna bilər
  }, [event]);

  const visible = open && !!event;
  useEffect(() => {
    if (!visible) return;
    installRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') later(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, later]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div className="fixed inset-0 z-[60] grid place-items-end bg-overlay p-0 sm:place-items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && later()}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="install-title" aria-describedby="install-text"
            className="relative w-full overflow-hidden rounded-t-3xl bg-surface shadow-pop sm:max-w-sm sm:rounded-3xl"
            initial={reduce ? false : { y: 56, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? undefined : { y: 32, opacity: 0, scale: 0.98 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}>
            <div className="relative grid place-items-center overflow-hidden bg-gradient-to-br from-brand to-brand/75 px-6 pb-9 pt-8">
              <span aria-hidden className="absolute -left-8 -top-10 size-32 rounded-full bg-white/10" />
              <span aria-hidden className="absolute -bottom-12 -right-6 size-36 rounded-full bg-white/10" />
              <motion.div className="relative grid size-20 place-items-center rounded-[1.4rem] bg-white shadow-pop"
                initial={reduce ? false : { scale: 0.6, rotate: -8 }} animate={reduce ? undefined : { scale: 1, rotate: 0, y: [0, -6, 0] }}
                transition={reduce ? undefined : { scale: { type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }, rotate: { type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }, y: { duration: 3, repeat: Infinity, ease: 'easeInOut', delay: 0.6 } }}>
                <img src="/icon-192.png" alt="" width={64} height={64} className="size-16 rounded-2xl" />
              </motion.div>
              <button type="button" onClick={later} aria-label="Bağla" className="absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"><X className="size-5" /></button>
            </div>

            <div className="px-6 pb-6 pt-5 text-center">
              <h2 id="install-title" className="text-xl font-extrabold">Tətbiqi quraşdırın</h2>
              <p id="install-text" className="mt-1.5 text-sm text-muted">Sosial İş saytını ana ekranınıza əlavə edin, ayrıca tətbiq kimi işləsin.</p>

              <ul className="mt-5 grid gap-2.5 text-left">
                {BENEFITS.map(({ icon: Icon, text }, i) => (
                  <motion.li key={text} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm font-medium"
                    initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.08, duration: 0.3 }}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><Icon className="size-4.5" aria-hidden /></span>{text}
                  </motion.li>
                ))}
              </ul>

              <div className="mt-6 grid gap-2">
                <Button ref={installRef} size="lg" className="w-full" onClick={() => void install()}><Download className="size-4" aria-hidden />Quraşdır</Button>
                <Button variant="ghost" className="w-full" onClick={later}>İndi yox</Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

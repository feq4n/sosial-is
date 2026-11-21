import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Modal } from '@/components/ui';

/** Chrome-un `beforeinstallprompt` hadisəsi (hələ standart tipdə yoxdur). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'adpk-install-dismissed';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 8000;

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

  return (
    <Modal open={open && !!event} onClose={later} title="Sosial İş tətbiqini quraşdırın">
      <div className="flex items-start gap-4">
        <img src="/icon-192.png" alt="" className="size-14 shrink-0 rounded-2xl" width={56} height={56} />
        <p className="text-muted">Saytı telefonunuza və ya kompüterinizə tətbiq kimi əlavə edin: ana ekrandan bir toxunuşla açılır, ayrıca pəncərədə işləyir və dərs cədvəli, elan və bildirişlərə daha tez çatırsınız.</p>
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={later}>İndi yox</Button>
        <Button onClick={() => void install()}><Download className="size-4" aria-hidden />Quraşdır</Button>
      </div>
    </Modal>
  );
}

import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { dropCache, readCache, saveForOffline, writeCache } from '@/lib/offline';

type InstallEvent = Event & { prompt: () => Promise<unknown> };

export function InstallApp({ token }: { token: string }) {
  const [event, setEvent] = useState<InstallEvent>();
  const flag = `installed:${token}`;
  const [installed, setInstalled] = useState(() => (window.matchMedia?.('(display-mode: standalone)').matches ?? false) || readCache<boolean>(flag) === true);
  const hide = () => { writeCache(flag, true); setInstalled(true); };
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const old = link?.getAttribute('href');
    // Brauzer quraşdırma təklif edirsə, tətbiq silinib və ya hələ yoxdur
    const offer = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); dropCache(`installed:${token}`); setInstalled(false); };
    const done = () => { writeCache(`installed:${token}`, true); setInstalled(true); };
    if (window.matchMedia?.('(display-mode: standalone)').matches) done();
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', done);
    link?.setAttribute('href', `/api/manifest?t=${encodeURIComponent(token)}`);
    void saveForOffline().catch(() => {});
    // Android Chrome: brauzerdən açanda da quraşdırılıb-quraşdırılmadığını bildirir
    const related = (navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }).getInstalledRelatedApps;
    void related?.call(navigator).then((apps) => { if (apps.length) done(); }, () => {});
    return () => {
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', done);
      if (link && old) link.setAttribute('href', old);
    };
  }, [token]);
  if (installed) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <Card className="mb-3 grid gap-2 p-4">
      <p className="font-black">Testləri telefona tətbiq kimi əlavə edin</p>
      {event ? (
        <Button onClick={() => { void event.prompt(); setEvent(undefined); }}>Tətbiqi quraşdır</Button>
      ) : (
        <p className="text-sm text-muted">{ios ? 'Safari-də “Paylaş” düyməsinə, sonra “Ana ekrana əlavə et” seçin.' : 'Chrome-da ⋮ menyusunu açıb “Tətbiqi quraşdır” və ya “Əsas ekrana əlavə et” seçin.'}</p>
      )}
      <button type="button" className="justify-self-start text-sm text-muted underline" onClick={hide}>Artıq quraşdırmışam</button>
    </Card>
  );
}

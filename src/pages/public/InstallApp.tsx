import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { saveForOffline } from '@/lib/offline';

type InstallEvent = Event & { prompt: () => Promise<unknown> };

export function InstallApp({ token }: { token: string }) {
  const [event, setEvent] = useState<InstallEvent>();
  const [installed, setInstalled] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches ?? false);
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const old = link?.getAttribute('href');
    const offer = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', done);
    link?.setAttribute('href', `/api/manifest?t=${encodeURIComponent(token)}`);
    void saveForOffline().catch(() => {});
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
    </Card>
  );
}

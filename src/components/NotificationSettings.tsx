import { useCallback, useEffect, useState } from 'react';
import { BellRing, Mail } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { Button, Card } from '@/components/ui';
import { currentPushState, disablePush, enablePush, showLocalTest, type PushState } from '@/lib/push';
import { deletePushSubscription, getPrefs, savePrefs, savePushSubscription, sendTestNotification } from '@/services/notifications';
import { friendlyError } from '@/utils/errors';
import { isConfigured } from '@/lib/supabase';
import { setSoundEnabled, soundEnabled } from '@/lib/tabBadge';

const pushHint: Record<PushState, string> = {
  unsupported: 'Bu brauzer push bildirişlərini dəstəkləmir (iPhone-da saytı əvvəlcə "Əsas ekrana əlavə et" edin).',
  unconfigured: 'Push bildirişləri hələ quraşdırılmayıb.',
  denied: 'Brauzerdə bildiriş icazəsi bağlıdır. Sayt ayarlarından icazə verib yenidən cəhd edin.',
  off: 'Sayt bağlı olsa da yeni mesaj və cavab telefonunuza və ya kompüterinizə bildiriş kimi gəlsin.',
  on: 'Bu cihazda push bildirişləri aktivdir.',
};

/** Push (bu cihaz) və e-poçt bildirişlərini açıb-bağlamaq. Seçimlər serverdə (notification_prefs) saxlanılır. */
export function NotificationSettings() {
  const { user } = useAuth();
  const toast = useToast();
  const [push, setPush] = useState<PushState>('off');
  const [emailOn, setEmailOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(soundEnabled);

  const load = useCallback(() => {
    void currentPushState().then(setPush);
    if (isConfigured) getPrefs().then((p) => setEmailOn(p.email)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  if (!user) return null;

  const togglePush = async () => {
    setBusy(true);
    try {
      if (push === 'on') {
        const endpoint = await disablePush();
        if (endpoint) await deletePushSubscription(endpoint);
        await savePrefs(user.uid, { push: false });
        toast.success('Push bildirişləri söndürüldü');
      } else {
        const keys = await enablePush();
        if (!keys) { setPush(await currentPushState()); toast.error('Bildiriş icazəsi verilmədi'); return; }
        await savePushSubscription(keys, navigator.userAgent);
        await savePrefs(user.uid, { push: true });
        toast.success('Push bildirişləri aktivdir');
      }
      setPush(await currentPushState());
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  const toggleEmail = async () => {
    const next = !emailOn;
    setEmailOn(next); setBusy(true);
    try { await savePrefs(user.uid, { email: next }); toast.success(next ? 'E-poçt bildirişləri açıldı' : 'E-poçt bildirişləri söndürüldü'); }
    catch (e) { setEmailOn(!next); toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  // 1) yerli test (cihaz), 2) serverdən test (tam zəncir). Yalnız birincisi çıxırsa problem serverdədir.
  const test = async () => {
    setBusy(true);
    try {
      const local = await showLocalTest();
      if (!local) { toast.error('Cihaz bildiriş göstərə bilmir: brauzer/telefon ayarlarında Sosial İş üçün bildirişlərə icazə verin.'); return; }
      await sendTestNotification();
      toast.info('Test göndərildi: 1 yerli, 1 serverdən bildiriş gəlməlidir (bir neçə saniyə).');
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  const toggleSound = () => { const next = !sound; setSound(next); setSoundEnabled(next); };

  const canPush = push === 'on' || push === 'off';

  return (
    <Card className="mb-4 grid gap-4 p-4 sm:grid-cols-2" aria-label="Bildiriş seçimləri">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><BellRing className="size-5" aria-hidden /></div>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Brauzer bildirişi</p>
          <p className="text-sm text-muted">{pushHint[push]}</p>
          {canPush && <Button className="mt-2" size="sm" variant={push === 'on' ? 'secondary' : 'primary'} disabled={busy} onClick={togglePush}>{push === 'on' ? 'Söndür' : 'Aktiv et'}</Button>}
          {push === 'on' && <Button className="ml-2 mt-2" size="sm" variant="ghost" disabled={busy} onClick={test}>Test göndər</Button>}
        </div>
      </div>
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Mail className="size-5" aria-hidden /></div>
        <div className="min-w-0 flex-1">
          <p className="font-bold">E-poçt bildirişi</p>
          <p className="text-sm text-muted">Yeni mesaj və ya cavab gələndə hesabınızın e-poçtuna xəbər göndərilir.</p>
          <Button className="mt-2" size="sm" variant={emailOn ? 'secondary' : 'primary'} disabled={busy} onClick={toggleEmail}>{emailOn ? 'Söndür' : 'Aktiv et'}</Button>
          <Button className="ml-2 mt-2" size="sm" variant="ghost" onClick={toggleSound} aria-pressed={sound}>{sound ? 'Səs: açıq' : 'Səs: bağlı'}</Button>
        </div>
      </div>
    </Card>
  );
}

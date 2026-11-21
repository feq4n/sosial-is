import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { enablePush, pushSupported, VAPID_PUBLIC_KEY } from '@/lib/push';
import { isConfigured } from '@/lib/supabase';
import { getPrefs, savePushSubscription } from '@/services/notifications';

/**
 * Push abunəsi BRAUZERƏ yox, HESABA bağlıdır. Eyni cihazda hesab dəyişəndə (məs. tələbə -> əməkdaş) yeni hesab
 * abunəni sahiblənməlidir, yoxsa mesaj bildirişi köhnə hesaba gedər. İcazə artıq verilibsə və istifadəçi push-u
 * söndürməyibsə, giriş edən hesaba bu cihazın abunəsi səssizcə yazılır (icazə pəncərəsi çıxmır).
 */
export function usePushSync() {
  const { user } = useAuth();
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || !isConfigured || !pushSupported() || !VAPID_PUBLIC_KEY || Notification.permission !== 'granted') return;
    let alive = true;
    (async () => {
      const prefs = await getPrefs();
      if (!alive || !prefs.push) return;
      const keys = await enablePush();
      if (keys && alive) await savePushSubscription(keys, navigator.userAgent);
    })().catch(() => { /* səssiz: istifadəçi düyməni əl ilə də basa bilər */ });
    return () => { alive = false; };
  }, [uid]);
}

/** Web Push üçün brauzer köməkçiləri. VAPID açıq açarı VITE_VAPID_PUBLIC_KEY-dən oxunur (məxfi deyil). */
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || '';

export type PushState = 'unsupported' | 'unconfigured' | 'denied' | 'off' | 'on';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const padded = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export interface PushKeys { endpoint: string; p256dh: string; auth: string }

const toB64Url = (buf: ArrayBuffer | null) => {
  if (!buf) return '';
  let s = ''; new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export function extractKeys(sub: PushSubscription): PushKeys {
  return { endpoint: sub.endpoint, p256dh: toB64Url(sub.getKey('p256dh')), auth: toB64Url(sub.getKey('auth')) };
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  return existing ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function currentPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'unconfigured';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
  } catch { return 'off'; }
}

/** İcazə istəyir və abunə yaradır. İcazə verilməzsə null qaytarır. */
export async function enablePush(): Promise<PushKeys | null> {
  if (!pushSupported() || !VAPID_PUBLIC_KEY) return null;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return null;
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
  return extractKeys(sub);
}

/** Cihazdakı abunəni ləğv edir və endpoint-i qaytarır (serverdən silmək üçün). */
export async function disablePush(): Promise<string | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return null;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  return endpoint;
}

/** Yalnız cihazı yoxlayır (server olmadan): service worker və əməliyyat sistemi bildiriş göstərə bilir? */
export async function showLocalTest(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await registration();
  await navigator.serviceWorker.ready;
  await reg.showNotification('Yerli test', { body: 'Cihaz bildiriş göstərə bilir.', icon: '/icon-192.png', tag: 'local-test' });
  return true;
}

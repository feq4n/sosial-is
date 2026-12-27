/** Offline rejim üçün cihaz yaddaşı. */
export function readCache<T>(key: string): T | undefined {
  try { const raw = localStorage.getItem(`offline:${key}`); return raw ? (JSON.parse(raw) as T) : undefined; } catch { return undefined; }
}
export function writeCache(key: string, value: unknown): void {
  try { localStorage.setItem(`offline:${key}`, JSON.stringify(value)); } catch { /* yaddaş dolub */ }
}
export const isNetworkError = (e: unknown) => !navigator.onLine || /fetch|network|load failed/i.test(String((e as { message?: unknown } | null)?.message ?? ''));
const SLOW = 6000;
/** Şəbəkə alınmayanda və ya çox ləng olanda sonuncu uğurlu nəticəni qaytarır. */
export async function withCache<T>(key: string, load: () => Promise<T>, usable: (e: unknown) => boolean = () => true): Promise<T> {
  const saved = readCache<T>(key);
  const fresh = load().then((value) => { writeCache(key, value); return value; });
  if (saved === undefined) return fresh;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<T>((done) => { timer = setTimeout(() => done(saved), SLOW); });
  try { return await Promise.race([fresh, slow]); }
  catch (e) { if (usable(e)) return saved; throw e; }
  finally { clearTimeout(timer); }
}
async function offlineFiles(): Promise<string[]> {
  try {
    const res = await fetch('/offline-files.json', { cache: 'no-store' });
    const list: unknown = res.ok ? await res.json() : [];
    return Array.isArray(list) ? list.map((path) => new URL(String(path), location.origin).href) : [];
  } catch { return []; }
}
/** Test və imtahan səhifələrinin fayllarını service worker-ə saxlatdırır; hamısı saxlanıbsa true qaytarır. */
export async function saveForOffline(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !navigator.onLine) return false;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const loaded = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/assets/`));
  const files = [...new Set([...(await offlineFiles()), ...loaded])];
  void navigator.storage?.persist?.().catch(() => false);
  return new Promise((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => { channel.port1.close(); done(e.data === true); };
    reg.active?.postMessage({ type: 'offline', files }, [channel.port2]);
  });
}
export function dropCache(key: string): void {
  try { localStorage.removeItem(`offline:${key}`); } catch { /* əhəmiyyətsiz */ }
}

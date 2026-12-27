/** Offline rejim üçün cihaz yaddaşı. */
export function readCache<T>(key: string): T | undefined {
  try { const raw = localStorage.getItem(`offline:${key}`); return raw ? (JSON.parse(raw) as T) : undefined; } catch { return undefined; }
}
export function writeCache(key: string, value: unknown): void {
  try { localStorage.setItem(`offline:${key}`, JSON.stringify(value)); } catch { /* yaddaş dolub */ }
}
/** Şəbəkə alınmayanda sonuncu uğurlu nəticəni qaytarır. */
export async function withCache<T>(key: string, load: () => Promise<T>): Promise<T> {
  try { const value = await load(); writeCache(key, value); return value; }
  catch (e) { const saved = readCache<T>(key); if (saved === undefined) throw e; return saved; }
}
/** Test səhifəsinin fayllarını service worker-ə saxlatdırır. */
export async function saveForOffline(): Promise<void> {
  if (!('serviceWorker' in navigator) || !navigator.onLine) return;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const files = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/assets/`));
  reg.active?.postMessage({ type: 'offline', files });
}
export function dropCache(key: string): void {
  try { localStorage.removeItem(`offline:${key}`); } catch { /* əhəmiyyətsiz */ }
}

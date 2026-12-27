import { useEffect, useState } from 'react';
import { saveForOffline } from '@/lib/offline';

export function OfflineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const change = () => setOnline(navigator.onLine);
    window.addEventListener('online', change);
    window.addEventListener('offline', change);
    return () => {
      window.removeEventListener('online', change);
      window.removeEventListener('offline', change);
    };
  }, []);
  useEffect(() => {
    let live = true;
    if (online) saveForOffline().then((ok) => { if (live) setReady(ok); }, () => {});
    return () => { live = false; };
  }, [online]);
  if (online && !ready) return null;
  return (
    <p role="status" className="mb-3 rounded-xl border border-line px-4 py-2 text-sm text-muted">
      {online ? 'İnternetsiz istifadəyə hazırdır.' : 'İnternet yoxdur. Cihazda saxlanan məlumat göstərilir.'}
    </p>
  );
}

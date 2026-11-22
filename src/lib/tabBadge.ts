const SOUND_KEY = 'sosial-is:notify-sound';

export const soundEnabled = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };
export const setSoundEnabled = (on: boolean) => { try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* yaddaş əlçatan deyil */ } };

const PREFIX_RE = /^\(\d+\+?\) /;
export const stripBadge = (t: string) => t.replace(PREFIX_RE, '');
export const withBadge = (t: string, n: number) => (n > 0 ? `(${n > 99 ? '99+' : n}) ${stripBadge(t)}` : stripBadge(t));

let observer: MutationObserver | null = null;
let current = 0;

/** Sekmə başlığına oxunmamış sayı əlavə edir: "(3) Mesajlar · Sosial İş". Səhifə başlığı dəyişəndə (useSeo) say qorunur. */
export function setTitleBadge(n: number) {
  if (typeof document === 'undefined') return;
  current = n;
  const apply = () => {
    const next = withBadge(document.title, current);
    if (next !== document.title) document.title = next;
  };
  apply();
  if (!observer) {
    const el = document.querySelector('title');
    if (el) { observer = new MutationObserver(apply); observer.observe(el, { childList: true, characterData: true, subtree: true }); }
  }
}

export function clearTitleBadge() {
  current = 0;
  if (typeof document !== 'undefined') document.title = stripBadge(document.title);
  observer?.disconnect();
  observer = null;
}

let audio: AudioContext | null = null;
/** Yüngül, qısa "tık" səsi. Brauzer avtomatik səsə icazə verməzsə səssizcə keçilir. */
export function playBeep() {
  if (!soundEnabled() || typeof window === 'undefined') return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === 'suspended') void audio.resume();
    const t = audio.currentTime;
    const osc = audio.createOscillator(); const gain = audio.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(880, t); osc.frequency.exponentialRampToValueAtTime(660, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + 0.2);
  } catch { /* səs məcburi deyil */ }
}

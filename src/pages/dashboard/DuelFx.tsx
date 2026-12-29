import { useEffect, useState, type CSSProperties } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button, cx } from '@/components/ui';
import { AVATARS, stored } from '@/services/duel';
import './duel-fx.css';

/* ---------- Səs (fayl yoxdur, WebAudio ilə) ---------- */
let audio: AudioContext | null = null;
/** Brauzer səsə yalnız istifadəçi toxunuşundan sonra icazə verir. */
export function unlockSound() {
  try { audio ||= new AudioContext(); void audio.resume(); } catch { /* səs yoxdur */ }
}
const TUNES = {
  tick: [880],
  good: [523, 659, 784],
  bad: [220, 165],
  win: [523, 659, 784, 1047, 784, 1047],
};
export function playSound(kind: keyof typeof TUNES) {
  if (!audio || audio.state !== 'running' || stored.get('duel-sound') === 'off') return;
  const start = audio.currentTime;
  TUNES[kind].forEach((freq, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    const at = start + i * 0.11;
    osc.type = kind === 'bad' ? 'sawtooth' : 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.07, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
    osc.connect(gain).connect(audio!.destination);
    osc.start(at);
    osc.stop(at + 0.17);
  });
}

/* ---------- Rulet çarxı ---------- */
const SLICES = ['❓', '❤️', '🎯', '⏱️', '🛡️', '🎲', '🔍', '👑'];
export function Wheel({ size = 160, fast = false }: { size?: number; fast?: boolean }) {
  return (
    <div className="duel-wheel-wrap" style={{ '--wheel': `${size}px` } as CSSProperties} aria-hidden="true">
      <span className="duel-wheel-pointer" />
      <div className={cx('duel-wheel', fast && 'is-fast')}>
        {SLICES.map((s, i) => <span key={s} style={{ transform: `rotate(${i * 45 + 22.5}deg)` }}><b>{s}</b></span>)}
      </div>
      <span className="duel-wheel-hub">?</span>
    </div>
  );
}

/** Raund başlayanda ~1 saniyəlik keçid; toxunuşları bloklamır. */
export function RoundIntro({ round }: { round: number }) {
  return (
    <div className="duel-round-intro" aria-hidden="true">
      <Wheel size={112} fast />
      <p className="text-2xl font-black text-ink">Raund {round}</p>
    </div>
  );
}

/* ---------- Effektlər ---------- */
const COLORS = ['#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#a855f7', '#ef4444'];
export function Confetti() {
  return (
    <div className="duel-confetti" aria-hidden="true">
      {Array.from({ length: 70 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 14) * 0.13}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
      ))}
    </div>
  );
}

export function ResultBurst({ lost }: { lost: number }) {
  return (
    <div className={cx('duel-burst', lost > 0 ? 'is-bad' : 'is-good')} aria-hidden="true">
      {lost > 0
        ? <b>💔 −{lost}</b>
        : <><b>✨</b>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${i * (360 / 14)}deg` } as CSSProperties} />)}</>}
    </div>
  );
}

/* ---------- Yığcam avatar seçimi ---------- */
export function AvatarPicker({ value, onPick }: { value: string; onPick: (a: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="mx-auto flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1.5 pr-3 text-sm font-bold text-ink">
        <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-lg" aria-hidden="true">{value || '🙂'}</span>
        {value ? 'Avatarı dəyiş' : 'Avatar seç'}
        <ChevronDown className={cx('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="duel-avatar-tray mt-2 flex snap-x gap-2 overflow-x-auto p-1" role="group" aria-label="Avatar seç">
          {AVATARS.map((a) => (
            <button key={a} type="button" aria-pressed={a === value} onClick={() => { onPick(a); setOpen(false); }}
              className={cx('grid size-12 shrink-0 snap-start place-items-center rounded-2xl border text-2xl active:scale-95', a === value ? 'border-brand bg-brand-soft ring-2 ring-brand' : 'border-line bg-surface')}>{a}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- İlk dəfə üçün izah ---------- */
const STEPS = [
  { art: null, title: 'Sonuncu qalan qalibdir', text: 'Hamıya eyni sual gəlir. Cavab vermək üçün 20 saniyən var.' },
  { art: '❤️❤️💔', title: 'Canını qoru', text: 'Səhv cavab versən və ya gecikəsən, 1 can itirirsən. Canın bitsə, oyunu izləyirsən.' },
  { art: '🔍⏱️🎲🛡️🎯', title: 'Gücləndiricilər', text: 'İpucu, əlavə vaxt, risk, qorunma və nişan. Hər biri oyunda 1 dəfə işləyir. Cavabdan əvvəl seç.' },
  { art: '🤝', title: 'Dostlarını çağır', text: 'Otaq kodunu göndər. Oyun bitəndən sonra eyni otaqda yenidən oynaya bilərsiniz.' },
];
export function Tutorial() {
  const [step, setStep] = useState(() => (stored.get('duel-tutorial') ? -1 : 0));
  const close = () => { stored.set('duel-tutorial', '1'); unlockSound(); setStep(-1); };
  useEffect(() => {
    if (step < 0) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (step < 0) return null;
  const s = STEPS[step]!;
  const last = step === STEPS.length - 1;
  return (
    <div className="duel-tutorial" role="dialog" aria-modal="true" aria-labelledby="duel-tutorial-title">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-center shadow-card">
        <div key={step} className="duel-tutorial-step">
          <div className="grid h-40 place-items-center">{s.art ? <span className="text-4xl">{s.art}</span> : <Wheel size={144} />}</div>
          <h2 id="duel-tutorial-title" className="text-xl font-black text-ink">{s.title}</h2>
          <p className="mt-2 min-h-[72px] text-sm leading-6 text-muted">{s.text}</p>
        </div>
        <div className="my-4 flex justify-center gap-1.5" aria-label={`Addım ${step + 1}/${STEPS.length}`}>
          {STEPS.map((x, i) => <span key={x.title} className={cx('h-1.5 rounded-full transition-all', i === step ? 'w-6 bg-brand' : 'w-1.5 bg-surface-2')} />)}
        </div>
        <Button autoFocus className="w-full" size="lg" onClick={() => (last ? close() : setStep(step + 1))}>{last ? 'Oynamağa başla' : 'Növbəti'}</Button>
        {!last && <button type="button" onClick={close} className="mt-2 min-h-11 px-4 text-sm font-semibold text-muted">Keç</button>}
      </div>
    </div>
  );
}

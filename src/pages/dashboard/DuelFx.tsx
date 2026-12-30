import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { Button, cx } from '@/components/ui';
import { AVATARS, stored, type DuelPower } from '@/services/duel';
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
export function Wheel({ size = 160, fast = false, slices = SLICES, hub = '?' }: { size?: number; fast?: boolean; slices?: string[]; hub?: string }) {
  return (
    <div className="duel-wheel-wrap" style={{ '--wheel': `${size}px` } as CSSProperties} aria-hidden="true">
      <span className="duel-wheel-pointer" />
      <div className={cx('duel-wheel', fast && 'is-fast')}>
        {slices.map((s, i) => <span key={i} style={{ transform: `rotate(${i * 45 + 22.5}deg)` }}><b>{s}</b></span>)}
      </div>
      <span className="duel-wheel-hub">{hub}</span>
    </div>
  );
}

/** Raund çarxı: fırlanır, yavaşlayır və oxun altında raund nömrəsində dayanır. Yer tutur, sualı örtmür. */
export function RoundWheel({ round, delay = 0, max = Infinity }: { round: number; delay?: number; max?: number }) {
  return (
    <div className="duel-rwheel" aria-hidden="true">
      <span className="duel-wheel-pointer" />
      <div className="duel-rwheel-disc" style={{ animationDelay: `${delay}s` }}>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} style={{ transform: `rotate(${i * 45}deg)` }}><b>{round + i > max ? '🏁' : round + i}</b></span>
        ))}
      </div>
    </div>
  );
}

/** 3-2-1 və avatarların səhnəyə düşməsi. Yalnız ekranın yuxarısında görünür, toxunuşu keçirir. */
export function Countdown({ avatars }: { avatars: string[] }) {
  return createPortal(
    <div className="duel-countdown" aria-hidden="true">
      <div className="duel-count">{[3, 2, 1].map((n, i) => <b key={n} style={{ animationDelay: `${i * 0.6}s` }}>{n}</b>)}</div>
      <div className="duel-stage">
        {avatars.map((a, i) => <span key={i} style={{ animationDelay: `${(i * 0.08).toFixed(2)}s` }}>{a}</span>)}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Gücləndiricilər ---------- */
export const POWERS: { id: DuelPower; icon: string; label: string; info: string }[] = [
  { id: 'hint', icon: '🔍', label: 'İpucu', info: 'Rəqiblərin seçimini göstərir' },
  { id: 'time', icon: '⏱️', label: '+10 san', info: 'Yalnız sənə əlavə vaxt' },
  { id: 'risk', icon: '🎲', label: 'Risk', info: 'Düz: +2 can, səhv: -2 can. Hamı görür' },
  { id: 'shield', icon: '🛡️', label: 'Qorunma', info: 'Səhv cavab can aparmır. Gizlidir' },
  { id: 'aim', icon: '🎯', label: 'Nişan', info: 'Rəqib səhv etsə: ona +1 zərər. Düz tapsa: sənə -1 can. Hamı görür' },
];

export function PowerList() {
  return (
    <ul className="space-y-1.5 text-left text-xs leading-5 text-muted">
      {POWERS.map((p) => <li key={p.id} className="flex gap-2"><span aria-hidden="true">{p.icon}</span><span><b className="text-ink">{p.label}:</b> {p.info}.</span></li>)}
    </ul>
  );
}

export function PowerGuide() {
  return (
    <details className="rounded-2xl border border-line bg-surface px-4">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-ink">Gücləndiricilər haqqında</summary>
      <div className="space-y-2 pb-4">
        <PowerList />
        <p className="text-xs text-muted">Hər biri oyunda 1 dəfə, raundda ən çox 1 dənə. Cavabdan əvvəl seçilir. Nişan üçün ən azı 9 saniyə qalmalıdır.</p>
      </div>
    </details>
  );
}

export function PowerFx({ power }: { power: DuelPower }) {
  return (
    <div className={`duel-power is-${power}`} aria-hidden="true">
      {power === 'shield' && <i className="duel-dome">🛡️</i>}
      {power === 'aim' && <><i className="duel-line" /><i className="duel-line is-v" /><i className="duel-target" /></>}
      {power === 'risk' && <i className="duel-dice">🎲</i>}
      {power === 'time' && <><i className="duel-clock"><s /></i><b>+10</b></>}
      {power === 'hint' && <i className="duel-glass">🔍</i>}
    </div>
  );
}

/** Lobbidən çıxanın avatarı boz xəyal kimi uçub gedir. */
export function Farewell({ ghosts }: { ghosts: { key: number; avatar: string; name: string }[] }) {
  return createPortal(
    <div className="duel-farewell" role="status">
      {ghosts.map((g) => <p key={g.key}><span aria-hidden="true">👻<i>{g.avatar}</i></span>{g.name} çıxdı</p>)}
    </div>,
    document.body,
  );
}

/* ---------- Final podiumu ---------- */
export function Podium({ entries }: { entries: { name: string; avatar: string; place: number }[] }) {
  // Ekranda sıra: 2-ci, qalib, 3-cü
  const [first, second, third] = entries;
  const extra = entries.length - 3;
  return (
    <>
      <ol className="duel-podium" aria-label="Final yerləri">
        {[second, first, third].map((e, i) => e && (
          <li key={i} className={`is-place-${e.place}`} style={{ order: i }}>
            <span className="duel-podium-head" aria-hidden="true">{i === 1 && <span className="duel-crown">👑</span>}{e.avatar}</span>
            <span className="duel-podium-name">{e.name}</span>
            <span className="duel-podium-block"><b>{e.place}</b><small>-{e.place === 3 ? 'cü' : 'ci'} yer</small></span>
          </li>
        ))}
      </ol>
      {extra > 0 && <p className="mt-1 text-xs text-muted">Daha {extra} oyunçu bu yerləri bölüşür.</p>}
    </>
  );
}

/* ---------- Canlar ---------- */
/** Dəyər azalanda əvvəlkini qaytarır; ilk göstərişdə heç nə oynamır. */
export function useDrop(value: number) {
  const [seen, setSeen] = useState({ now: value, from: value });
  if (seen.now !== value) setSeen({ now: value, from: Math.max(value, seen.now) });
  return seen.from;
}

/** Son can: ekran kənarı yüngül qırmızı döyünür. */
export function Danger() {
  return createPortal(<div className="duel-danger" aria-hidden="true" />, document.body);
}

/* ---------- Effektlər ---------- */
const COLORS = ['#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#a855f7', '#ef4444'];
export function Confetti() {
  return (
    <div className="duel-confetti" aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => (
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
        : <><b>✅</b>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${i * (360 / 14)}deg` } as CSSProperties} />)}</>}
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
  { art: '❤️❤️💔', title: 'Canını qoru', text: 'Səhv cavab versən və ya geciksən, 1 can itirirsən. Canın bitsə, oyunu izləyirsən.' },
  { art: 'powers', title: 'Gücləndiricilər', text: 'Hər biri oyunda 1 dəfə işləyir. Cavabdan əvvəl seç.' },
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
        <div key={step} className="duel-tutorial-step flex flex-col">
          <div className={cx('grid min-h-40 place-items-center', s.art === 'powers' && 'order-last')}>{s.art === 'powers' ? <PowerList /> : s.art ? <span className="text-4xl">{s.art}</span> : <Wheel size={144} />}</div>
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

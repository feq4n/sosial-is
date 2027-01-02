import MathText from '@/components/MathText';
import { setEyeMode, useEyeMode } from '@/lib/eyeMode';
import { Fragment, useEffect, useRef, useState } from 'react';
import { fsElement, fsSet } from '../../lib/fullscreen';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BarChart3, Home, Info, Settings, Award } from 'lucide-react';
import { guestLeaderboard, guestSync, type Guest } from '@/services/guest';
import './quiz-mobile.css';
import { useAuth } from '@/context/AuthContext';
import { QuizHeader, TargetArt, TrophyArt } from '@/pages/public/QuizHeader';
import { Navigate, useParams } from 'react-router-dom';
import { BookOpen, Brain, CircleX, Flame, Target, Trophy, Zap, GraduationCap, Heart, Layers, Link2, ListChecks, Repeat, Star, Timer, ToggleLeft, type LucideIcon } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cx } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { LEVELS, REAL, letterOf, mix, qkey, realPick, realReady, shuffle, type Question } from '@/lib/quiz';
import { applyServer, examDone, tasksOf, badges, dueToday, levelOf, type Me, loadStats, migrate, record, streakOf, saveStats, smartPick, type Stats } from '@/lib/quizStats';
import { dropCache, isNetworkError, readCache, withCache, writeCache } from '@/lib/offline';
import { OfflineStatus } from '@/components/OfflineStatus';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { InstallApp } from '@/pages/public/InstallApp';
import { guestQuizzes } from '@/services/guest';
import { withMath } from '@/data/mathBank';
import { BUILTIN_BANK_ID } from '@/lib/builtinBank';
import { QuizReport } from '@/pages/public/QuizReport';
import { ExamCountdown } from '@/pages/public/ExamCountdown';
import { QuizTicket } from '@/pages/public/QuizTicket';
import { QuizTutor } from '@/pages/public/QuizTutor';
import { QuizLeaderboard } from '@/pages/public/QuizLeaderboard';
import { myQuizStats, syncProgress } from '@/services/quizProgress';
import type { Bank } from '@/services/quiz';

const MODES = {
  ticket: ['İmtahan bileti', '5 açıq sual, 50 bal: AI və ya özünüz yoxlayın'],
  real: ['Real imtahana hazırlıq', '10 asan, 10 orta, 5 çətin sual, 40 dəqiqə'],
  smart: ['Ağıllı məşq', 'Zəif olduğunuz 20 sual'],
  learn: ['Öyrən', 'Səhvlər təkrar gəlir'],
  exam: ['Sınaq', '50 sual, 40 dəqiqə'],
  speed: ['Sürət', '60 saniyədə neçə düz?'],
  lives: ['3 can', 'Üç səhvə qədər davam'],
  cards: ['Kartlar', 'Cavabı yadınıza salın'],
  truth: ['Doğru / Yanlış', 'Cavab düzgündür?'],
  match: ['Uyğunlaşdır', 'Sualı cavabla birləşdir'],
  wrong: ['Səhvlərim', 'Yalnız səhv etdikləriniz'],
  star: ['Seçilmişlər', 'Ulduzladığınız suallar'],
  read: ['Oxu və axtar', 'Bütün cavablarla'],
} as const;
type Mode = keyof typeof MODES;
const ICONS: Record<Mode, [LucideIcon, string]> = {
  ticket: [GraduationCap, 'bg-brand text-surface'],
  real: [GraduationCap, 'bg-brand text-surface'],
  smart: [Brain, 'bg-brand text-surface'],
  learn: [Repeat, 'bg-sky-500/15 text-sky-600'],
  exam: [ListChecks, 'bg-violet-500/15 text-violet-600'],
  speed: [Timer, 'bg-amber-500/15 text-amber-600'],
  lives: [Heart, 'bg-rose-500/15 text-rose-600'],
  cards: [Layers, 'bg-teal-500/15 text-teal-600'],
  truth: [ToggleLeft, 'bg-indigo-500/15 text-indigo-600'],
  match: [Link2, 'bg-fuchsia-500/15 text-fuchsia-600'],
  wrong: [CircleX, 'bg-red-500/15 text-red-600'],
  star: [Star, 'bg-yellow-500/15 text-yellow-600'],
  read: [BookOpen, 'bg-emerald-500/15 text-emerald-600'],
};
const GROUPS: [string, Mode[]][] = [
  ['İmtahana hazırlaş', ['real', 'exam', 'smart']],
  ['Oyna və yarış', ['speed', 'lives', 'truth', 'match']],
  ['Öyrən və təkrarla', ['learn', 'cards', 'wrong', 'star', 'read']],
];
/** Açıq suallar: variant yoxdur, o[0] nümunə cavabdır. */
const OPEN_GROUPS: [string, Mode[]][] = [['İmtahana hazırlaş', ['ticket']], ['Öyrən və təkrarla', ['cards', 'wrong', 'star', 'read']]];
const isOpen = (list: Question[]) => list.every((x) => x.o.length === 1);
const CONFETTI = ['bg-brand', 'bg-amber-400', 'bg-rose-500', 'bg-sky-500', 'bg-violet-500'];
function Result({ right, total }: { right: number; total: number }) {
  const percent = Math.round((right / total) * 100);
  const good = percent >= 70;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-brand-dark p-6 text-center text-surface">
      {good && Array.from({ length: 30 }, (_, k) => (
        <span key={k} aria-hidden className={cx('absolute -top-3 h-3 w-2 rounded-sm motion-reduce:hidden', CONFETTI[k % 5])}
          style={{ left: `${(k * 37) % 100}%`, animation: `confetti ${2 + (k % 4) * 0.4}s ${(k % 7) * 0.15}s ease-in forwards` }} />
      ))}
      <Trophy aria-hidden className="mx-auto size-14 max-md:hidden" />
      <div aria-hidden className="mx-auto grid size-32 place-items-center rounded-full md:hidden" style={{ background: `conic-gradient(#6ee7a8 ${percent * 3.6}deg, rgb(255 255 255 / .2) 0)` }}><span className="grid size-24 place-items-center rounded-full bg-brand-dark text-3xl font-black text-white">{percent}%</span></div>
      <p className="mt-2 text-lg font-bold">{good ? 'Əla nəticə!' : percent >= 50 ? 'Yaxşı gedirsən!' : 'Bir də cəhd et, alınacaq!'}</p>
      <p className="text-5xl font-black">Bal: {Number(((right / total) * 50).toFixed(1))} / 50</p>
      <p className="mt-1">{right} / {total} ({percent}%)</p>
    </div>
  );
}
interface SummaryProps { right: number; wrong: number; blank: number; since: number; before?: number; retry?: () => void }
function Summary({ right, wrong, blank, since, before, retry }: SummaryProps) {
  const [ended] = useState(() => Date.now());
  const total = right + wrong + blank;
  const percent = total ? Math.round((right / total) * 100) : 0;
  const rows: [string, string | number][] = [['Düzgün', right], ['Səhv', wrong], ['Cavabsız', blank], ['Dəqiqlik', `${percent}%`],
    ['Orta vaxt', `${right + wrong ? Math.round((ended - since) / 1000 / (right + wrong)) : 0} san`],
    ['Əvvəlki ilə', before === undefined ? '—' : `${percent - before > 0 ? '+' : ''}${percent - before}%`]];
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {rows.map(([label, value]) => <div key={label} className="rounded-xl border border-line p-2"><dd className="text-lg font-black">{value}</dd><dt className="text-xs text-muted">{label}</dt></div>)}
      </dl>
      {retry && <Button onClick={retry}>Səhv sualları yenidən həll et</Button>}
    </>
  );
}
const unique = (list: Question[]) => [...new Map(list.map((x) => [qkey(x), x])).values()];
const letter = (n: number, on: boolean) => (
  <span aria-hidden className={cx('grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold', on ? 'bg-brand text-surface' : 'border border-line text-muted')}>{letterOf(n)}</span>
);
const bar = (value: number, total: number) => (
  <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(value / total) * 100}%` }} /></div>
);
/** Test rejimi: sayt menyuları gizlənir, ekranda yalnız test qalır. */
function FocusScreen({ big, onClose, children }: { big: boolean; onClose: () => boolean; children: React.ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  // Telefonun "geri" düyməsi səhifədən çıxmır, yalnız testi bağlayır
  useEffect(() => {
    const push = () => { if (!history.state?.qz) history.pushState({ ...history.state, qz: true }, ''); };
    const back = () => { if (!history.state?.qz && !close.current()) push(); };
    push();
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      // Düymə ilə bağlananda əlavə tarixçə qeydi silinir
      setTimeout(() => { if (!document.getElementById('qz-focus') && history.state?.qz) history.back(); });
    };
  }, []);
  const [full, setFull] = useState(() => !!fsElement());
  const canFull = 'requestFullscreen' in document.documentElement || 'webkitRequestFullscreen' in document.documentElement;
  useEffect(() => {
    const sync = () => setFull(!!fsElement());
    const events = ['fullscreenchange', 'webkitfullscreenchange'];
    events.forEach((e) => document.addEventListener(e, sync));
    fsSet(true);
    // İmtahan vaxtı ekran sönməsin; tətbiqə qayıdanda yenidən istənilir
    let lock: WakeLockSentinel | undefined, closed = false;
    const wake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { if (closed) void l.release(); else lock = l; }, () => {}); };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      closed = true;
      void lock?.release();
      document.removeEventListener('visibilitychange', wake);
      events.forEach((e) => document.removeEventListener(e, sync));
      fsSet(false);
    };
  }, []);
  // Klaviatura: 1–6 variant seçir, ← → suallar arasında keçir
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as Element).closest?.('input, textarea, select')) return;
      const hit = /^([1-6]|ArrowLeft|ArrowRight)$/.test(e.key) && document.querySelector<HTMLButtonElement>(`#qz-focus [data-k="${e.key}"]`);
      if (hit) { e.preventDefault(); hit.click(); }
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, []);
  useEffect(() => {
    const root = document.getElementById('root');
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    return () => { document.body.style.overflow = overflow; root?.removeAttribute('inert'); };
  }, []);
  return createPortal(
    <div id="qz-focus" role="dialog" aria-modal="true" aria-label="Test" className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-bg text-ink">
      <div className="mx-auto grid w-full max-w-3xl gap-3 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(.75rem,env(safe-area-inset-top))]" style={{ zoom: big ? 1.2 : 1 }}>
        {canFull && <button type="button" className="min-h-11 justify-self-end px-2 text-sm font-bold text-brand" onClick={() => fsSet(!full)}>{full ? 'Tam ekrandan çıx' : 'Tam ekran'}</button>}
        {children}
      </div>
    </div>, document.body);
}
/** Yeni suala keçəndə ekran yuxarıdan başlayır. */
// Mötərizə vacibdir: yeni Chrome-da scrollTo Promise qaytarır, effektdən qaytarılsa "w is not a function" olur
const toTop = () => { document.getElementById('qz-focus')?.scrollTo?.(0, 0); };

interface Props { mode: Mode; list: Question[]; stats: Stats; update: (fn: (s: Stats) => Stats) => void; onRetry: (list: Question[]) => void }

interface SavedSession { mode: Mode; queue: Question[]; i: number; score: number; mistakes: Question[] }
function Session({ mode, list, stats, update, onRetry, store, saved }: Props & { store: string; saved?: SavedSession }) {
  const [since] = useState(() => Date.now());
  const [before] = useState(() => stats.results?.[mode]);
  const [queue, setQueue] = useState(() => saved?.queue ?? (mode === 'smart' ? smartPick(list, stats) : shuffle(list)).map(mix));
  const [i, setI] = useState(saved?.i ?? 0);
  const [pick, setPick] = useState<number>();
  const [chosen, setChosen] = useState<number>();
  const [score, setScore] = useState(saved?.score ?? 0);
  const [combo, setCombo] = useState(0);
  const [mistakes, setMistakes] = useState<Question[]>(saved?.mistakes ?? []);
  const [coin, setCoin] = useState(() => Math.random());
  const limit = mode === 'speed' ? 60 : -1;
  // Bitmə vaxtı saxlanır: arxa fonda qalan səhifədə də taymer düz işləyir
  const [end] = useState(() => Date.now() + limit * 1000);
  const [left, setLeft] = useState(limit);
  const x = queue[i];
  useEffect(toTop, [i]);
  const card = mode === 'cards';
  const over = !x || left === 0 || (mode === 'lives' && mistakes.length >= 3);
  // Vaxtlı rejimdən başqa gedişat saxlanılır
  useEffect(() => {
    if (mode === 'speed') return;
    if (over) dropCache(store);
    else writeCache(store, { mode, queue, i: pick !== undefined && !card ? i + 1 : i, score, mistakes });
  }, [store, mode, card, over, queue, i, pick, score, mistakes]);
  useEffect(() => {
    if (left <= 0 || over) return;
    const t = setTimeout(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000);
    return () => clearTimeout(t);
  }, [left, over, end]);
  useEffect(() => {
    if (!over) return;
    const percent = Math.round((score / Math.max(1, score + mistakes.length)) * 100);
    update((s) => ({ ...s, last: [score, mistakes.length, 0], results: { ...s.results, [mode]: percent }, ...(mode === 'speed' || mode === 'lives' ? { [mode]: Math.max(s[mode], score) } : {}) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  if (over) return (
    <Card className="grid gap-3 p-5">
      <p className="text-center text-2xl font-bold">{card ? 'Bitdi' : `${score} düzgün cavab`}</p>
      <Summary right={score} wrong={mistakes.length} blank={0} since={since} before={before} retry={mistakes.length ? () => onRetry(unique(mistakes)) : undefined} />
      {mistakes.map((m, n) => <div key={n} className="rounded-xl border border-line p-3 text-sm"><p><MathText text={m.q} /></p><p className="whitespace-pre-line font-bold text-brand"><MathText text={m.o[m.c] ?? ''} /></p></div>)}
    </Card>
  );

  const offered = coin < 0.5 ? x.c : (x.c + 1 + Math.floor((coin - 0.5) * 2 * (x.o.length - 1))) % x.o.length;
  const options = mode === 'truth' ? ['Doğru', 'Yanlış'] : card ? [] : x.o;
  const correct = mode === 'truth' ? (offered === x.c ? 0 : 1) : x.c;
  const confirmFirst = mode !== 'speed' && mode !== 'truth' && window.matchMedia?.('(max-width: 767px)').matches;
  const next = () => { setI(i + 1); setChosen(undefined); setPick(undefined); setCoin(Math.random()); };
  const answer = (n: number) => {
    const ok = n === correct;
    update((s) => record(s, qkey(x), ok, mode === 'truth' ? undefined : x.o[n]));
    setCombo(ok ? combo + 1 : 0);
    if (ok) setScore(score + 1);
    else {
      setMistakes([...mistakes, x]);
      if (mode === 'learn' || mode === 'smart') setQueue([...queue, mix(x)]);
    }
    if (mode === 'speed') next(); else setPick(n);
  };
  const starred = stats.star.includes(qkey(x));
  const grade = (ok: boolean) => {
    update((s) => record(s, qkey(x), ok));
    if (ok) setScore(score + 1);
    else setMistakes([...mistakes, x]);
    next();
  };
  return (
    <Card className="grid gap-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>{i + 1} / {queue.length}</span>
        {left > 0 && <span className={cx('font-bold', left <= 60 && 'text-lg underline')}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
        {mode === 'lives' && <span>Can: {3 - mistakes.length}</span>}
        {combo > 2 && <span className="font-bold text-brand">Ardıcıl {combo} düz!</span>}
        <button type="button" aria-pressed={starred} className="min-h-11 px-2 font-bold" onClick={() => update((s) => ({ ...s, star: starred ? s.star.filter((q) => q !== qkey(x)) : [...s.star, qkey(x)] }))}>{starred ? '★ Seçilib' : '☆ Seç'}</button>
      </div>
      {bar(i + 1, queue.length)}
      <h2 className="qz-q text-lg font-bold leading-snug"><MathText text={x.q} /></h2>
      {mode === 'truth' && <p>Cavab: <b><MathText text={x.o[offered] ?? ''} /></b></p>}
      {card && pick !== undefined && <p className="whitespace-pre-line rounded-xl border border-brand bg-brand-soft p-3"><MathText text={x.o[x.c] ?? ''} /></p>}
      {options.map((o, n) => (
        <button key={n} data-k={n + 1} type="button" disabled={pick !== undefined} onClick={() => (confirmFirst ? setChosen(n) : answer(n))} aria-pressed={confirmFirst ? chosen === n : undefined}
          className={cx('flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors', pick !== undefined && n === correct ? 'qz-right border-brand bg-brand-soft font-bold' : pick === n ? 'qz-wrong border-danger bg-danger-soft' : chosen === n && pick === undefined ? 'border-brand bg-brand-soft' : 'border-line enabled:hover:border-brand')}>
          {mode !== 'truth' && letter(n, pick !== undefined && n === correct)}<span className="min-w-0 flex-1"><MathText text={o} /></span>
        </button>
      ))}
      {confirmFirst && !card && pick === undefined && <div className="qz-moves"><Button className="w-full" disabled={chosen === undefined} onClick={() => answer(chosen!)}>Cavabı yoxla</Button></div>}
      {card && pick === undefined && <Button onClick={() => setPick(0)}>Cavabı göstər</Button>}
      {pick !== undefined && <QuizTutor key={i} question={x} />}
      {pick !== undefined && <QuizReport key={`r${i}`} id={qkey(x)} question={x.q} />}
      {pick !== undefined && !card && <div className="qz-moves"><Button data-k="ArrowRight" className="w-full" onClick={next}>Növbəti</Button></div>}
      {pick !== undefined && card && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => grade(false)}>Bilmədim</Button>
          <Button onClick={() => grade(true)}>Bildim</Button>
        </div>
      )}
    </Card>
  );
}

/** Sınaq və real imtahan: cavab sonda yoxlanır, əvvəlki suala qayıdıb dəyişmək olur. */
interface SavedExam { mode: Mode; queue: Question[]; picks: (number | null)[]; i: number; end: number; since: number; flags: number[] }
function Exam({ mode, list, stats, update, onRetry, store, saved }: Props & { store: string; saved?: SavedExam }) {
  const [touch, setTouch] = useState<[number, number]>();
  const [since] = useState(() => saved?.since ?? Date.now());
  const [flags, setFlags] = useState<number[]>(() => saved?.flags ?? []);
  const [before] = useState(() => stats.results?.[mode]);
  const [queue] = useState(() => saved?.queue ?? (mode === 'real' ? realPick(list) : shuffle(list).slice(0, 50)).map(mix));
  const [picks, setPicks] = useState<(number | undefined)[]>(() => saved?.picks.map((p) => p ?? undefined) ?? []);
  const [i, setI] = useState(saved?.i ?? 0);
  const [end] = useState(() => saved?.end ?? Date.now() + 2400 * 1000);
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((end - Date.now()) / 1000)));
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(toTop, [i, done]);
  const finish = () => {
    if (done) return;
    setDone(true);
    update((s) => examDone({
      ...queue.reduce((acc, q, n) => (picks[n] === undefined ? acc : record(acc, qkey(q), picks[n] === q.c, q.o[picks[n]!])), s),
      last: [right(), queue.length - right() - empty, empty],
      results: { ...s.results, [mode]: Math.round((queue.filter((q, n) => picks[n] === q.c).length / queue.length) * 100) },
    }));
  };
  // Səhifə yenilənsə də imtahan itmir; vaxt isə işləməyə davam edir
  useEffect(() => {
    if (done) dropCache(store);
    else writeCache(store, { mode, queue, picks: picks.map((p) => p ?? null), i, end, since, flags });
  }, [store, done, mode, queue, picks, i, end, since, flags]);
  useEffect(() => { if (left === 60) navigator.vibrate?.([200, 100, 200]); }, [left]);
  useEffect(() => {
    if (done) return;
    if (left === 0) { finish(); return; }
    const t = setTimeout(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000);
    return () => clearTimeout(t);
  });

  const right = (l?: number) => queue.filter((q, n) => (!l || q.level === l) && picks[n] === q.c).length;
  const empty = queue.filter((_, n) => picks[n] === undefined).length;
  if (done) return (
    <Card className="grid gap-3 p-5">
      <Result right={right()} total={queue.length} />
      <Summary right={right()} wrong={queue.length - right() - empty} blank={empty} since={since} before={before}
        retry={right() < queue.length ? () => onRetry(queue.filter((q, n) => picks[n] !== q.c)) : undefined} />
      {mode === 'exam' && REAL.map(([l]) => { const n = queue.filter((q) => q.level === l).length; return n ? <p key={l} className="text-center md:hidden">{LEVELS[l]}: {right(l)} / {n}</p> : null; })}
      {mode === 'real' && REAL.map(([l, n]) => <p key={l} className="text-center">{LEVELS[l]}: {right(l)} / {n}</p>)}
      {queue.map((q, n) => picks[n] === q.c ? null : (
        <div key={n} className="rounded-xl border border-line p-3 text-sm">
          <p>{n + 1}. <MathText text={q.q} /></p>
          <p className="text-muted">Sizin cavab: <MathText text={picks[n] === undefined ? 'cavabsız' : q.o[picks[n]!] ?? ''} /></p>
          <p className="font-bold text-brand">Düzgün: <MathText text={q.o[q.c] ?? ''} /></p>
          <QuizTutor question={q} />
          <QuizReport id={qkey(q)} question={q.q} />
        </div>
      ))}
    </Card>
  );
  const x = queue[i];
  // Sola/sağa sürüşdürmə ilə suallar arasında keçid
  const swipe = (e: React.TouchEvent) => {
    const at = e.changedTouches[0];
    if (!touch || !at) return;
    const dx = at.clientX - touch[0];
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(at.clientY - touch[1])) setI(Math.min(queue.length - 1, Math.max(0, i - Math.sign(dx))));
  };
  return (
    <div onTouchStart={(e) => { const at = e.touches[0]; if (at) setTouch([at.clientX, at.clientY]); }} onTouchEnd={swipe}>
    <Card className="grid gap-3 p-4 sm:p-6">
      <div className="flex justify-between text-sm text-muted">
        <span>{i + 1} / {queue.length}</span>
        <span className="font-bold">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
      </div>
      {bar(picks.filter((p) => p !== undefined).length, queue.length)}
      <h2 className="qz-q text-lg font-bold leading-snug"><MathText text={x.q} /></h2>
      {x.o.map((o, n) => (
        <button key={`${i}-${n}`} data-k={n + 1} type="button" aria-pressed={picks[i] === n}
          onClick={() => { const next = [...picks]; next[i] = n; setPicks(next); }}
          className={cx('flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors', picks[i] === n ? 'border-brand bg-brand-soft font-bold' : 'border-line hover:border-brand')}>
          {letter(n, picks[i] === n)}<span className="min-w-0 flex-1"><MathText text={o} /></span>
        </button>
      ))}
      <div className="qz-moves grid grid-cols-2 gap-2">
        <Button data-k="ArrowLeft" variant="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>Əvvəlki</Button>
        <Button data-k="ArrowRight" disabled={i === queue.length - 1} onClick={() => setI(i + 1)}>Növbəti</Button>
      </div>
      <Button variant="secondary" aria-pressed={flags.includes(i)} onClick={() => setFlags(flags.includes(i) ? flags.filter((n) => n !== i) : [...flags, i])}>{flags.includes(i) ? '⚑ Sonra baxacam (seçilib)' : '⚐ Sonra baxacam'}</Button>
      <div className="flex flex-wrap gap-1.5" aria-label="Suallar">
        {queue.map((_, n) => (
          <button key={n} type="button" aria-current={n === i} aria-label={`Sual ${n + 1}${picks[n] === undefined ? '' : ', cavablanıb'}`} onClick={() => setI(n)}
            className={cx('size-10 rounded-lg border-2 text-sm font-bold', picks[n] === undefined ? 'border-line' : 'border-brand bg-brand-soft', n === i && 'ring-2 ring-brand')}>{n + 1}{flags.includes(n) && '⚑'}</button>
        ))}
      </div>
      {asking ? (
        <div role="alert" className="grid gap-2 rounded-xl border border-line p-3">
          <p>{empty ? `${empty} sual cavabsızdır. ` : ''}{flags.length ? `${flags.length} sual “sonra baxacam” kimi işarələnib. ` : ''}İmtahan bitirilsin?</p>
          <div className="flex gap-2"><Button onClick={finish}>Bəli, bitir</Button><Button variant="secondary" onClick={() => setAsking(false)}>Davam et</Button></div>
        </div>
      ) : <Button variant="secondary" onClick={() => setAsking(true)}>İmtahanı bitir</Button>}
    </Card>
    </div>
  );
}

const PER_PAGE = 20;
/** Riyaziyyat 1-dən sona qədər ardıcıl nömrələnir: Asan, Orta, Çətin. */
const wordKey = (x: Question) => x.id ?? `${x.q}|${[...x.o].sort().join('|')}`;
function wordNumbers(bank: Bank) {
  if (bank.id !== BUILTIN_BANK_ID && !/riyaziyyat/i.test(bank.title)) return new Map<string, number>();
  return new Map(bank.questions.map((x, i) => [wordKey(x), i + 1]));
}

function Reader({ list: source, bank }: { list: Question[]; bank: Bank }) {
  const [numbers] = useState(() => wordNumbers(bank));
  // Variantlar qarışdırılır: bankda düzgün cavab hamısında A ola bilər.
  // Riyaziyyatda isə A–E sırası Word faylındakı kimi qalır
  const arrange = (all: Question[]) => (numbers.size ? all : all.map(mix));
  const [list, setList] = useState(() => arrange(source));
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(0);
  const [hide, setHide] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const t = term.trim().toLocaleLowerCase('az');
  const found = list.filter((x) => [x.q, ...x.o].join(' ').toLocaleLowerCase('az').includes(t));
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const go = (n: number) => { setPage(n); toTop(); };
  const pager = pages > 1 && (
    <nav aria-label="Səhifələr" className="flex items-center justify-between gap-2">
      <Button variant="secondary" aria-label="Əvvəlki səhifə" disabled={page === 0} onClick={() => go(page - 1)}>‹</Button>
      <label className="flex items-center gap-2 text-sm">
        Səhifə
        <select className="rounded-xl border border-line bg-surface p-2" value={page} onChange={(e) => go(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, n) => <option key={n} value={n}>{n + 1}</option>)}
        </select>
        / {pages}
      </label>
      <Button variant="secondary" aria-label="Növbəti səhifə" disabled={page === pages - 1} onClick={() => go(page + 1)}>›</Button>
    </nav>
  );
  return (
    <div className="grid gap-2">
      <input aria-label="Sual axtar" placeholder="Sual və ya cavab axtar" className="rounded-xl border border-line bg-surface p-3" value={term} onChange={(e) => { setTerm(e.target.value); setPage(0); }} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hide} onChange={(e) => { setHide(e.target.checked); setOpen([]); if (e.target.checked) setList(arrange(source)); }} />Cavabları gizlət</label>
      <p className="text-sm text-muted" aria-live="polite">{found.length} sual</p>
      {pager}
      {found.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((x, i) => (
        <Fragment key={`${qkey(x)}-${page * PER_PAGE + i}`}>
        {numbers.size > 0 && x.level && (i === 0 || found[page * PER_PAGE + i - 1]?.level !== x.level) && <h2 className="text-lg font-black">{LEVELS[x.level]} suallar</h2>}
        <Card className="grid gap-2 p-3">
          <p className="font-bold">{numbers.get(wordKey(x)) ?? page * PER_PAGE + i + 1}. <MathText text={x.q} mark={term} /></p>
          <ul className="grid gap-1">
            {x.o.map((option, n) => { const right = (m: number) => m === x.c && (!hide || open.includes(qkey(x))); return (
              <li key={n} className={cx('rounded-xl border px-3 py-2', right(n) ? 'border-brand bg-brand-soft font-bold' : 'border-line')}>
                <span className="whitespace-pre-line">{x.o.length > 1 && `${letterOf(n)}) `}<MathText text={option} mark={term} /></span>{right(n) && <span className="sr-only"> (düzgün cavab)</span>}{right(n) && <span aria-hidden> ✓</span>}
              </li>
            ); })}
          </ul>
          {hide && !open.includes(qkey(x)) && <Button variant="secondary" onClick={() => setOpen([...open, qkey(x)])}>Cavabı göstər</Button>}
          {(!hide || open.includes(qkey(x))) && <QuizTutor question={x} />}
        </Card>
        </Fragment>
      ))}
      {pager}
    </div>
  );
}

function Match({ list, update }: Pick<Props, 'list' | 'update'>) {
  const deal = () => {
    const seen = new Set<string>();
    const five = shuffle(list).filter((x) => !seen.has(x.o[x.c]) && !!seen.add(x.o[x.c])).slice(0, 5);
    return { five, answers: shuffle(five.map((x) => x.o[x.c])) };
  };
  const [round, setRound] = useState(deal);
  const [sel, setSel] = useState<number>();
  const [done, setDone] = useState<number[]>([]);
  const [miss, setMiss] = useState(false);
  return (
    <Card className="grid gap-3 p-4">
      <p className="text-sm text-muted" aria-live="polite">{miss ? 'Uyğun deyil, yenidən yoxlayın.' : 'Əvvəl sualı, sonra cavabını seçin.'}</p>
      {round.five.map((x, n) => (
        <button key={qkey(x)} type="button" disabled={done.includes(n)} onClick={() => { setSel(n); setMiss(false); }}
          className={cx('rounded-xl border p-3 text-left', sel === n ? 'border-brand bg-brand-soft' : 'border-line', done.includes(n) && 'opacity-40')}><MathText text={x.q} /></button>
      ))}
      <div className="flex flex-wrap gap-2">
        {round.answers.map((a) => {
          const used = done.some((n) => round.five[n].o[round.five[n].c] === a);
          return <Button key={a} variant="secondary" disabled={used || sel === undefined} onClick={() => {
            const x = round.five[sel!]!;
            update((s) => record(s, qkey(x), x.o[x.c] === a, a));
            if (x.o[x.c] === a) { setDone([...done, sel!]); setSel(undefined); setMiss(false); } else setMiss(true);
          }}><span className="min-w-0"><MathText text={a} /></span></Button>;
        })}
      </div>
      {done.length === round.five.length && <Button onClick={() => { setRound(deal()); setDone([]); }}>Yeni 5 sual</Button>}
    </Card>
  );
}

export function Practice({ load, userId, guest }: { load: () => Promise<Bank[]>; userId?: string; guest?: Guest }) {
  const banks = useAsync(load);
  const [id, setId] = useState('');
  useOfflineSync(userId, banks.data, banks.data?.find((b) => b.id === id)?.id ?? banks.data?.[0]?.id);
  if (banks.loading) return <ListSkeleton rows={3} />;
  if (banks.error) return <ErrorState message="Testlər açılmadı. Linki və bağlantını yoxlayın." onRetry={banks.reload} />;
  const bank = banks.data?.find((b) => b.id === id) ?? banks.data?.[0];
  if (!bank) return <EmptyState title="Hələ test yüklənməyib" />;
  return (
    <>
      <PageHeader title="İmtahana hazırlıq" />
      <OfflineStatus />
      <select aria-label="Fənn" className="mb-3 min-h-11 w-full rounded-xl border border-line bg-surface p-2" value={bank.id} onChange={(e) => setId(e.target.value)}>
        {banks.data!.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
      <Subject key={`${userId}:${bank.id}`} bank={bank} userId={userId} guest={guest} />
    </>
  );
}

type Tab = 'home' | 'stats' | 'awards' | 'info' | 'settings';
const TABS: [Tab, string, LucideIcon][] = [['home', 'Ana səhifə', Home], ['stats', 'Statistika', BarChart3], ['awards', 'Nailiyyətlər', Award], ['info', 'Məlumat', Info], ['settings', 'Parametrlər', Settings]];

function Subject({ bank, userId, guest }: { bank: Bank; userId?: string; guest?: Guest }) {
  const [tab, setTab] = useState<Tab>('home');
  const only = (...t: Tab[]) => (t.includes(tab) ? '' : 'max-md:hidden');
  // Hər hesabın öz yaddaşı: ortaq cihazda cavablar qarışmır
  const key = userId ? `${userId}:${bank.id}` : bank.id;
  const [stats, setStats] = useState(() => {
    const own = loadStats(key);
    const first = userId && !own.day && !own.star.length;
    return migrate(first ? { ...loadStats(bank.id), pending: [] } : own, bank.questions);
  });
  const [synced, setSynced] = useState(true);
  const [me, setMe] = useState<Me>();
  const [online, setOnline] = useState(0);
  const [from, setFrom] = useState(-1);
  const [run, setRun] = useState<{ mode: Mode; list: Question[]; n: number; saved?: SavedExam; session?: SavedSession }>();
  const [big, setBig] = useState(() => readCache<boolean>('bigtext') ?? false);
  const eye = useEyeMode();
  const store = `exam:${key}`;
  useEffect(() => saveStats(key, stats), [key, stats]);
  useEffect(() => {
    const again = () => setOnline((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  const waiting = stats.pending?.length ?? 0;
  useEffect(() => {
    if (!userId && !guest) return;
    // Daxili fənnin nəticələri yalnız cihazda qalır
    if (bank.id === BUILTIN_BANK_ID) {
      if (stats.pending?.length) setStats((s) => ({ ...s, pending: [] }));
      return;
    }
    // Qısa gecikmə ardıcıl cavabları bir sorğuda toplayır
    const t = setTimeout(() => {
      const sent = stats.pending ?? [];
      if (guest) {
        guestSync(guest, bank.id, sent).then((m) => {
          const ids = new Set(sent.slice(0, 500).map((e) => e.id));
          setSynced(true); setMe(m);
          setStats((s) => ({ ...s, pending: (s.pending ?? []).filter((e) => !ids.has(e.id)) }));
        }, () => setSynced(false));
        return;
      }
      syncProgress(bank.id, sent).then(
        (rows) => { setSynced(true); setStats((s) => applyServer(s, rows, sent)); myQuizStats().then(setMe, () => setSynced(false)); },
        () => setSynced(false),
      );
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, bank.id, waiting, online]);
  const all = bank.questions;
  const part = from < 0 ? all : all.slice(from, from + 50);
  const learned = all.filter((q) => (stats.box[qkey(q)] ?? 0) >= 2).length;
  const percent = Math.round((learned / all.length) * 100);
  const today = stats.day === new Date().toLocaleDateString('en-CA') ? stats.today : 0;
  const pool = (mode: Mode) => (mode === 'wrong' ? all.filter((q) => stats.box[qkey(q)] === 0) : mode === 'star' ? all.filter((q) => stats.star.includes(qkey(q))) : mode === 'real' ? (realReady(all) ? all : []) : part);
  const start = (mode: Mode) => {
    const slot = mode === 'ticket' ? '' : mode === 'real' || mode === 'exam' ? store : mode === 'speed' || mode === 'match' || mode === 'read' ? '' : `session:${key}`;
    if (slot && readCache(slot) && !window.confirm('Yarımçıq qalan gedişat silinəcək. Yenisinə başlayaq?')) return;
    setRun({ mode, list: pool(mode), n: (run?.n ?? 0) + 1 });
  };

  const open = isOpen(bank.questions);
  const retry = (list: Question[]) => setRun({ mode: open ? 'cards' : 'learn', list, n: (run?.n ?? 0) + 1 });

  // Açıq sualda variantlı ekran olmur: köhnə yarımçıq gedişat da kart kimi açılır
  const mode: Mode | undefined = run && (open && run.mode !== 'ticket' && run.mode !== 'read' ? 'cards' : run.mode);
  const close = () => {
    // Bitməmiş imtahandan təsadüfən çıxmasın: vaxt arxada işləməyə davam edir
    if ((mode === 'real' || mode === 'exam') && readCache(store) && !window.confirm('İmtahan bitməyib, vaxt işləməyə davam edəcək. Çıxılsın?')) return false;
    setRun(undefined);
    return true;
  };
  if (run && mode) return (
    <FocusScreen big={big} onClose={close}>
      <Button variant="secondary" onClick={close}>Rejimlərə qayıt ({MODES[mode][0]})</Button>
      {mode === 'match' ? <Match key={run.n} list={run.list} update={setStats} />
        : mode === 'ticket' ? <QuizTicket key={run.n} list={run.list} update={setStats} store={`ticket:${key}`} />
        : mode === 'read' ? <Reader list={run.list} bank={bank} />
        : mode === 'real' || mode === 'exam' ? <Exam key={run.n} mode={mode} list={run.list} stats={stats} update={setStats} onRetry={retry} store={store} saved={run.saved} />
        : <Session key={run.n} mode={mode === 'star' || mode === 'wrong' ? (open ? 'cards' : 'learn') : mode} list={run.list} stats={stats} update={setStats} onRetry={retry} store={`session:${key}`} saved={run.session} />}
    </FocusScreen>
  );
  const results = Object.entries(stats.results ?? {}) as [Mode, number][];
  return (
    <div className="qz">
      {(userId || guest) && <QuizHeader guestName={guest?.name} className={only('home')} />}
      {userId && <Link to="/" className={cx('mb-2 inline-block min-h-11 py-2 font-bold text-brand md:hidden', only('settings'))}>Əsas menyuya qayıt</Link>}
      <div className={cx(only('home', 'stats'), "qz-hero relative mb-4 grid gap-4 rounded-3xl bg-gradient-to-br from-brand to-brand-dark p-5 text-surface")}>
        <TrophyArt />
        {me && <div className="mr-20 grid gap-1 md:hidden"><p className="font-black">LV {levelOf(me.xp)} <span className="float-right">{me.xp} XP</span></p>{bar(me.xp - (levelOf(me.xp) - 1) ** 2 * 100, (2 * levelOf(me.xp) - 1) * 100)}</div>}
        <div className={cx('flex items-center gap-4', tab === 'home' && 'max-md:hidden')}>
          <div role="progressbar" aria-label="Öyrənilən suallar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
            className="grid size-24 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(currentColor ${percent * 3.6}deg, rgb(127 127 127 / 0.35) 0)` }}>
            <span className="grid size-18 place-items-center rounded-full bg-brand text-xl font-black">{percent}%</span>
          </div>
          <div>
            <p className="text-2xl font-black">{learned} / {all.length}</p>
            <p>sual öyrənilib</p>
          </div>
        </div>
        <div className={cx('grid grid-cols-2 gap-2 sm:grid-cols-4', tab === 'home' && 'max-md:hidden')}>
          {([[Target, 'Bugünkü hədəf', `${today} / 20`], [Flame, 'Ardıcıl gün', streakOf(stats)], [Zap, 'Sürət rekordu', stats.speed], [Heart, '3 can rekordu', stats.lives]] as const).map(([Icon, label, value]) => (
            <div key={label} className="rounded-2xl bg-surface p-3 text-brand">
              <Icon aria-hidden className="size-5" />
              <p className="text-xl font-black">{value}</p>
              <p className="text-xs text-muted">{label}</p>
            </div>
          ))}
        </div>
      </div>
      <div className={cx('mb-4 grid grid-cols-3 gap-2 text-center md:hidden', only('home'))}>
        {([['✅', me?.answered ? `${Math.round((me.correct / me.answered) * 100)}%` : '—', 'Ümumi nəticə'], ['🔥', `${streakOf(stats)} gün`, 'Gün ardıcıl'], ['⭐', me?.xp ?? 0, 'Ümumi XP']] as const).map(([icon, value, label]) => (
          <div key={label} className="min-w-0 rounded-2xl border border-line bg-surface p-2 shadow-sm"><p className="truncate text-lg font-black"><span aria-hidden>{icon} </span>{value}</p><p className="text-[11px] text-muted">{label}</p></div>
        ))}
      </div>
      <select aria-label="Sual aralığı" className={cx(only('home', 'settings'), "mb-3 min-h-11 w-full rounded-xl border border-line bg-surface p-2")} value={from} onChange={(e) => setFrom(Number(e.target.value))}>
        <option value={-1}>Bütün suallar ({all.length})</option>
        {Array.from({ length: Math.ceil(all.length / 50) }, (_, k) => <option key={k} value={k * 50}>{k * 50 + 1}–{Math.min(k * 50 + 50, all.length)}</option>)}
      </select>
      {me && (
        <Card className={cx('mb-3 grid gap-2 p-4', only('awards'))}>
          <p className="text-lg font-black">Səviyyə {levelOf(me.xp)} · {me.xp} XP</p>
          {bar(me.xp - (levelOf(me.xp) - 1) ** 2 * 100, (2 * levelOf(me.xp) - 1) * 100)}
          <ul aria-label="Nailiyyətlər" className="flex flex-wrap gap-1.5 text-sm">
            {badges(me).map(([name, got]) => <li key={name} className={cx('rounded-full border px-3 py-1', got ? 'border-brand bg-brand-soft font-bold' : 'border-line text-muted')}>{got ? '✓ ' : ''}{name}</li>)}
          </ul>
        </Card>
      )}
      {readCache<SavedExam>(store) && (
        <Button className="mb-3 w-full" onClick={() => { const saved = readCache<SavedExam>(store)!; setRun({ mode: saved.mode, list: saved.queue, n: 1, saved }); }}>Yarımçıq imtahana davam et</Button>
      )}
      <Button variant="secondary" className={cx('mb-3 w-full', only('settings'))} aria-pressed={big} onClick={() => { setBig(!big); writeCache('bigtext', !big); }}>{big ? 'Normal yazı' : 'Böyük yazı'}</Button>
      <Button variant="secondary" className={cx('mb-3 w-full', only('settings'))} aria-pressed={eye} onClick={() => setEyeMode(!eye)}>{eye ? 'Göz rahatlığı: açıq' : 'Göz rahatlığı rejimi'}</Button>
      {userId && <div className={only('info')}><ExamCountdown userId={userId} title={bank.title} rest={all.filter((q) => !stats.box[qkey(q)]).length} /></div>}
      <Card className={cx('mb-3 grid gap-2 p-4 md:hidden', only('info'))}><h2 className="font-black">{bank.title}</h2><p className="text-sm">{all.length} sual. Cavablar cihazda saxlanılır və internet olanda sinxronlaşır.</p></Card>
      {!me && tab === 'awards' && <p className="mb-3 text-muted md:hidden">Nailiyyət qazanmaq üçün sual həll edin.</p>}
      {readCache<SavedSession>(`session:${key}`) && (
        <Button variant="secondary" className="mb-3 w-full" onClick={() => { const session = readCache<SavedSession>(`session:${key}`)!; setRun({ mode: session.mode, list: session.queue, n: 1, session }); }}>Yarımçıq məşqə davam et</Button>
      )}
      {(userId || guest) && <div className={cx('qz-rank', only('home', 'stats'))}><QuizLeaderboard load={guest ? (p) => guestLeaderboard(guest, p) : undefined} refresh={me?.xp} /></div>}
      <Card className={cx('mb-3 grid gap-2 p-4 md:hidden', only('home', 'stats'))}>
        <h2 className="font-black">Son nəticələr</h2>
        {!results.length && <p className="text-sm text-muted">İlk testi bitirin, qrafik burada görünəcək.</p>}
        {results.map(([m, v]) => <div key={m} className="grid gap-1 text-sm"><p className="flex justify-between gap-2"><span>{MODES[m]?.[0]}</span><b>{v}%</b></p>{bar(v, 100)}</div>)}
      </Card>
      <Card className={cx('mb-3 grid gap-2 p-4', only('awards'))}>
        <div className="flex items-center justify-between gap-2"><h2 className="font-black">Gündəlik tapşırıqlar</h2><TargetArt /></div>
        {tasksOf(stats).map(([name, value, goal]) => (
          <div key={name} className="grid gap-1 text-sm">
            <p className="flex justify-between"><span>{value >= goal ? '✓ ' : ''}{name}</span><span>{Math.min(value, goal)} / {goal}</span></p>
            {bar(Math.min(value, goal), goal)}
          </div>
        ))}
      </Card>
      <div className={cx('mb-4 grid gap-2 rounded-3xl bg-brand-dark p-4 text-white md:hidden', only('home'))}>
        <p className="text-sm">{today >= 20 ? 'Günün hədəfi tamamlandı ✓' : 'Günün hədəfi'}: <b className="text-2xl">{Math.min(today, 20)} / 20 sual</b></p>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-emerald-300" style={{ width: `${Math.min(100, today * 5)}%` }} /></div>
        <button type="button" className="min-h-11 justify-self-end rounded-full bg-white px-5 font-bold text-emerald-900" onClick={() => start(open ? 'ticket' : 'smart')}>{today >= 20 ? 'Davam et' : 'İndi başla'} →</button>
      </div>
      {stats.last && (
        <Card className={cx('mb-3 flex items-center gap-4 p-4 md:hidden', only('home', 'stats'))}>
          <div aria-hidden className="grid size-24 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--brand) ${(stats.last[0] / Math.max(1, stats.last[0] + stats.last[1] + stats.last[2])) * 360}deg, var(--brand-soft) 0)` }}>
            <span className="grid size-18 place-items-center rounded-full bg-surface text-xl font-black">{Math.round((stats.last[0] / Math.max(1, stats.last[0] + stats.last[1] + stats.last[2])) * 100)}%</span>
          </div>
          <div className="text-sm"><h2 className="text-base font-black">Son nəticən</h2><p>✅ {stats.last[0]} düzgün</p><p>❌ {stats.last[1]} səhv</p><p>⚪ {stats.last[2]} boş</p></div>
        </Card>
      )}
      <p className={cx('mb-3 font-bold', only('home'))} aria-live="polite">Bu gün təkrar ediləcək: {dueToday(stats, all)} sual{!synced && ' · sinxronizasiya gözləyir'}</p>
      {(open ? OPEN_GROUPS : GROUPS).map(([title, modes]) => (
      <section key={title} className={cx('mb-5', only('home'))}>
      <h2 className="mb-2 text-lg font-black">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {modes.map((m) => {
          const [Icon, tone] = ICONS[m];
          const wide = m === 'real' || m === 'read';
          return (
          <button key={m} type="button" disabled={!pool(m).length} onClick={() => start(m)}
            className={cx('qz-mode flex gap-3 rounded-3xl border-2 border-b-4 p-4 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-brand enabled:active:translate-y-0.5 disabled:opacity-50 motion-reduce:transform-none', wide ? 'col-span-2 items-center border-brand bg-brand-soft sm:col-span-3' : 'flex-col border-line bg-surface')}>
            <span aria-hidden className={cx('grid size-11 shrink-0 place-items-center rounded-xl', tone)}><Icon className="size-6" /></span>
            <span>
              <span className="block font-bold">{MODES[m][0]}</span>
              <span className="block text-sm text-muted">{MODES[m][1]}</span>
            </span>
          </button>
          );
        })}
      </div>
      </section>
      ))}
      {createPortal(
        <nav aria-label="Test bölmələri" className="qz-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 rounded-t-2xl border-t border-line bg-surface px-1 pt-1.5 pb-[max(.375rem,env(safe-area-inset-bottom))] shadow-lg md:hidden">
          {TABS.map(([id, label, Icon]) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); window.scrollTo?.(0, 0); }} className={cx('flex min-h-12 min-w-0 flex-col items-center gap-0.5 text-[11px] font-semibold', tab === id ? 'text-brand' : 'text-muted')}><span aria-hidden className={cx('grid h-7 w-12 place-items-center rounded-full transition-colors', tab === id && 'bg-brand-soft')}><Icon className="size-5" /></span><span className="max-w-full truncate">{label}</span></button>)}
        </nav>, document.body)}
    </div>
  );
}

export default function GuestQuiz() {
  const { token = '' } = useParams();
  useSeo('İmtahana hazırlıq', undefined, { noindex: true });
  const [who, setWho] = useState(() => readCache<{ id: string; name: string }>('quiz-guest'));
  const [name, setName] = useState('');
  const { profile } = useAuth();
  // Hesabı ilə daxil olan tələbə qonaq sayılmır: XP öz hesabına yazılır
  if (profile?.role === 'student') return <Navigate to="/dashboard/quizzes" replace />;
  if (!who) return (
    <form className="mx-auto grid w-full max-w-sm gap-3 px-4 py-12" onSubmit={(e) => {
      e.preventDefault();
      const next = { id: crypto.randomUUID(), name: name.trim() };
      if (!/\p{L}{2,}.*\s\p{L}{2,}/u.test(next.name)) { e.currentTarget.querySelector('input')?.setCustomValidity('Ad və soyadınızı tam yazın'); e.currentTarget.reportValidity(); return; }
      writeCache('quiz-guest', next); setWho(next);
      guestSync({ token, ...next }, token, []).catch(() => { /* ilk cavabda yenidən göndərilir */ });
    }}>
      <h1 className="text-2xl font-black">Adınız və soyadınız?</h1>
      <p className="text-muted">Bir dəfə soruşulur. Ad liderlər cədvəlində görünəcək.</p>
      <input aria-label="Ad və soyad" placeholder="Ad Soyad" autoComplete="name" required minLength={2} maxLength={40} value={name} onChange={(e) => { e.target.setCustomValidity(''); setName(e.target.value); }} className="min-h-12 rounded-xl border border-line bg-surface p-3 text-base" />
      <Button type="submit">Testə başla</Button>
    </form>
  );
  return <div className="mx-auto w-full max-w-3xl px-4 py-8"><InstallApp token={token} /><Practice key={token} guest={{ token, ...who }} load={withMath(() => withCache(`guest:${token}`, () => guestQuizzes(token), isNetworkError))} /></div>;
}

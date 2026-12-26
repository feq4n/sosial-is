import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BookOpen, Brain, CircleX, GraduationCap, Heart, Layers, Link2, ListChecks, Repeat, Star, Timer, ToggleLeft, type LucideIcon } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cx } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { LEVELS, REAL, mix, realPick, realReady, shuffle, type Question } from '@/lib/quiz';
import { loadStats, record, saveStats, smartPick, type Stats } from '@/lib/quizStats';
import { guestQuizzes } from '@/services/guest';
import type { Bank } from '@/services/quiz';

const MODES = {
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
const letter = (n: number, on: boolean) => (
  <span aria-hidden className={cx('grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold', on ? 'bg-brand text-surface' : 'border border-line text-muted')}>{'ABCDE'[n]}</span>
);
const bar = (value: number, total: number) => (
  <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(value / total) * 100}%` }} /></div>
);
interface Props { mode: Mode; list: Question[]; stats: Stats; update: (fn: (s: Stats) => Stats) => void }

function Session({ mode, list, stats, update }: Props) {
  const [queue, setQueue] = useState(() => (mode === 'smart' ? smartPick(list, stats) : shuffle(list)).map(mix));
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number>();
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mistakes, setMistakes] = useState<Question[]>([]);
  const [coin, setCoin] = useState(() => Math.random());
  const limit = mode === 'speed' ? 60 : -1;
  // Bitmə vaxtı saxlanır: arxa fonda qalan səhifədə də taymer düz işləyir
  const [end] = useState(() => Date.now() + limit * 1000);
  const [left, setLeft] = useState(limit);
  const x = queue[i];
  const over = !x || left === 0 || (mode === 'lives' && mistakes.length >= 3);
  useEffect(() => {
    if (left <= 0 || over) return;
    const t = setTimeout(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000);
    return () => clearTimeout(t);
  }, [left, over, end]);
  useEffect(() => {
    if (over && (mode === 'speed' || mode === 'lives')) update((s) => ({ ...s, [mode]: Math.max(s[mode], score) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  if (over) return (
    <Card className="grid gap-3 p-5">
      <p className="text-center text-2xl font-bold">{mode === 'cards' ? 'Bitdi' : `${score} düzgün cavab`}</p>
      {mistakes.map((m, n) => <div key={n} className="rounded-xl border border-line p-3 text-sm"><p>{m.q}</p><p className="font-bold text-brand">{m.o[m.c]}</p></div>)}
    </Card>
  );

  const offered = coin < 0.5 ? x.c : (x.c + 1 + Math.floor((coin - 0.5) * 2 * (x.o.length - 1))) % x.o.length;
  const options = mode === 'truth' ? ['Doğru', 'Yanlış'] : mode === 'cards' ? [] : x.o;
  const correct = mode === 'truth' ? (offered === x.c ? 0 : 1) : x.c;
  const next = () => { setI(i + 1); setPick(undefined); setCoin(Math.random()); };
  const answer = (n: number) => {
    const ok = n === correct;
    update((s) => record(s, x.q, ok));
    setCombo(ok ? combo + 1 : 0);
    if (ok) setScore(score + 1);
    else {
      setMistakes([...mistakes, x]);
      if (mode === 'learn' || mode === 'smart') setQueue([...queue, mix(x)]);
    }
    if (mode === 'speed') next(); else setPick(n);
  };
  const starred = stats.star.includes(x.q);
  return (
    <Card className="grid gap-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>{i + 1} / {queue.length}</span>
        {left > 0 && <span className="font-bold">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
        {mode === 'lives' && <span>Can: {3 - mistakes.length}</span>}
        {combo > 2 && <span className="font-bold text-brand">Ardıcıl {combo} düz!</span>}
        <button type="button" aria-pressed={starred} className="min-h-11 px-2 font-bold" onClick={() => update((s) => ({ ...s, star: starred ? s.star.filter((q) => q !== x.q) : [...s.star, x.q] }))}>{starred ? '★ Seçilib' : '☆ Seç'}</button>
      </div>
      {bar(i + 1, queue.length)}
      <h2 className="text-lg font-bold leading-snug">{x.q}</h2>
      {mode === 'truth' && <p>Cavab: <b>{x.o[offered]}</b></p>}
      {mode === 'cards' && pick !== undefined && <p className="font-bold text-brand">{x.o[x.c]}</p>}
      {options.map((o, n) => (
        <button key={n} type="button" disabled={pick !== undefined} onClick={() => answer(n)}
          className={cx('flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors', pick !== undefined && n === correct ? 'border-brand bg-brand-soft font-bold' : pick === n ? 'border-danger bg-danger-soft' : 'border-line enabled:hover:border-brand')}>
          {mode !== 'truth' && letter(n, pick !== undefined && n === correct)}{o}
        </button>
      ))}
      {mode === 'cards' && pick === undefined && <Button onClick={() => setPick(0)}>Cavabı göstər</Button>}
      {pick !== undefined && <Button onClick={next}>Növbəti</Button>}
    </Card>
  );
}

/** Sınaq və real imtahan: cavab sonda yoxlanır, əvvəlki suala qayıdıb dəyişmək olur. */
function Exam({ mode, list, update }: Omit<Props, 'stats'>) {
  const [queue] = useState(() => (mode === 'real' ? realPick(list) : shuffle(list).slice(0, 50)).map(mix));
  const [picks, setPicks] = useState<(number | undefined)[]>([]);
  const [i, setI] = useState(0);
  const [end] = useState(() => Date.now() + 2400 * 1000);
  const [left, setLeft] = useState(2400);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const finish = () => {
    if (done) return;
    setDone(true);
    update((s) => queue.reduce((acc, q, n) => (picks[n] === undefined ? acc : record(acc, q.q, picks[n] === q.c)), s));
  };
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
      <div aria-hidden className="mx-auto grid size-32 place-items-center rounded-full" style={{ background: `conic-gradient(var(--color-brand) ${(right() / queue.length) * 360}deg, var(--color-line) 0)` }}>
        <GraduationCap className="size-12 rounded-full bg-surface p-2 text-brand" />
      </div>
      <p className="text-center text-2xl font-bold">{right()} / {queue.length} ({Math.round((right() / queue.length) * 100)}%)</p>
      {mode === 'real' && REAL.map(([l, n]) => <p key={l} className="text-center">{LEVELS[l]}: {right(l)} / {n}</p>)}
      {queue.map((q, n) => picks[n] === q.c ? null : (
        <div key={n} className="rounded-xl border border-line p-3 text-sm">
          <p>{n + 1}. {q.q}</p>
          <p className="text-muted">Sizin cavab: {picks[n] === undefined ? 'cavabsız' : q.o[picks[n]]}</p>
          <p className="font-bold text-brand">Düzgün: {q.o[q.c]}</p>
        </div>
      ))}
    </Card>
  );
  const x = queue[i];
  return (
    <Card className="grid gap-3 p-4 sm:p-6">
      <div className="flex justify-between text-sm text-muted">
        <span>{i + 1} / {queue.length}</span>
        <span className="font-bold">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
      </div>
      {bar(picks.filter((p) => p !== undefined).length, queue.length)}
      <h2 className="text-lg font-bold leading-snug">{x.q}</h2>
      {x.o.map((o, n) => (
        <button key={`${i}-${n}`} type="button" aria-pressed={picks[i] === n}
          onClick={() => { const next = [...picks]; next[i] = n; setPicks(next); }}
          className={cx('flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors', picks[i] === n ? 'border-brand bg-brand-soft font-bold' : 'border-line hover:border-brand')}>
          {letter(n, picks[i] === n)}{o}
        </button>
      ))}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>Əvvəlki</Button>
        <Button disabled={i === queue.length - 1} onClick={() => setI(i + 1)}>Növbəti</Button>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label="Suallar">
        {queue.map((_, n) => (
          <button key={n} type="button" aria-current={n === i} aria-label={`Sual ${n + 1}${picks[n] === undefined ? '' : ', cavablanıb'}`} onClick={() => setI(n)}
            className={cx('size-10 rounded-lg border-2 text-sm font-bold', picks[n] === undefined ? 'border-line' : 'border-brand bg-brand-soft', n === i && 'ring-2 ring-brand')}>{n + 1}</button>
        ))}
      </div>
      {asking ? (
        <div role="alert" className="grid gap-2 rounded-xl border border-line p-3">
          <p>{empty ? `${empty} sual cavabsızdır. ` : ''}İmtahan bitirilsin?</p>
          <div className="flex gap-2"><Button onClick={finish}>Bəli, bitir</Button><Button variant="secondary" onClick={() => setAsking(false)}>Davam et</Button></div>
        </div>
      ) : <Button variant="secondary" onClick={() => setAsking(true)}>İmtahanı bitir</Button>}
    </Card>
  );
}

function Reader({ list }: { list: Question[] }) {
  const [term, setTerm] = useState('');
  const t = term.trim().toLocaleLowerCase('az');
  const found = list.filter((x) => `${x.q} ${x.o[x.c]}`.toLocaleLowerCase('az').includes(t));
  return (
    <div className="grid gap-2">
      <input aria-label="Sual axtar" placeholder="Sual və ya cavab axtar" className="rounded-xl border border-line bg-surface p-3" value={term} onChange={(e) => setTerm(e.target.value)} />
      {found.slice(0, 50).map((x, i) => <Card key={i} className="p-3"><p>{x.q}</p><p className="font-bold text-brand">{x.o[x.c]}</p></Card>)}
      {found.length > 50 && <p className="text-sm text-muted">İlk 50 nəticə göstərilir. Qalanları üçün axtarışdan istifadə edin.</p>}
    </div>
  );
}

function Match({ list }: { list: Question[] }) {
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
        <button key={x.q} type="button" disabled={done.includes(n)} onClick={() => { setSel(n); setMiss(false); }}
          className={cx('rounded-xl border p-3 text-left', sel === n ? 'border-brand bg-brand-soft' : 'border-line', done.includes(n) && 'opacity-40')}>{x.q}</button>
      ))}
      <div className="flex flex-wrap gap-2">
        {round.answers.map((a) => {
          const used = done.some((n) => round.five[n].o[round.five[n].c] === a);
          return <Button key={a} variant="secondary" disabled={used || sel === undefined} onClick={() => {
            const x = round.five[sel!];
            if (x.o[x.c] === a) { setDone([...done, sel!]); setSel(undefined); } else setMiss(true);
          }}>{a}</Button>;
        })}
      </div>
      {done.length === round.five.length && <Button onClick={() => { setRound(deal()); setDone([]); }}>Yeni 5 sual</Button>}
    </Card>
  );
}

export function Practice({ load }: { load: () => Promise<Bank[]> }) {
  const banks = useAsync(load);
  const [id, setId] = useState('');
  if (banks.loading) return <ListSkeleton rows={3} />;
  if (banks.error) return <ErrorState message="Testlər açılmadı. Linki və bağlantını yoxlayın." onRetry={banks.reload} />;
  const bank = banks.data?.find((b) => b.id === id) ?? banks.data?.[0];
  if (!bank) return <EmptyState title="Hələ test yüklənməyib" />;
  return (
    <>
      <PageHeader title="İmtahana hazırlıq" />
      <select aria-label="Fənn" className="mb-3 min-h-11 w-full rounded-xl border border-line bg-surface p-2" value={bank.id} onChange={(e) => setId(e.target.value)}>
        {banks.data!.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
      <Subject key={bank.id} bank={bank} />
    </>
  );
}

function Subject({ bank }: { bank: Bank }) {
  const [stats, setStats] = useState(() => loadStats(bank.id));
  const [from, setFrom] = useState(-1);
  const [run, setRun] = useState<{ mode: Mode; list: Question[]; n: number }>();
  useEffect(() => saveStats(bank.id, stats), [bank.id, stats]);
  const all = bank.questions;
  const part = from < 0 ? all : all.slice(from, from + 50);
  const learned = all.filter((q) => (stats.box[q.q] ?? 0) >= 2).length;
  const percent = Math.round((learned / all.length) * 100);
  const today = stats.day === new Date().toLocaleDateString('en-CA') ? stats.today : 0;
  const pool = (mode: Mode) => (mode === 'wrong' ? all.filter((q) => stats.box[q.q] === 0) : mode === 'star' ? all.filter((q) => stats.star.includes(q.q)) : mode === 'real' ? (realReady(all) ? all : []) : part);
  const start = (mode: Mode) => setRun({ mode, list: pool(mode), n: (run?.n ?? 0) + 1 });

  if (run) return (
    <div className="grid gap-3">
      <Button variant="secondary" onClick={() => setRun(undefined)}>Rejimlərə qayıt ({MODES[run.mode][0]})</Button>
      {run.mode === 'match' ? <Match key={run.n} list={run.list} />
        : run.mode === 'read' ? <Reader list={run.list} />
        : run.mode === 'real' || run.mode === 'exam' ? <Exam key={run.n} mode={run.mode} list={run.list} update={setStats} />
        : <Session key={run.n} mode={run.mode === 'star' || run.mode === 'wrong' ? 'learn' : run.mode} list={run.list} stats={stats} update={setStats} />}
    </div>
  );
  return (
    <>
      <Card className="mb-3 grid gap-2 bg-brand-soft p-5">
        <p className="font-bold">{learned} / {all.length} sual öyrənilib ({percent}%)</p>
        <div role="progressbar" aria-label="Öyrənilən suallar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full border border-line"><div className="h-full bg-brand" style={{ width: `${percent}%` }} /></div>
        <p className="text-sm text-muted">Bu gün: {today} / 30 cavab{today >= 30 ? ', hədəf tamamlandı!' : ''}. Ardıcıl gün: {today ? stats.streak : 0}. Sürət rekordu: {stats.speed}. 3 can rekordu: {stats.lives}.</p>
      </Card>
      <select aria-label="Sual aralığı" className="mb-3 min-h-11 w-full rounded-xl border border-line bg-surface p-2" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
        <option value={-1}>Bütün suallar ({all.length})</option>
        {Array.from({ length: Math.ceil(all.length / 50) }, (_, k) => <option key={k} value={k * 50}>{k * 50 + 1}–{Math.min(k * 50 + 50, all.length)}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {(Object.keys(MODES) as Mode[]).map((m) => {
          const [Icon, tone] = ICONS[m];
          const wide = m === 'smart' || m === 'real';
          return (
          <button key={m} type="button" disabled={!pool(m).length} onClick={() => start(m)}
            className={cx('flex gap-3 rounded-2xl border p-4 text-left transition-colors enabled:hover:border-brand disabled:opacity-50', wide ? 'col-span-2 items-center border-brand bg-brand-soft sm:col-span-3' : 'flex-col border-line bg-surface')}>
            <span aria-hidden className={cx('grid size-11 shrink-0 place-items-center rounded-xl', tone)}><Icon className="size-6" /></span>
            <span>
              <span className="block font-bold">{MODES[m][0]}</span>
              <span className="block text-sm text-muted">{MODES[m][1]}</span>
            </span>
          </button>
          );
        })}
      </div>
    </>
  );
}

export default function GuestQuiz() {
  const { token = '' } = useParams();
  useSeo('İmtahana hazırlıq', undefined, { noindex: true });
  return <div className="mx-auto w-full max-w-3xl px-4 py-8"><Practice key={token} load={() => guestQuizzes(token)} /></div>;
}

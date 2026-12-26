import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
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
interface Props { mode: Mode; list: Question[]; stats: Stats; update: (fn: (s: Stats) => Stats) => void }

function Session({ mode, list, stats, update }: Props) {
  const [queue, setQueue] = useState(() => (mode === 'real' ? realPick(list) : mode === 'smart' ? smartPick(list, stats) : shuffle(list).slice(0, mode === 'exam' ? 50 : list.length)).map(mix));
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number>();
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mistakes, setMistakes] = useState<Question[]>([]);
  const [coin, setCoin] = useState(() => Math.random());
  const limit = mode === 'speed' ? 60 : mode === 'exam' || mode === 'real' ? 2400 : -1;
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
      {mode === 'real' && REAL.map(([l]) => <p key={l} className="text-center">{LEVELS[l]}: {queue.filter((q) => q.level === l).length - mistakes.filter((q) => q.level === l).length - queue.slice(i).filter((q) => q.level === l).length} / {queue.filter((q) => q.level === l).length}</p>)}
      {(mode === 'exam' || mode === 'real') && <p className="text-center">Nəticə: {Math.round((score / queue.length) * 100)}%</p>}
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
    if (mode === 'exam' || mode === 'real' || mode === 'speed') next(); else setPick(n);
  };
  const starred = stats.star.includes(x.q);
  return (
    <Card className="grid gap-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>{i + 1} / {queue.length}</span>
        {left > 0 && <span className="font-bold">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
        {mode === 'lives' && <span>Can: {3 - mistakes.length}</span>}
        {combo > 2 && mode !== 'exam' && mode !== 'real' && <span className="font-bold text-brand">Ardıcıl {combo} düz!</span>}
        <button type="button" aria-pressed={starred} className="min-h-11 px-2 font-bold" onClick={() => update((s) => ({ ...s, star: starred ? s.star.filter((q) => q !== x.q) : [...s.star, x.q] }))}>{starred ? '★ Seçilib' : '☆ Seç'}</button>
      </div>
      <h2 className="text-lg font-bold">{x.q}</h2>
      {mode === 'truth' && <p>Cavab: <b>{x.o[offered]}</b></p>}
      {mode === 'cards' && pick !== undefined && <p className="font-bold text-brand">{x.o[x.c]}</p>}
      {options.map((o, n) => (
        <button key={n} type="button" disabled={pick !== undefined} onClick={() => answer(n)}
          className={cx('min-h-11 rounded-xl border p-3 text-left', pick !== undefined && n === correct ? 'border-brand bg-brand-soft font-bold' : pick === n ? 'border-danger bg-danger-soft' : 'border-line')}>{o}</button>
      ))}
      {mode === 'cards' && pick === undefined && <Button onClick={() => setPick(0)}>Cavabı göstər</Button>}
      {pick !== undefined && <Button onClick={next}>Növbəti</Button>}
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
        : <Session key={run.n} mode={run.mode === 'star' || run.mode === 'wrong' ? 'learn' : run.mode} list={run.list} stats={stats} update={setStats} />}
    </div>
  );
  return (
    <>
      <Card className="mb-3 grid gap-2 p-4">
        <p className="font-bold">{learned} / {all.length} sual öyrənilib ({percent}%)</p>
        <div role="progressbar" aria-label="Öyrənilən suallar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full border border-line"><div className="h-full bg-brand" style={{ width: `${percent}%` }} /></div>
        <p className="text-sm text-muted">Bu gün: {today} / 30 cavab{today >= 30 ? ', hədəf tamamlandı!' : ''}. Ardıcıl gün: {today ? stats.streak : 0}. Sürət rekordu: {stats.speed}. 3 can rekordu: {stats.lives}.</p>
      </Card>
      <select aria-label="Sual aralığı" className="mb-3 min-h-11 w-full rounded-xl border border-line bg-surface p-2" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
        <option value={-1}>Bütün suallar ({all.length})</option>
        {Array.from({ length: Math.ceil(all.length / 50) }, (_, k) => <option key={k} value={k * 50}>{k * 50 + 1}–{Math.min(k * 50 + 50, all.length)}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <button key={m} type="button" disabled={!pool(m).length} onClick={() => start(m)}
            className={cx('rounded-2xl border p-3 text-left disabled:opacity-50', m === 'smart' || m === 'real' ? 'col-span-2 border-brand bg-brand-soft sm:col-span-3' : 'border-line bg-surface')}>
            <span className="block font-bold">{MODES[m][0]}</span>
            <span className="block text-sm text-muted">{MODES[m][1]}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export default function GuestQuiz() {
  const { token = '' } = useParams();
  useSeo('İmtahana hazırlıq', undefined, { noindex: true });
  return <div className="mx-auto w-full max-w-3xl px-4 py-8"><Practice key={token} load={() => guestQuizzes(token)} /></div>;
}

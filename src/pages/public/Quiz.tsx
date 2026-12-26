import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSeo } from '@/hooks/useSeo';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cx } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { mix, shuffle, type Question } from '@/lib/quiz';
import { guestQuizzes } from '@/services/guest';
import type { Bank } from '@/services/quiz';

const MODES = { learn: 'Öyrən', exam: 'Sınaq (50 sual)', cards: 'Kartlar', truth: 'Doğru / Yanlış', match: 'Uyğunlaşdır', wrong: 'Səhvlərim' } as const;
type Mode = keyof typeof MODES;

const key = (id: string) => `quiz-wrong:${id}`;
function readWrong(id: string): string[] {
  try { return JSON.parse(localStorage.getItem(key(id)) ?? '[]'); } catch { return []; }
}
function mark(id: string, q: string, ok: boolean) {
  const rest = readWrong(id).filter((x) => x !== q);
  try { localStorage.setItem(key(id), JSON.stringify(ok ? rest : [...rest, q])); } catch { /* yaddaş bağlıdır */ }
}

function Session({ bank, mode, list }: { bank: Bank; mode: Mode; list: Question[] }) {
  const [queue, setQueue] = useState(() => shuffle(list).slice(0, mode === 'exam' ? 50 : list.length).map(mix));
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number>();
  const [score, setScore] = useState(0);
  const x = queue[i];
  // Doğru/Yanlış: təklif olunan cavab yarı ehtimalla düzgündür
  const [coin, setCoin] = useState(() => Math.random());
  if (!x) return <Card className="p-6 text-center font-bold">Bitdi.{mode !== 'cards' && ` Düzgün cavab: ${score} / ${i}`}</Card>;
  const offered = coin < 0.5 ? x.c : (x.c + 1 + Math.floor((coin - 0.5) * 2 * (x.o.length - 1))) % x.o.length;
  const options = mode === 'truth' ? ['Doğru', 'Yanlış'] : mode === 'cards' ? [] : x.o;
  const correct = mode === 'truth' ? (offered === x.c ? 0 : 1) : x.c;
  const next = () => { setI(i + 1); setPick(undefined); setCoin(Math.random()); };
  const answer = (n: number) => {
    const ok = n === correct;
    mark(bank.id, x.q, ok);
    if (ok) setScore(score + 1);
    // Öyrən rejimində səhv sual sonda yenidən gəlir
    else if (mode === 'learn') setQueue([...queue, mix(x)]);
    if (mode === 'exam') next(); else setPick(n);
  };
  return (
    <Card className="grid gap-3 p-4 sm:p-6">
      <p className="text-sm text-muted">{i + 1} / {queue.length}</p>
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
  const [from, setFrom] = useState(-1);
  const [run, setRun] = useState<{ mode: Mode; list: Question[]; n: number }>();
  if (banks.loading) return <ListSkeleton rows={3} />;
  if (banks.error) return <ErrorState message="Testlər açılmadı. Linki və bağlantını yoxlayın." onRetry={banks.reload} />;
  const bank = banks.data?.find((b) => b.id === id) ?? banks.data?.[0];
  if (!bank) return <EmptyState title="Hələ test yüklənməyib" />;
  const part = from < 0 ? bank.questions : bank.questions.slice(from, from + 50);
  const start = (mode: Mode) => {
    const wrong = new Set(readWrong(bank.id));
    setRun({ mode, list: mode === 'wrong' ? bank.questions.filter((q) => wrong.has(q.q)) : part, n: (run?.n ?? 0) + 1 });
  };
  const select = 'min-h-11 w-full rounded-xl border border-line bg-surface p-2';
  return (
    <>
      <PageHeader title="İmtahana hazırlıq" />
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <select aria-label="Fənn" className={select} value={bank.id} onChange={(e) => { setId(e.target.value); setFrom(-1); setRun(undefined); }}>
          {banks.data!.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
        <select aria-label="Sual aralığı" className={select} value={from} onChange={(e) => { setFrom(Number(e.target.value)); setRun(undefined); }}>
          <option value={-1}>Bütün suallar ({bank.questions.length})</option>
          {Array.from({ length: Math.ceil(bank.questions.length / 50) }, (_, k) => <option key={k} value={k * 50}>{k * 50 + 1}–{Math.min(k * 50 + 50, bank.questions.length)}</option>)}
        </select>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(MODES) as Mode[]).map((m) => <Button key={m} variant={run?.mode === m ? 'primary' : 'secondary'} onClick={() => start(m)}>{MODES[m]}</Button>)}
      </div>
      {run && (run.mode === 'match' ? <Match key={run.n} list={run.list} /> : <Session key={run.n} bank={bank} mode={run.mode} list={run.list} />)}
    </>
  );
}

export default function GuestQuiz() {
  const { token = '' } = useParams();
  useSeo('İmtahana hazırlıq', undefined, { noindex: true });
  return <div className="mx-auto w-full max-w-3xl px-4 py-8"><Practice key={token} load={() => guestQuizzes(token)} /></div>;
}

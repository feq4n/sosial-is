import { useEffect, useState } from 'react';
import { Button, Card, cx } from '@/components/ui';
import { leaderboard, type Rank } from '@/services/quizProgress';

/** Cədvəl həmişə görünür: yüklənir, xəta, boş və ya siyahı. */
export function QuizLeaderboard({ load, refresh }: { load?: (p: string) => Promise<Rank[]>; refresh?: number }) {
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [rows, setRows] = useState<Rank[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRows(undefined); setError('');
    (load ?? leaderboard)(period).then(
      (r) => { if (live) setRows(r ?? []); },
      (e: { code?: string; message?: string }) => { if (live) setError(e?.code || e?.message || 'naməlum'); },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, refresh, attempt]);
  return (
    <Card className="mb-3 grid gap-2 p-4">
      <h2 className="font-black">🏆 Liderlər cədvəli</h2>
      <div className="grid grid-cols-2 gap-2">
        {(['week', 'month'] as const).map((p) => <Button key={p} variant={period === p ? undefined : 'secondary'} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === 'week' ? 'Həftə' : 'Ay'}</Button>)}
      </div>
      {error ? (
        <div role="alert" className="grid gap-2 text-sm"><p>Cədvəl açılmadı (kod: {error}).</p><Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Yenidən yoxla</Button></div>
      ) : !rows ? <p className="text-sm text-muted">Yüklənir…</p>
        : !rows.length ? <p className="text-sm text-muted">Bu dövrdə hələ nəticə yoxdur. Bir sual həll edin və birinci olun.</p> : (
          <ol className="grid gap-1 text-sm">
            {rows.map((r, n) => (
              <li key={n} className={cx('flex justify-between gap-2 rounded-xl border p-2', r.me ? 'border-brand bg-brand-soft font-bold' : 'border-line')}>
                <span className="min-w-0 break-words">{r.place}. {r.name}</span>
                <span className="shrink-0 text-right"><b className="whitespace-nowrap">{r.xp} XP</b><span className="block whitespace-nowrap text-xs text-muted">{r.solved} sual</span><span className="block whitespace-nowrap text-xs text-muted">{r.accuracy}% düz</span></span>
              </li>
            ))}
          </ol>
        )}
    </Card>
  );
}

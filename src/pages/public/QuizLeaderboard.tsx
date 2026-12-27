import { useEffect, useState } from 'react';
import { Button, Card, cx } from '@/components/ui';
import { leaderboard, type Rank } from '@/services/quizProgress';

/** Reytinq sönülü və ya boş olanda heç nə göstərilmir. */
export function QuizLeaderboard({ load, refresh }: { load?: (p: string) => Promise<Rank[]>; refresh?: number }) {
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [rows, setRows] = useState<Rank[]>([]);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let live = true;
    (load ?? leaderboard)(period).then((r) => { if (!live) return; setRows(r ?? []); if (r?.length) setShown(true); }, () => live && setRows([]));
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, refresh]);
  if (!shown) return null;
  return (
    <Card className="mb-3 grid gap-2 p-4">
      <h2 className="font-black">Liderlər cədvəli</h2>
      <div className="grid grid-cols-2 gap-2">
        {(['week', 'month'] as const).map((p) => <Button key={p} variant={period === p ? undefined : 'secondary'} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === 'week' ? 'Həftə' : 'Ay'}</Button>)}
      </div>
      {rows.length === 0 && <p className="text-sm text-muted">Bu dövrdə nəticə yoxdur.</p>}
      <ol className="grid gap-1 text-sm">
        {rows.map((r, n) => (
          <li key={n} className={cx('flex justify-between gap-2 rounded-xl border p-2', r.me ? 'border-brand bg-brand-soft font-bold' : 'border-line')}>
            <span>{r.place}. {r.name}</span><span>{r.xp} XP · {r.solved} sual · {r.accuracy}%</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

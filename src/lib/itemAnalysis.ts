import { qkey, type Question } from '@/lib/quiz';

export interface ItemRow { id: string; students: number; picks: Record<string, number>; ranked: number; size: number; low: number; high: number }
export type Flag = 'key' | 'weak' | 'hard' | 'easy';
export const FLAGS: Record<Flag, string> = { key: 'Cavab açarını yoxlayın', weak: 'Güclü və zəif tələbəni ayırmır', hard: 'Çox çətin', easy: 'Çox asan' };
export const MIN_STUDENTS = 10;
export const MIN_RANKED = 20;

export interface Item {
  question: Question;
  students: number;
  percent: number;
  gap?: number;
  options: { text: string; count: number; percent: number; right: boolean }[];
  flags: Flag[];
}

const share = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
const order: Flag[] = ['key', 'weak', 'hard', 'easy'];
const weight = (x: Item) => { const at = order.findIndex((f) => x.flags.includes(f)); return at < 0 ? order.length : at; };

export function analyse(questions: Question[], rows: ItemRow[]): Item[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return questions.flatMap((question) => {
    const row = byId.get(qkey(question));
    if (!row) return [];
    const options = question.o.map((text, i) => ({ text, count: row.picks[text] ?? 0, percent: share(row.picks[text] ?? 0, row.students), right: i === question.c }));
    const right = options[question.c]?.count ?? 0;
    const percent = share(right, row.students);
    const gap = row.ranked >= MIN_RANKED && row.size ? (row.high - row.low) / row.size : undefined;
    const flags: Flag[] = [];
    if (row.students >= MIN_STUDENTS) {
      if (options.some((o) => !o.right && o.count > right)) flags.push('key');
      if (gap !== undefined && gap < 0.1 && percent < 90) flags.push('weak');
      if (percent <= 30) flags.push('hard');
      if (percent >= 90) flags.push('easy');
    }
    return [{ question, students: row.students, percent, gap, options, flags }];
  }).sort((a, b) => weight(a) - weight(b) || a.percent - b.percent);
}

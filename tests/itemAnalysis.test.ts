import { describe, expect, it } from 'vitest';
import { analyse, type ItemRow } from '@/lib/itemAnalysis';

const q = (id: string) => ({ id, q: id, o: ['a', 'b'], c: 0 });
const row = (id: string, a: number, b: number, extra: Partial<ItemRow> = {}): ItemRow => ({ id, students: a + b, picks: { a, b }, ranked: a + b, size: 0, low: 0, high: 0, ...extra });

describe('analyse', () => {
  it('problemli sualları işarələyir və əvvələ çəkir', () => {
    const items = analyse([q('easy'), q('key'), q('weak')], [
      row('easy', 19, 1),
      row('key', 2, 18),
      row('weak', 12, 8, { size: 6, low: 4, high: 4 }),
    ]);
    expect(items.map((x) => [x.question.id, x.flags])).toEqual([['key', ['key', 'hard']], ['weak', ['weak']], ['easy', ['easy']]]);
  });

  it('az məlumatla nəticə çıxarmır, cavabsız sualı göstərmir', () => {
    const items = analyse([q('few'), q('none')], [row('few', 1, 8)]);
    expect(items).toHaveLength(1);
    expect(items[0]!.flags).toEqual([]);
    expect(items[0]!.gap).toBeUndefined();
  });
});

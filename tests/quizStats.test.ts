import { describe, expect, it } from 'vitest';
import { applyServer, migrate, record } from '@/lib/quizStats';

const base = { box: {}, star: [], day: '', today: 0, streak: 0, speed: 0, lives: 0 };
const q = (id: string) => ({ id, q: 'Eyni mətn', o: ['a', 'b'], c: 0 });

describe('quizStats', () => {
  it('köhnə nəticəni ID-lərə köçürür', () => {
    const s = migrate({ ...base, box: { 'Eyni mətn': 2 }, star: ['Eyni mətn'] }, [q('1'), q('2')]);
    expect(s.box).toEqual({ '1': 2, '2': 2 });
    expect(s.star).toEqual(['1', '2']);
  });
  it('eyni mətnli sualları ayrı sayır', () => {
    expect(record(record(base, '1', true), '2', false).box).toEqual({ '1': 1, '2': 0 });
  });
});

describe('interval təkrarı', () => {
  it('göndərilən cavabı növbədən silir və server vəziyyətini götürür', () => {
    const s = record(base, '1', false);
    const out = applyServer(s, [{ question_id: '1', box: 2, due_at: '2030-01-01T00:00:00Z' }], s.pending!);
    expect(out.pending).toEqual([]);
    expect(out.box['1']).toBe(2);
  });
});

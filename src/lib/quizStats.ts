import { shuffle, type Question } from '@/lib/quiz';

/** box: 0 = səhv edilib, 1 = bir dəfə düz, 2+ = öyrənilib. Cihazda saxlanır. */
export interface Stats { box: Record<string, number>; star: string[]; day: string; today: number; streak: number; speed: number; lives: number }
const empty: Stats = { box: {}, star: [], day: '', today: 0, streak: 0, speed: 0, lives: 0 };
const dayKey = (shift = 0) => new Date(Date.now() - shift * 864e5).toLocaleDateString('en-CA');

export function loadStats(id: string): Stats {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(`quiz:${id}`) ?? '{}') }; } catch { return empty; }
}
export function saveStats(id: string, s: Stats) {
  try { localStorage.setItem(`quiz:${id}`, JSON.stringify(s)); } catch { /* yaddaş bağlıdır */ }
}
export function record(s: Stats, q: string, ok: boolean): Stats {
  const today = dayKey();
  const fresh = s.day !== today;
  return {
    ...s, day: today,
    today: fresh ? 1 : s.today + 1,
    streak: !fresh ? s.streak : s.day === dayKey(1) ? s.streak + 1 : 1,
    box: { ...s.box, [q]: ok ? (s.box[q] ?? 0) + 1 : 0 },
  };
}
/** Ağıllı seçim: əvvəl səhvlər, sonra yeni, sonra zəif suallar. */
export function smartPick(list: Question[], s: Stats, n = 20) {
  const rank = (x: Question) => { const b = s.box[x.q]; return b === 0 ? 0 : b === undefined ? 1 : b + 1; };
  return shuffle(list).sort((a, b) => rank(a) - rank(b)).slice(0, n);
}

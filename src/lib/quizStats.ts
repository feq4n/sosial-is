import { qkey, shuffle, type Question } from '@/lib/quiz';

/** box: 0 = səhv edilib, 1 = bir dəfə düz, 2+ = öyrənilib. Cihazda saxlanır. */
export interface AnswerEvent { id: string; q: string; ok: boolean; at: number; pick?: string }
export interface Me { xp: number; answered: number; correct: number; best_streak: number }
/** Səviyyə n üçün (n-1)² × 100 XP lazımdır. */
export const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 100)) + 1;
export const badges = (m: Me): [string, boolean][] => [
  ['İlk 10 sual', m.answered >= 10], ['İlk 100 sual', m.answered >= 100], ['500 sual', m.answered >= 500],
  ['100 düz cavab', m.correct >= 100], ['7 gün ardıcıl', m.best_streak >= 7],
  ['90% dəqiqlik (50+ cavab)', m.answered >= 50 && m.correct / m.answered >= 0.9],
];
export interface ServerRow { question_id: string; box: number; due_at: string }
export interface Daily { day: string; fixed: number; exams: number; secs: number; last: number }
export interface Stats { last?: [number, number, number]; daily?: Daily; results?: Record<string, number>; due?: Record<string, number>; pending?: AnswerEvent[]; box: Record<string, number>; star: string[]; day: string; today: number; streak: number; speed: number; lives: number }
const empty: Stats = { box: {}, star: [], day: '', today: 0, streak: 0, speed: 0, lives: 0 };
const dayKey = (shift = 0) => new Date(Date.now() - shift * 864e5).toLocaleDateString('en-CA');

export function loadStats(id: string): Stats {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(`quiz:${id}`) ?? '{}') }; } catch { return empty; }
}
export function saveStats(id: string, s: Stats) {
  try { localStorage.setItem(`quiz:${id}`, JSON.stringify(s)); } catch { /* yaddaş bağlıdır */ }
}
const DAY = 864e5;
const nextDue = (box: number) => Date.now() + (box === 0 ? 6e5 : [1, 3, 7, 14][Math.min(box, 4) - 1]! * DAY);
/** Bu günün sonuna qədər təkrar vaxtı çatan suallar. */
export const dueToday = (s: Stats, list: Question[]) => {
  const end = new Date().setHours(23, 59, 59, 999);
  return list.filter((x) => (s.due?.[qkey(x)] ?? Infinity) <= end).length;
};
/** Server vəziyyəti üstündür; göndərilməmiş cavabı olan suallar yerli qalır. */
export function applyServer(s: Stats, rows: ServerRow[], sent: AnswerEvent[]): Stats {
  const ids = new Set(sent.map((e) => e.id));
  const pending = (s.pending ?? []).filter((e) => !ids.has(e.id));
  const waiting = new Set(pending.map((e) => e.q));
  const box = { ...s.box }, due = { ...s.due };
  for (const r of rows) {
    if (waiting.has(r.question_id)) continue;
    box[r.question_id] = r.box;
    due[r.question_id] = Date.parse(r.due_at);
  }
  return { ...s, box, due, pending };
}
export const dailyOf = (s: Stats): Daily => (s.daily?.day === dayKey() ? s.daily : { day: dayKey(), fixed: 0, exams: 0, secs: 0, last: 0 });
export const examDone = (s: Stats): Stats => ({ ...s, daily: { ...dailyOf(s), exams: dailyOf(s).exams + 1 } });
export const tasksOf = (s: Stats): [string, number, number][] => {
  const d = dailyOf(s);
  return [['Sual həll et', s.day === dayKey() ? s.today : 0, 20], ['Səhv düzəlt', d.fixed, 10], ['Sınaq imtahanı bitir', d.exams, 1], ['Dəqiqə öyrən', Math.floor(d.secs / 60), 15]];
};
export function record(s: Stats, q: string, ok: boolean, pick?: string): Stats {
  const today = dayKey();
  const fresh = s.day !== today;
  const box = ok ? (s.box[q] ?? 0) + 1 : 0;
  const d = dailyOf(s), now = Date.now();
  // Fasilə öyrənmə vaxtı sayılmır: iki cavab arasından ən çox 60 saniyə
  const secs = d.secs + (d.last ? Math.min(60, (now - d.last) / 1000) : 0);
  return {
    ...s, day: today,
    daily: { ...d, secs, last: now, fixed: d.fixed + (ok && s.box[q] === 0 ? 1 : 0) },
    due: { ...s.due, [q]: nextDue(box) },
    pending: [...(s.pending ?? []), { id: crypto.randomUUID(), q, ok, at: Date.now(), pick }].slice(-2000),
    today: fresh ? 1 : s.today + 1,
    streak: !fresh ? s.streak : s.day === dayKey(1) ? s.streak + 1 : 1,
    box: { ...s.box, [q]: box },
  };
}
/** Dünən aktiv olubsa, seriya hələ davam edir. */
export const streakOf = (s: Stats) => (s.day === dayKey() || s.day === dayKey(1) ? s.streak : 0);
/** Köhnə (mətnlə saxlanmış) nəticələri sual ID-lərinə köçürür. */
export function migrate(s: Stats, list: Question[]): Stats {
  const box = { ...s.box };
  const star = new Set(s.star);
  const old = list.filter((x) => x.id);
  for (const x of old) {
    if (x.q in s.box) box[x.id!] ??= s.box[x.q]!;
    if (s.star.includes(x.q)) star.add(x.id!);
  }
  for (const x of old) { delete box[x.q]; star.delete(x.q); }
  return { ...s, box, star: [...star] };
}
/** Ağıllı seçim: əvvəl səhvlər, sonra yeni, sonra zəif suallar. */
export function smartPick(list: Question[], s: Stats, n = 20) {
  // vaxtı çatanlar, sonra yenilər, sonra qalanlar (zəifdən güclüyə)
  const rank = (x: Question) => { const k = qkey(x); const b = s.box[k]; return (s.due?.[k] ?? Infinity) <= Date.now() ? 0 : b === undefined ? 1 : b + 2; };
  return shuffle(list).sort((a, b) => rank(a) - rank(b)).slice(0, n);
}

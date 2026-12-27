export interface Question { id?: string; q: string; o: string[]; c: number; n?: number; level?: Level }
/** Statistika açarı: sabit ID; miqrasiyadan əvvəl mətn. */
export const qkey = (x: Question) => x.id ?? x.q;
export const letterOf = (n: number) => String.fromCharCode(65 + n);
export type Level = 1 | 2 | 3;
export const LEVELS = { 1: 'Asan', 2: 'Orta', 3: 'Çətin' } as const;
/** Real imtahan: səviyyə üzrə sual sayı. */
export const REAL: [Level, number][] = [[1, 10], [2, 10], [3, 5]];
export const realReady = (list: Question[]) => REAL.every(([l, n]) => list.filter((x) => x.level === l).length >= n);
export const realPick = (list: Question[]) => shuffle(REAL.flatMap(([l, n]) => shuffle(list.filter((x) => x.level === l)).slice(0, n)))

export function shuffle<T>(a: readonly T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

/** Variantların yerini dəyişir, düzgün cavabın indeksini yeniləyir. */
export function mix(x: Question): Question {
  // "A və B" kimi hərfə istinad edən variant varsa, sıra dəyişmir; "Hamısı/Heç biri" sonda qalır
  if (x.o.some((o) => /(^|\s)[A-H]\s*(və|,|-)\s*[A-H](\s|\)|\.|$)/.test(o))) return x;
  const last = (i: number) => /^\s*(hamısı|heç biri|yuxarıdakı|bütün variantlar|göstərilənlərin)/i.test(x.o[i]!);
  const mixed = shuffle(x.o.map((_, i) => i));
  const order = [...mixed.filter((i) => !last(i)), ...mixed.filter(last).sort((a, b) => a - b)];
  return { ...x, o: order.map((i) => x.o[i]), c: order.indexOf(x.c) };
}


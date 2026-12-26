export interface Question { q: string; o: string[]; c: number; n?: number }

export function shuffle<T>(a: readonly T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

/** Variantların yerini dəyişir, düzgün cavabın indeksini yeniləyir. */
export function mix(x: Question): Question {
  const order = shuffle(x.o.map((_, i) => i));
  return { q: x.q, o: order.map((i) => x.o[i]), c: order.indexOf(x.c) };
}


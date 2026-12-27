import { describe, expect, it } from 'vitest';
import { mix } from '@/lib/quiz';

describe('variantların qarışdırılması', () => {
  it('“Hamısı” sonda qalır, hərfə istinad varsa sıra dəyişmir', () => {
    for (let i = 0; i < 20; i++) {
      const m = mix({ q: 'x', o: ['Hamısı', 'a', 'b'], c: 0 });
      expect(m.o[2]).toBe('Hamısı');
      expect(m.c).toBe(2);
      expect(mix({ q: 'y', o: ['a', 'b', 'A və B'], c: 2 }).o).toEqual(['a', 'b', 'A və B']);
    }
  });
});

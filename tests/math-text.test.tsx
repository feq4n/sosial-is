// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MathText from '@/components/MathText';

const show = (text: string) => render(<MathText text={text} />).container;

describe('MathText', () => {
  it('matris və determinant sətir-sütun şəklində çəkilir', () => {
    for (const text of ['[[1, 2], [3, 4]]', '|[1, 2], [3, 4]|', '|[[1, 2], [3, 4]]|']) {
      const el = show(text);
      expect(el.textContent).toBe('1234');
      expect(el.querySelector<HTMLElement>('.inline-grid')!.style.gridTemplateColumns).toBe('repeat(2, auto)');
    }
  });

  it('indekslər aşağı və yuxarı yazılır', () => {
    const el = show('A_n^k düsturu');
    expect([el.querySelector('sub')!.textContent, el.querySelector('sup')!.textContent]).toEqual(['n', 'k']);
  });

  it('adi mətn, interval və çoxluq dəyişmir', () => {
    for (const text of ['[0; 1]', '{1; 2; 3}', 'user_name', '(n!)/(k!)']) expect(show(text).textContent).toBe(text);
  });
});

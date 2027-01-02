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

const fractions = (text: string) =>
  Array.from(show(text).querySelectorAll('[data-frac]'), (f) => [f.firstElementChild!.textContent, f.lastElementChild!.textContent]);

describe('MathText: kəsrlər', () => {
  it('surət və məxrəc alt-alta göstərilir', () => {
    expect(fractions('x²/25 + y²/9 = 1')).toEqual([['x²', '25'], ['y²', '9']]);
    expect(fractions('(a+b)/2')).toEqual([['a+b', '2']]);
    expect(fractions('S = (a + b) / 2 olur.')).toEqual([['a + b', '2']]);
    expect(fractions('1/x və π/2')).toEqual([['1', 'x'], ['π', '2']]);
    expect(fractions('n!/(n−k)!')).toEqual([['n!', '(n−k)!']]);
    expect(fractions('[[x/2, 1], [0, 1]]')).toEqual([['x', '2']]);
  });

  it('tarix, link, vahid və adi "/" dəyişmir', () => {
    for (const text of ['12/05/2026', '2025/2026', '24/7', '1/2', 'https://a.az/x/2', 'site.az/x/2?y=x²/4', 'TCP/IP', 'I/O', 'km/saat', 'm/s', 'və/ya', '192.168.1.0/24', '(Wi-Fi)/(LAN)', 'A/B']) {
      const el = show(text);
      expect(el.querySelector('[data-frac]'), text).toBeNull();
      expect(el.textContent).toBe(text);
    }
  });

  it('boş mətn hissələri üçün element yaranmır', () => {
    const el = show('[[1, 2], [3, 4]]');
    expect(el.children).toHaveLength(1);
    expect(Array.from(el.querySelectorAll('span:not([aria-hidden])')).filter((s) => !s.textContent)).toHaveLength(0);
    expect(show('').childNodes).toHaveLength(0);
  });

  it('axtarılan söz formulun içində də işarələnir', () => {
    const marks = (text: string, mark: string) =>
      Array.from(render(<MathText text={text} mark={mark} />).container.querySelectorAll('mark'), (m) => m.textContent);
    expect(marks('x²/25 kəsri', '25')).toEqual(['25']);
    expect(marks('[[7, 2], [3, 7]]', '7')).toEqual(['7', '7']);
    expect(marks('A_n^k düsturu', 'a_n')).toEqual(['A', 'n']);
    expect(marks('İki Matris', 'matris')).toEqual(['Matris']);
    expect(marks('Matris', '')).toEqual([]);
  });
});

describe('MathText: əlavə yazılışlar', () => {
  const all = (text: string, selector: string) => Array.from(show(text).querySelectorAll(selector), (x) => x.textContent);

  it('indeks və üstlər', () => {
    expect(all('H_2O', 'sub')).toEqual(['2']);
    expect(all('log_2 8', 'sub')).toEqual(['2']);
    expect(all('∫_0^1 x^2 dx', 'sub, sup')).toEqual(['0', '1', '2']);
    expect(all('lim_(x→0) f', 'sub')).toEqual(['x→0']);
    expect(all('x^-1 və 10^3', 'sup')).toEqual(['-1', '3']);
    expect(all('[[1, 2], [3, 4]]^-1', 'sup')).toEqual(['-1']);
    expect(all('max_value file_2', 'sub')).toEqual([]);
  });

  it('funksiya və törəmə kəsrləri', () => {
    expect(fractions('sin(x)/x')).toEqual([['sin(x)', 'x']]);
    expect(fractions('lim_(x→0) sin x/x')).toEqual([['sin x', 'x']]);
    expect(fractions('dy/dx')).toEqual([['dy', 'dx']]);
    expect(fractions('de/da')).toEqual([]);
    expect(fractions('log_2(8)/3')).toEqual([['log2(8)', '3']]);
    expect(fractions('e^(x/2)')).toEqual([]);
  });

  it('köklər', () => {
    expect(all('√(x+1)', '[data-root]')).toEqual(['√x+1']);
    expect(all('sqrt(4)', '[data-root]')).toEqual(['√4']);
    expect(all('√(x/2)', '[data-root] [data-frac]')).toEqual(['x/2']);
    expect(all('√3/2', '[data-frac] [data-root]')).toEqual(['√3']);
  });

  it('müqayisə işarələri və LaTeX', () => {
    expect(show('x<=5, y>=2').textContent).toBe('x≤5, y≥2');
    expect(fractions('$\\frac{a+1}{\\sqrt{b}}$')).toEqual([['a+1', '√b']]);
    expect(show('$x^{2} \\cdot \\pi$').textContent).toBe('x2 · π');
    expect(fractions('\\sqrt{x+1}/2')).toEqual([['√x+1', '2']]);
    expect(show('[[1, 2], [3, 4]]^-1').querySelector('sup')!.className).toBe('top-0 align-top');
    expect(show('qiymət $5 və $10').textContent).toBe('qiymət $5 və $10');
  });
});

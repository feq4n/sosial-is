import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from '@/components/chat/Markdown';

describe('Markdown (AI cavabları)', () => {
  it('başlıq, qalın, kursiv, sətirdaxili kod və siyahıları göstərir', () => {
    const { container } = render(<Markdown text={'## Başlıq\n\nBu **vacibdir** və *kursiv* `kod`.\n\n- bir\n- iki\n\n1. a\n2. b'} />);
    expect(screen.getByRole('heading', { name: 'Başlıq' })).toBeInTheDocument();
    expect(container.querySelector('strong')).toHaveTextContent('vacibdir');
    expect(container.querySelector('em')).toHaveTextContent('kursiv');
    expect(container.querySelector('p code')).toHaveTextContent('kod');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(2);
  });

  it('kod blokunu olduğu kimi (HTML kimi yox) göstərir', () => {
    const { container } = render(<Markdown text={'```js\nconst a = "<b>x</b>";\nif (a) {}\n```'} />);
    const code = container.querySelector('pre code') as HTMLElement;
    expect(code.textContent).toBe('const a = "<b>x</b>";\nif (a) {}');
    expect(code.querySelector('b')).toBeNull();
    expect(screen.getByLabelText('js kod bloku')).toBeInTheDocument();
  });

  it('xam HTML və təhlükəli keçidlər icra olunmur', () => {
    const { container } = render(<Markdown text={'<img src=x onerror=alert(1)> <script>alert(1)</script>\n\n[pis](javascript:alert(1)) [yaxşı](https://example.com/a)'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<script>alert(1)</script>');
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://example.com/a');
    expect(links[0]).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(links[0]).toHaveAttribute('target', '_blank');
  });

  it('cədvəl və [n] istinadlarını göstərir, qapanmamış kod blokunda donmur', () => {
    const { container } = render(<Markdown text={'| Ad | Rol |\n|---|---|\n| Ana | Sosial işçi |\n\nMənbə [1].\n\n```\nqapanmamış'} />);
    expect(container.querySelectorAll('th')).toHaveLength(2);
    expect(container.querySelector('td')).toHaveTextContent('Ana');
    expect(screen.getByText('[1]')).toBeInTheDocument();
    expect(container.querySelector('pre')).toHaveTextContent('qapanmamış');
  });

  it('Azərbaycan hərfləri və boş mətn problemsiz işləyir', () => {
    const { container, rerender } = render(<Markdown text="Əhəmiyyətli: ığüşöçə İ" />);
    expect(container).toHaveTextContent('Əhəmiyyətli: ığüşöçə İ');
    rerender(<Markdown text="" />);
    expect(container.textContent).toBe('');
  });

  it('modelin HTML cədvəlini cədvəl kimi göstərir (yarımçıq olsa da)', () => {
    const text = 'Qeyd:\n<table>\n<tr>\n<th>İzah</th>\n<th>Cavab</th>\n</tr>\n<tr>\n<td>CPU</td>\n<td><b>Prosessor</b><img src=x onerror=alert(1)></td>\n</tr>\n</table>\nSon.';
    const { container, rerender } = render(<Markdown text={text} />);
    expect(container.querySelectorAll('th')).toHaveLength(2);
    expect(container.querySelector('td strong')).toHaveTextContent('Prosessor');
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('Son.');
    expect(container.textContent).not.toContain('<tr>');
    rerender(<Markdown text={'<table>\n<tr><td>RAM</td><td>yaddaş'} />);
    expect(container.querySelectorAll('td')).toHaveLength(2);
  });

  it('LaTeX düsturunu oxunaqlı mətn edir və nömrələməni saxlayır; koda toxunmur', () => {
    const text = '1. Bir\n\n\\[\n80\\ \\text{Mbps} \\div 8 = 10\\ \\text{MB/s}\n\\]\n\n2. İki \\(\\frac{a+b}{2}\\)\n\n`\\(x\\)`';
    const { container } = render(<Markdown text={text} />);
    expect(container).toHaveTextContent('80 Mbps ÷ 8 = 10 MB/s');
    expect(container).toHaveTextContent('(a+b) / 2');
    expect(container.querySelectorAll('ol')[1]).toHaveAttribute('start', '2');
    expect(container.querySelector('code')?.textContent).toBe('\\(x\\)');
  });
});

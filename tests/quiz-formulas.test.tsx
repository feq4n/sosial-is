// @vitest-environment jsdom
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { printQuiz } from '@/lib/quizPrint';
import { QuizReports } from '@/pages/admin/QuizReports';
import AdminQuizzes from '@/pages/admin/Quizzes';
import { Practice } from '@/pages/public/Quiz';

const question = vi.hoisted(() => ({ id: 'q1', q: 'Hesabla x²/25', o: ['(a+b)/2', '[[1, 2], [3, 4]]'], c: 0, level: 1 }));

vi.mock('@/lib/supabase', async (original) => ({
  ...(await original<object>()),
  supabase: { from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [{ id: 'r', question: 'x²/25 səhvdir', note: '' }] }) }) }) }) },
}));
vi.mock('@/services/quiz', () => ({ listBanks: async () => [{ id: 'b', title: 'Riyaziyyat', questions: [question] }], addBank: vi.fn(), updateBank: vi.fn(), deleteBank: vi.fn() }));
vi.mock('@/services/quizProgress', async (original) => ({
  ...(await original<object>()),
  bankStats: async () => ({ students: 1, answers: 1, correct: 0, hardest: [{ id: 'q1', wrong: 3 }] }),
}));
vi.mock('@/pages/admin/QuizTrash', () => ({ QuizTrash: () => null }));
vi.mock('@/pages/admin/AiCacheList', () => ({ AiCacheList: () => null }));
vi.mock('@/pages/admin/QuizAnalysis', () => ({ QuizAnalysis: () => null }));
vi.mock('@/components/admin/GuestLink', () => ({ GuestLink: () => null }));
vi.mock('@/components/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

const practice = () => render(<MemoryRouter><Practice load={async () => [{ id: 'b', title: 'Fənn', questions: [question, { ...question, id: 'q2' }] }] as never} /></MemoryRouter>);

describe('formullar səhifələrdə', () => {
  it('variant mətni bir span içindədir', async () => {
    practice();
    fireEvent.click(await screen.findByRole('button', { name: /^Sınaq/ }));
    const buttons = document.querySelectorAll('#qz-focus button[data-k="1"], #qz-focus button[data-k="2"]');
    expect(buttons).toHaveLength(2);
    buttons.forEach((b) => {
      expect(b.children).toHaveLength(2);
      expect(b.lastElementChild!.className).toBe('min-w-0 flex-1');
    });
  });

  it('axtarış formullu sualda sözü işarələyir', async () => {
    practice();
    fireEvent.click(await screen.findByRole('button', { name: /^Oxu və axtar/ }));
    fireEvent.change(screen.getByLabelText('Sual axtar'), { target: { value: '25' } });
    expect(document.querySelector('#qz-focus [data-frac] mark')?.textContent).toBe('25');
  });

  it('səhv bildirişlərində formul çəkilir', async () => {
    const { container } = render(<QuizReports />);
    await waitFor(() => expect(container.querySelector('[data-frac]')).not.toBeNull());
  });

  it('ən çox səhv edilən suallarda formul çəkilir', async () => {
    render(<MemoryRouter><AdminQuizzes /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Statistika' }));
    const title = await screen.findByText('Ən çox səhv edilən suallar:');
    expect(title.nextElementSibling!.querySelector('[data-frac]')).not.toBeNull();
  });
});

describe('çap', () => {
  const popup = () => {
    const doc = document.implementation.createHTMLDocument('');
    const print = vi.fn();
    vi.spyOn(window, 'open').mockReturnValue({ document: doc, print } as unknown as Window);
    return { doc, print };
  };

  it('formullar ekrandakı kimi çəkilir və HTML mətn kimi qalır', async () => {
    const { doc, print } = popup();
    printQuiz('<img src=x onerror=alert(1)>', [{ q: '<script>x</script> x²/25', o: ['[[1, 2], [3, 4]]', '<b>a</b>'], c: 0 }], true);
    expect(doc.querySelector('[data-frac]')).not.toBeNull();
    expect(doc.querySelector('.inline-grid')).not.toBeNull();
    expect(doc.querySelector('img, script, b')).toBeNull();
    expect(doc.body.textContent).toContain('<script>x</script>');
    expect(doc.body.textContent).toContain('✓');
    await waitFor(() => expect(print).toHaveBeenCalled());
  });

  it('stillər köçürülür və yüklənəndən sonra çap edilir', async () => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/assets/app.css' });
    document.head.append(link);
    const { doc, print } = popup();
    printQuiz('T', [], false);
    const copy = doc.head.querySelector('link')!;
    expect(copy.getAttribute('href')).toBe(link.href);
    await Promise.resolve();
    expect(print).not.toHaveBeenCalled();
    copy.dispatchEvent(new Event('load'));
    await waitFor(() => expect(print).toHaveBeenCalled());
    link.remove();
  });
});

describe('redaktor, AI keşi və yoxlama skripti', () => {
  it('redaktorda önbaxış formulu çəkir', async () => {
    render(<MemoryRouter><AdminQuizzes /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Redaktə et' }));
    fireEvent.change(screen.getByLabelText('Sual filtri'), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: /Hesabla/ }));
    expect(screen.getByRole('region', { name: 'Önbaxış' }).querySelectorAll('[data-frac]')).toHaveLength(2);
  });

  it('skript yalnız xam qalan mətni göstərir', () => {
    const file = join(tmpdir(), `formulas-${process.pid}.json`);
    writeFileSync(file, JSON.stringify([{ q: 'x²/25', o: ['\\oint f', 'H_2O'] }]));
    const out = execFileSync('node', ['scripts/check-formulas.mjs', file], { encoding: 'utf8' });
    rmSync(file);
    expect(out).toContain('\\oint f');
    expect(out).toContain('1 mətn xam görünə bilər');
  });
});

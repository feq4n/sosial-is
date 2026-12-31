// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Practice } from '../src/pages/public/Quiz';

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

it('test tam ekranda açılır, klaviatura işləyir, çıxanda normal rejim qayıdır', async () => {
  let full: Element | null = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => full });
  const enter = vi.fn(async () => { full = document.documentElement; });
  const exit = vi.fn(async () => { full = null; });
  Object.assign(document.documentElement, { requestFullscreen: enter });
  Object.assign(document, { exitFullscreen: exit });
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const questions = [1, 2, 3].map((n) => ({ q: `Sual mətni ${n}`, o: ['a', 'b', 'c'], c: 0, level: 1 }));
  render(<MemoryRouter><Practice load={async () => [{ id: 'x', title: 'Fənn', questions }] as never} /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: /^Sınaq/ }));
  expect(enter).toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: '2' });
  expect(document.querySelector('[data-k="2"]')?.getAttribute('aria-pressed')).toBe('true');
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(screen.getByText('2 / 3')).toBeTruthy();

  const back = screen.getByRole('button', { name: /Rejimlərə qayıt/ });
  fireEvent.click(back);
  expect(ask).toHaveBeenCalled();
  expect(exit).not.toHaveBeenCalled();
  ask.mockReturnValue(true);
  fireEvent.click(back);
  expect(exit).toHaveBeenCalled();

  // "Geri" düyməsi açıq testi bağlayır
  await waitFor(() => expect(history.state?.qz).toBeFalsy());
  fireEvent.click(screen.getByRole('button', { name: /^Sınaq/ }));
  expect(history.state?.qz).toBe(true);
  history.back();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

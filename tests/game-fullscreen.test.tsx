// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GameFullscreen from '../src/components/GameFullscreen';

afterEach(cleanup);

it('oyun boyu tam ekran: giriş, toxunuşla təkrar cəhd, düymə və çıxış', () => {
  let full: Element | null = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => full });
  const changed = () => act(() => { document.dispatchEvent(new Event('fullscreenchange')); });
  // İlk cəhd brauzer tərəfindən rədd edilir (toxunuş olmayıb)
  const enter = vi.fn(async () => { full = document.documentElement; }).mockImplementationOnce(async () => { throw new Error('gesture'); });
  const exit = vi.fn(async () => { full = null; });
  Object.assign(document.documentElement, { requestFullscreen: enter });
  Object.assign(document, { exitFullscreen: exit });

  const view = render(<GameFullscreen />);
  expect(enter).toHaveBeenCalledTimes(1);
  fireEvent.pointerUp(document.body);
  expect(enter).toHaveBeenCalledTimes(2);
  changed();
  fireEvent.click(screen.getByRole('button', { name: 'Tam ekrandan çıx' }));
  changed();
  // İstifadəçi özü çıxıbsa, toxunuş onu geri qaytarmır
  fireEvent.pointerUp(document.body);
  expect(enter).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Tam ekran' }));
  view.unmount();
  expect(exit).toHaveBeenCalledTimes(2);
});

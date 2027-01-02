// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AiCacheList } from '@/pages/admin/AiCacheList';

vi.mock('@/lib/supabase', () => {
  const rows = { data: [{ key: 'k', question: 'x²/25', response: { reply: 'r' } }] };
  const chain: Record<string, unknown> = { then: (done: (v: unknown) => unknown) => Promise.resolve(rows).then(done) };
  for (const name of ['select', 'ilike', 'order', 'limit']) chain[name] = () => chain;
  return { supabase: { from: () => chain } };
});

it('AI keşində sual formul kimi göstərilir', async () => {
  const { container } = render(<AiCacheList />);
  container.querySelectorAll('details').forEach((d) => { d.open = true; fireEvent(d, new Event('toggle')); });
  const input = screen.queryByRole('textbox') ?? screen.queryByRole('searchbox');
  if (input) fireEvent.change(input, { target: { value: 'x' } });
  screen.queryAllByRole('button').forEach((b) => fireEvent.click(b));
  await waitFor(() => expect(container.querySelector('summary [data-frac]')).not.toBeNull());
});

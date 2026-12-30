import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

function handles(path: string, mode = 'navigate') {
  const listeners: Record<string, (e: unknown) => void> = {};
  const self = { addEventListener: (n: string, f: (e: unknown) => void) => { listeners[n] = f; }, location: { origin: 'https://sosial-is.info' } };
  const caches = { match: () => Promise.resolve(undefined) };
  new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8'))(self, caches, () => Promise.resolve());
  const respondWith = vi.fn();
  listeners.fetch!({ request: { method: 'GET', mode, url: `https://sosial-is.info${path}` }, respondWith });
  return respondWith.mock.calls.length > 0;
}

describe('service worker: Bilik ruleti', () => {
  it('oyun səhifəsinə köhnə keş vermir', () => {
    expect(handles('/d?c=ABC123')).toBe(false);
    expect(handles('/dashboard/duel')).toBe(false);
  });
  it('başqa səhifələrin offline rejimi qalır', () => expect(handles('/quiz')).toBe(true));
});

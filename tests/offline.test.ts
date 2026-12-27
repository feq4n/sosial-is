import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNetworkError, withCache } from '@/lib/offline';

afterEach(() => vi.useRealTimers());

describe('offline yaddaş', () => {
  it('şəbəkə alınmayanda sonuncu nəticəni qaytarır', async () => {
    const fail = () => Promise.reject(new Error('offline'));
    await expect(withCache('t', fail)).rejects.toThrow('offline');
    await withCache('t', async () => [1]);
    await expect(withCache('t', fail)).resolves.toEqual([1]);
  });

  it('server rədd edəndə köhnə nüsxəni göstərmir', async () => {
    await withCache('g', async () => [1], isNetworkError);
    await expect(withCache('g', () => Promise.reject(new Error('bad-link')), isNetworkError)).rejects.toThrow('bad-link');
    await expect(withCache('g', () => Promise.reject(new Error('TypeError: Failed to fetch')), isNetworkError)).resolves.toEqual([1]);
  });

  it('şəbəkə ləng olanda saxlanan nüsxəni verir', async () => {
    await withCache('s', async () => [1]);
    vi.useFakeTimers();
    const result = withCache('s', () => new Promise<number[]>(() => {}));
    await vi.advanceTimersByTimeAsync(6000);
    await expect(result).resolves.toEqual([1]);
  });
});

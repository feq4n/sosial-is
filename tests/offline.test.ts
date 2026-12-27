import { describe, expect, it } from 'vitest';
import { withCache } from '@/lib/offline';

describe('offline yaddaş', () => {
  it('şəbəkə alınmayanda sonuncu nəticəni qaytarır', async () => {
    const fail = () => Promise.reject(new Error('offline'));
    await expect(withCache('t', fail)).rejects.toThrow('offline');
    await withCache('t', async () => [1]);
    await expect(withCache('t', fail)).resolves.toEqual([1]);
  });
});

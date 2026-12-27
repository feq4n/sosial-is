import { describe, expect, it } from 'vitest';
import { coolingLeft, stateOf, type Stat } from '@/lib/aiStatus';

const now = Date.parse('2026-12-27T12:00:00Z');
const at = (sec: number) => new Date(now + sec * 1000).toISOString();
const stat = (x: Partial<Stat>): Stat => ({ id: 'a', day: '2026-12-27', ok_today: 0, errors_today: 0, last_ok_at: null, last_error_at: null, last_status: null, cooling_until: null, model: '', remaining_requests: null, remaining_tokens: null, ...x });

describe('AI açarının vəziyyəti', () => {
  it('vəziyyəti düzgün təyin edir', () => {
    expect(stateOf(false, undefined, now)).toBe('off');
    expect(stateOf(true, undefined, now)).toBe('idle');
    expect(stateOf(true, stat({ last_ok_at: at(-60) }), now)).toBe('active');
    expect(stateOf(true, stat({ last_ok_at: at(-600) }), now)).toBe('idle');
    expect(stateOf(true, stat({ cooling_until: at(30), last_status: 429 }), now)).toBe('cooling');
    expect(stateOf(true, stat({ last_status: 401 }), now)).toBe('key');
    expect(stateOf(true, stat({ last_error_at: at(-90), last_status: 500 }), now)).toBe('error');
    expect(coolingLeft(stat({ cooling_until: at(30) }), now)).toBe(30);
  });
});

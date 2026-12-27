export interface Stat {
  id: string; day: string; ok_today: number; errors_today: number; last_ok_at: string | null; last_error_at: string | null;
  last_status: number | null; cooling_until: string | null; model: string; remaining_requests: number | null; remaining_tokens: number | null;
}
export type State = 'off' | 'key' | 'cooling' | 'error' | 'active' | 'idle';
export const STATES: Record<State, string> = { active: 'Aktiv', idle: 'Boşda', cooling: 'Soyumada', error: 'Xəta', key: 'Açar işləmir', off: 'Sönülü' };
const ACTIVE = 5 * 60_000;

export const coolingLeft = (s: Stat | undefined, now: number) => Math.max(0, Math.ceil((Date.parse(s?.cooling_until ?? '') - now) / 1000) || 0);
export function stateOf(enabled: boolean, s: Stat | undefined, now: number): State {
  if (!enabled) return 'off';
  if (s?.last_status === 401 || s?.last_status === 403) return 'key';
  if (coolingLeft(s, now)) return 'cooling';
  const ok = Date.parse(s?.last_ok_at ?? '') || 0;
  const bad = Date.parse(s?.last_error_at ?? '') || 0;
  if (bad > ok && now - bad < ACTIVE) return 'error';
  return ok && now - ok < ACTIVE ? 'active' : 'idle';
}

export type DuelPower = 'hint' | 'time' | 'risk' | 'shield' | 'aim';
import { supabase } from '@/lib/supabase';
import { need } from './db';

export interface DuelPlayer { avatar: string | null; seat: number; aim: number | null; lost: number; power: DuelPower | null; name: string; lives: number; me: boolean; answered: boolean; hit: boolean; pick: number | null; winner: boolean; wins?: number }
export interface DuelState { bonus: number; used: DuelPower[]; hint: number[] | null;
  code: string; status: 'lobby' | 'question' | 'reveal' | 'done'; round: number; maxLives: number; host: boolean; xp: number; left: number;
  question: { q: string; o: string[]; c: number | null } | null; players: DuelPlayer[];
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  need();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

/** Server hesabsız oyunçunun adına nişan əlavə edir; oyunda hamı eyni göstərilir. */
export const plainNames = (state: DuelState): DuelState =>
  state?.players ? { ...state, players: state.players.map((p) => ({ ...p, name: p.name.replace(/ \(qonaq\)$/, '') })) } : state;

export const AVATARS = ['🦊', '🐺', '🐻', '🦉', '🐯', '🐸', '🐙', '🦈', '🦁', '🐼', '🐨', '🐵', '🐰', '🐱', '🐶', '🐢', '🐧', '🦄', '🐲', '🦅'];

/** Brauzer yaddaşı bağlı olsa belə işləyir. */
export const stored = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* yaddaş bağlıdır */ } },
};
let memoryKey = '';
const guestKey = () => {
  memoryKey ||= stored.get('duel-guest-key') || crypto.randomUUID();
  stored.set('duel-guest-key', memoryKey);
  return memoryKey;
};

export function duelClient(guest: boolean) {
  const call = <T,>(action: string, code: string, fn: string, args: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    guest ? rpc<T>('duel_guest', { p_key: guestKey(), p_action: action, p_code: code, p_args: extra })
      : rpc<T>(fn, { p_code: code, ...args });
  return {
    create: (bank: string, lives: number) => rpc<string>('duel_create', { p_bank: bank, p_lives: lives }),
    start: (code: string) => rpc<void>('duel_start', { p_code: code }),
    rematch: (code: string) => rpc<void>('duel_rematch', { p_code: code }),
    join: (code: string) => call<string>('join', code, 'duel_join', {}, { name: stored.get('duel-guest-name') }),
    state: (code: string) => call<DuelState>('state', code, 'duel_state', {}).then(plainNames),
    answer: (code: string, round: number, pick: number) => call<void>('answer', code, 'duel_answer', { p_round: round, p_pick: pick }, { round, pick }),
    use: (code: string, round: number, power: DuelPower, target?: number) => call<void>('use', code, 'duel_use', { p_round: round, p_power: power, p_target: target ?? null }, { round, power, target: target ?? null }),
    avatar: (code: string, avatar: string) => call<void>('avatar', code, 'duel_avatar', { p_avatar: avatar }, { avatar }),
    leave: (code: string) => call<void>('leave', code, 'duel_leave', {}),
  };
}

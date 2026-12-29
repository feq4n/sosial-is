export type DuelPower = 'hint' | 'time' | 'risk' | 'shield' | 'aim';
import { supabase } from '@/lib/supabase';
import { need } from './db';

export interface DuelPlayer { seat: number; aim: number | null; lost: number; power: DuelPower | null; name: string; lives: number; me: boolean; answered: boolean; hit: boolean; pick: number | null; winner: boolean }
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

export const duel = {
  create: (bank: string, lives: number) => rpc<string>('duel_create', { p_bank: bank, p_lives: lives }),
  join: (code: string) => rpc<string>('duel_join', { p_code: code }),
  start: (code: string) => rpc<void>('duel_start', { p_code: code }),
  state: (code: string) => rpc<DuelState>('duel_state', { p_code: code }),
  answer: (code: string, round: number, pick: number) => rpc<void>('duel_answer', { p_code: code, p_round: round, p_pick: pick }),
  use: (code: string, round: number, power: DuelPower, target?: number) => rpc<void>('duel_use', { p_code: code, p_round: round, p_power: power, p_target: target ?? null }),
  leave: (code: string) => rpc<void>('duel_leave', { p_code: code }),
};

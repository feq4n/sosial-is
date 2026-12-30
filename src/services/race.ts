import { supabase } from '@/lib/supabase';
import { need } from './db';

export interface RacePlayer { id: string; name: string; avatar: string; color: string | null; distance: number; correct: number; answered: boolean; me: boolean; finishedAt: string | null; streak: number; nitro: number; nitroArmed: boolean; neon?: number }
export interface RaceState { code: string; status: 'lobby'|'question'|'reveal'|'done'; round: number; left: number; host: boolean; bankTitle: string; question: { q: string; o: string[]; level: number } | null; players: RacePlayer[]; last: { q: string; answer: string; ok: boolean } | null; result: { correct: number; distance: number; pick: number | null } | null }
let guest: { name: string } | null = null;
export function setRaceGuest(value: { name: string } | null) { guest = value; }
let memoryKey = '';
function guestKey() {
  try { memoryKey ||= localStorage.getItem('race-guest-key') ?? ''; } catch { /* yaddaş bağlıdır */ }
  memoryKey ||= crypto.randomUUID();
  try { localStorage.setItem('race-guest-key', memoryKey); } catch { /* yaddaş bağlıdır */ }
  return memoryKey;
}
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> { need(); const {data,error}=await (guest ? supabase.rpc('race_guest',{p_key:guestKey(),p_fn:name,p_args:{...args,name:guest.name}}) : supabase.rpc(name,args)); if(error) throw error; return data as T; }
export interface RaceExtra { total: number; secs: number; players: Record<string, { neon?: number; watch: boolean; shield: boolean; slowed: boolean; used: string[]; react: string | null }> }
export function subscribeRace(code: string, onChange: () => void) {
 const channel = supabase.channel(`race:${code.toUpperCase()}`, { config: { private: false, broadcast: { self: false } } });
 channel.on('broadcast', { event: 'race-change' }, () => onChange());
 channel.subscribe();
 return () => { void supabase.removeChannel(channel); };
}

export const raceClient = {
 create: (bank: string) => rpc<string>('race_create',{p_bank:bank}),
 join: (code: string) => rpc<string>('race_join',{p_code:code}),
 start: (code: string) => rpc<void>('race_start',{p_code:code}),
 state: (code: string) => rpc<RaceState>('race_state',{p_code:code}),
 answer: (code: string, round: number, pick: number) => rpc<void>('race_answer',{p_code:code,p_round:round,p_pick:pick}),
 leave: (code: string) => rpc<void>('race_leave',{p_code:code}),
 rematch: (code: string) => rpc<void>('race_rematch',{p_code:code}),
 car: (code: string, car: number) => rpc<void>('race_set_car',{p_code:code,p_car:car}),
 extra: (code: string) => rpc<RaceExtra>('race_extra',{p_code:code}),
 setup: (code: string, total: number, secs: number, watch: boolean) => rpc<void>('race_setup',{p_code:code,p_total:total,p_secs:secs,p_watch:watch}),
 power: (code: string, kind: string) => rpc<number[] | null>('race_power',{p_code:code,p_kind:kind}),
 react: (code: string, emoji: string) => rpc<void>('race_react',{p_code:code,p_emoji:emoji}),
 me: (code: string) => rpc<{ xp: number; ghost: number[] | null }>('race_me',{p_code:code}),
 neon: (code: string, neon: number) => rpc<void>('race_set_neon',{p_code:code,p_neon:neon}),
 nitro: (code: string) => rpc<void>('race_nitro',{p_code:code}),
};

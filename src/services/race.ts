import { supabase } from '@/lib/supabase';
import { need } from './db';

export interface RacePlayer { id: string; name: string; avatar: string; color: string | null; distance: number; correct: number; answered: boolean; me: boolean; finishedAt: string | null; streak: number; nitro: number; nitroArmed: boolean }
export interface RaceState { code: string; status: 'lobby'|'question'|'reveal'|'done'; round: number; left: number; host: boolean; bankTitle: string; question: { q: string; o: string[]; level: number } | null; players: RacePlayer[]; last: { q: string; answer: string; ok: boolean } | null; result: { correct: number; distance: number; pick: number | null } | null }
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> { need(); const {data,error}=await supabase.rpc(name,args); if(error) throw error; return data as T; }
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
 nitro: (code: string) => rpc<void>('race_nitro',{p_code:code}),
};

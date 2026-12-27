import { supabase } from '@/lib/supabase';
import type { ItemRow } from '@/lib/itemAnalysis';
import type { AnswerEvent, Me, ServerRow } from '@/lib/quizStats';

/** Növbədəki cavabları göndərir, sonra serverdəki vəziyyəti qaytarır. */
export async function syncProgress(bankId: string, events: AnswerEvent[]): Promise<ServerRow[]> {
  for (let from = 0; from < events.length; from += 500) {
    const { error } = await supabase.rpc('quiz_sync', { p_bank: bankId, p_events: events.slice(from, from + 500) });
    if (error) throw error;
  }
  const { data, error } = await supabase.from('quiz_progress').select('question_id, box, due_at').eq('bank_id', bankId);
  if (error) throw error;
  return data as ServerRow[];
}

export async function myQuizStats(): Promise<Me> {
  const { data, error } = await supabase.rpc('quiz_me');
  if (error) throw error;
  return data as Me;
}

export interface Rank { place: number; name: string; me: boolean; xp: number; solved: number; accuracy: number }
export async function leaderboard(period: 'week' | 'month'): Promise<Rank[]> {
  const { data, error } = await supabase.rpc('quiz_combined_leaderboard', { p_token: null, p_guest: null, p_period: period });
  if (error) throw error;
  return data as Rank[];
}

export interface BankStats { students: number; answers: number; correct: number; hardest: { id: string; wrong: number }[] }
export async function bankStats(bankId: string): Promise<BankStats> {
  const { data, error } = await supabase.rpc('quiz_bank_stats', { p_bank: bankId });
  if (error) throw error;
  return data as BankStats;
}

export async function itemAnalysis(bankId: string): Promise<ItemRow[]> {
  const { data, error } = await supabase.rpc('quiz_item_analysis', { p_bank: bankId });
  if (error) throw error;
  return data as ItemRow[];
}

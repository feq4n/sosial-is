import { supabase } from '@/lib/supabase';
import type { Question } from '@/lib/quiz';
import { expectRows, need, unwrap } from './db';

export interface Bank { id: string; title: string; questions: Question[] }

export async function listBanks(): Promise<Bank[]> {
  need();
  return unwrap<Bank[]>(await supabase.from('quiz_banks').select('id, title, questions').order('created_at', { ascending: false }));
}
export async function addBank(title: string, questions: Question[]) {
  need();
  expectRows(unwrap(await supabase.from('quiz_banks').insert({ title: title.trim(), questions }).select('id')));
}
export async function updateBank(id: string, title: string, questions: Question[]) {
  need();
  expectRows(unwrap(await supabase.from('quiz_banks').update({ title: title.trim(), questions }).eq('id', id).select('id')));
}
export async function deleteBank(id: string) {
  need();
  expectRows(unwrap(await supabase.from('quiz_banks').delete().eq('id', id).select('id')));
}

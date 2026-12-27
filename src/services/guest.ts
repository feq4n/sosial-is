import { supabase } from '@/lib/supabase';
import type { AnswerEvent, Me } from '@/lib/quizStats';
import type { Rank } from '@/services/quizProgress';
import type { StudentChoice } from '@/services/colloquium';
import type { ExamItem } from '@/services/exams';
import type { Bank } from '@/services/quiz';
import { expectRows, fromRow, isUuid, need, unwrap } from './db';

export type Section = 'tests' | 'exams';

async function guest<T>(fn: string, token: string, args: Record<string, string> = {}): Promise<T> {
  need();
  if (!isUuid(token)) throw new Error('bad-link');
  return unwrap<T>(await supabase.rpc(fn, { p_token: token, ...args }));
}
export const guestQuizzes = (t: string) => guest<Bank[]>('guest_quizzes', t);
export const guestGroups = (t: string) => guest<string[] | null>('guest_exam_groups', t);
export const guestSearch = (t: string, group: string, query: string) => guest<StudentChoice[]>('guest_exam_search', t, { p_group: group, p_query: query.trim() });
export const guestExams = async (t: string, group: string, name: string) =>
  (await guest<Record<string, unknown>[]>('guest_exams', t, { p_group: group, p_name: name })).map((r) => fromRow<ExamItem>(r));

export async function getGuestToken(section: Section) {
  need();
  return unwrap<{ token: string }>(await supabase.from('guest_links').select('token').eq('section', section).single()).token;
}
export async function renewGuestToken(section: Section) {
  need();
  expectRows(unwrap(await supabase.from('guest_links').update({ token: crypto.randomUUID() }).eq('section', section).select('section')));
}

export interface Guest { token: string; id: string; name: string }
export async function guestSync(g: Guest, bank: string, events: AnswerEvent[]) {
  return guest<Me>('quiz_guest_sync', g.token, { p_guest: g.id, p_name: g.name, p_bank: bank, p_events: events.slice(0, 500) as never });
}
export const guestLeaderboard = (g: Guest, period: string) => guest<Rank[]>('quiz_combined_leaderboard', g.token, { p_guest: g.id, p_period: period });

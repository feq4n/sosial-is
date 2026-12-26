import { supabase } from '@/lib/supabase';
import type { ExamRow } from '@/lib/exams';
import { nameKey } from '@/lib/schedule';
import { fromRow, likeEscape, need, unwrap } from './db';

export interface ExamItem { subject: string; date?: string; start?: string; end?: string; format?: string; place?: string }
export interface MyExams {
  session: { id: string; title: string; note?: string } | null;
  state: 'matched' | 'choose' | 'missing' | null;
  confirmed?: boolean;
  groups?: string[];
  defaults?: { group?: string | null; query?: string | null };
  student: { name: string; group: string } | null;
  items: ExamItem[];
}

export async function getMyExams(): Promise<MyExams> {
  need();
  const raw = unwrap(await supabase.rpc('my_exams')) as MyExams | null;
  if (!raw?.session) return { session: null, state: null, student: null, items: [] };
  return { ...raw, items: (raw.items ?? []).map((i) => fromRow<ExamItem>(i as unknown as Record<string, unknown>)) };
}

export async function searchExamStudents(group: string, query: string): Promise<{ id: number; name: string }[]> {
  need();
  const rows = unwrap(await supabase.rpc('search_exam_students', { p_group: group, p_query: query.trim() })) as { id: number; name: string }[] | null;
  return Array.isArray(rows) ? rows.map((r) => ({ id: Number(r.id), name: String(r.name) })) : [];
}
export async function linkMyExamStudent(id: number) { need(); unwrap(await supabase.rpc('link_exam_student', { p_student_id: id })); }
export async function confirmExamStudent() { need(); unwrap(await supabase.rpc('confirm_exam_student')); }
export async function resetExamStudent() { need(); unwrap(await supabase.rpc('reset_exam_student')); }

export interface ExamSession {
  id: string; title: string; sourceName?: string; note?: string; entryCount: number; studentCount: number; groupCount: number;
  firstDate?: string; lastDate?: string; groups: string[]; isActive: boolean; createdAt: string;
}

export async function listExamSessions(): Promise<ExamSession[]> {
  need();
  const rows = unwrap(await supabase.from('exam_sessions')
    .select('id, title, source_name, note, entry_count, student_count, group_count, first_date, last_date, groups, is_active, created_at')
    .order('created_at', { ascending: false }).limit(10)) as Record<string, unknown>[];
  return rows.map((r) => fromRow<ExamSession>(r, ['createdAt']));
}

const call = async (fn: string, args: Record<string, unknown>) => { need(); return unwrap(await supabase.rpc(fn, args)); };

export const publishExams = (title: string, source: string, note: string, rows: ExamRow[]) =>
  call('publish_exams', { p_title: title.trim(), p_source: source, p_note: note.trim() || null, p_rows: rows });
export const activateExamSession = (id: string) => call('activate_exam_session', { p_id: id });
export const deleteExamSession = (id: string) => call('delete_exam_session', { p_id: id });
export const deleteExamEntry = (id: number) => call('admin_delete_exam_entry', { p_id: id });

export interface ExamPatch { date: string | null; start: string | null; end: string | null; format: string | null; place: string | null }
export const updateExamEntry = async (id: number, p: ExamPatch, applyGroup = false) => Number(await call('admin_update_exam_entry', {
  p_id: id, p_date: p.date, p_start: p.start, p_end: p.end, p_format: p.format, p_place: p.place, p_apply_group: applyGroup,
}) ?? 0);

export interface ExamEntry {
  id: number; studentName: string; groupCode: string; subject: string;
  examDate?: string; startTime?: string; endTime?: string; format?: string; place?: string;
}
export const EXAM_ENTRY_LIMIT = 100;
const ENTRY_COLUMNS = 'id, student_name, group_code, subject, exam_date, start_time, end_time, format, place';

export async function searchExamEntries(f: { sessionId: string; query?: string; group?: string; date?: string }) {
  need();
  let q = supabase.from('exam_entries').select(ENTRY_COLUMNS).eq('session_id', f.sessionId);
  const text = f.query ? nameKey(f.query) : '';
  if (text) q = q.ilike('student_key', `%${likeEscape(text)}%`);
  if (f.group) q = q.eq('group_code', f.group);
  if (f.date) q = q.eq('exam_date', f.date);
  const rows = unwrap(await q.order('group_code').order('exam_date', { nullsFirst: false }).order('start_time').order('student_name').limit(EXAM_ENTRY_LIMIT + 1)) as Record<string, unknown>[];
  return { rows: rows.slice(0, EXAM_ENTRY_LIMIT).map((r) => fromRow<ExamEntry>(r)), truncated: rows.length > EXAM_ENTRY_LIMIT };
}

export async function fetchAllExamEntries(sessionId: string): Promise<ExamEntry[]> {
  need();
  const out: ExamEntry[] = [];
  for (let from = 0; from < 30000; from += 1000) {
    const rows = unwrap(await supabase.from('exam_entries').select(ENTRY_COLUMNS).eq('session_id', sessionId)
      .order('group_code').order('student_name').order('id').range(from, from + 999)) as Record<string, unknown>[];
    out.push(...rows.map((r) => fromRow<ExamEntry>(r)));
    if (rows.length < 1000) break;
  }
  return out;
}

export interface ExamStudent { id: number; name: string; group: string; groupKey: string; studentKey: string; entries: number; sameName: number; linkedEmail?: string }

export async function listExamStudents(f: { sessionId: string; query?: string; group?: string; only?: string }) {
  const rows = (await call('exam_students_admin', {
    p_session: f.sessionId, p_group: f.group || null, p_query: f.query?.trim() || null, p_only: f.only || null,
  }) ?? []) as ExamStudent[];
  return { rows: rows.slice(0, 100).map((r) => ({ ...r, linkedEmail: r.linkedEmail ?? undefined })), truncated: rows.length > 100 };
}
export const linkExamStudent = (s: ExamStudent, email: string) =>
  call('admin_link_exam_student', { p_group_key: s.groupKey, p_student_key: s.studentKey, p_email: email.trim() });
export const unlinkExamStudent = (s: ExamStudent) =>
  call('admin_unlink_exam_student', { p_group_key: s.groupKey, p_student_key: s.studentKey });

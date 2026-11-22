import { supabase } from '@/lib/supabase';
import type { ColloquiumRow, ColloquiumStatus } from '@/lib/colloquium';
import { nameKey } from '@/lib/colloquium';
import { fromRow, need, unwrap } from './db';

/**
 * Kollokvium sistemi (supabase/migrations/20261123000001_colloquium.sql).
 * Tələbə yalnız `my_colloquium()` RPC-si ilə öz sətirlərini alır; cədvələ birbaşa oxuma yalnız adminə açıqdır.
 */

export interface ColloquiumItem {
  subject: string;
  group?: string;
  status: ColloquiumStatus;
  date?: string;
  start?: string;
  end?: string;
  format?: string;
  message?: string;
}
export interface ColloquiumGroupItem extends ColloquiumItem { students: number }

export interface MyColloquium {
  session: { id: string; title: string; note?: string; createdAt: string } | null;
  /** Profildə ixtisas/qrup seçilibmi (yoxdursa tələbənin vaxtını tapmaq mümkün deyil) */
  hasGroup: boolean;
  mine: ColloquiumItem[];
  group: ColloquiumGroupItem[];
}

/** RPC JSON-undakı null sahələr buraxılır (tətbiq `undefined` ilə işləyir). */
const strip = <T>(o: object): T => fromRow<T>(o as Record<string, unknown>);

export async function getMyColloquium(): Promise<MyColloquium> {
  need();
  const raw = unwrap(await supabase.rpc('my_colloquium')) as {
    session: { id: string; title: string; note?: string | null; createdAt: string } | null;
    hasGroup: boolean; mine: Record<string, unknown>[]; group: Record<string, unknown>[];
  } | null;
  if (!raw) return { session: null, hasGroup: false, mine: [], group: [] };
  return {
    session: raw.session ? strip<NonNullable<MyColloquium['session']>>(raw.session) : null,
    hasGroup: Boolean(raw.hasGroup),
    mine: (raw.mine ?? []).map((r) => strip<ColloquiumItem>(r)),
    group: (raw.group ?? []).map((r) => strip<ColloquiumGroupItem>(r)),
  };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
export interface ColloquiumSession {
  id: string;
  title: string;
  sourceName?: string;
  note?: string;
  entryCount: number;
  studentCount: number;
  groupCount: number;
  firstDate?: string;
  lastDate?: string;
  groups: string[];
  isActive: boolean;
  createdAt: string;
}

export async function listColloquiumSessions(): Promise<ColloquiumSession[]> {
  need();
  const rows = unwrap(await supabase.from('colloquium_sessions')
    .select('id, title, source_name, note, entry_count, student_count, group_count, first_date, last_date, groups, is_active, created_at')
    .order('created_at', { ascending: false }).limit(10)) as Record<string, unknown>[];
  return rows.map((r) => fromRow<ColloquiumSession>(r, ['createdAt']));
}

export async function publishColloquium(title: string, source: string, note: string | undefined, rows: ColloquiumRow[]): Promise<string> {
  need();
  const res = unwrap(await supabase.rpc('publish_colloquium', { p_title: title.trim(), p_source: source, p_note: note?.trim() || null, p_rows: rows })) as { id: string };
  return String(res?.id ?? '');
}

export async function activateColloquiumSession(id: string) {
  need();
  unwrap(await supabase.rpc('activate_colloquium_session', { p_id: id }));
}

export async function deleteColloquiumSession(id: string) {
  need();
  unwrap(await supabase.rpc('delete_colloquium_session', { p_id: id }));
}

export interface AdminEntry {
  id: number;
  studentName: string;
  groupCode: string;
  subject: string;
  status: ColloquiumStatus;
  examDate?: string;
  startTime?: string;
  endTime?: string;
  format?: string;
  message?: string;
}
export interface EntryFilter { sessionId: string; query?: string; group?: string; date?: string }
export const ENTRY_LIMIT = 200;

/** `%` və `_` ilike-da xüsusi simvoldur: axtarışda hərfi mənada işlənir. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Admin axtarışı: ad/soyad (hərf həssaslığı olmadan), qrup, tarix. Ən çox ENTRY_LIMIT sətir. */
export async function searchColloquiumEntries(f: EntryFilter): Promise<{ rows: AdminEntry[]; truncated: boolean }> {
  need();
  let q = supabase.from('colloquium_entries')
    .select('id, student_name, group_code, subject, status, exam_date, start_time, end_time, format, message')
    .eq('session_id', f.sessionId);
  const text = f.query ? nameKey(f.query) : '';
  if (text) q = q.ilike('student_key', `%${likeEscape(text)}%`);
  if (f.group) q = q.eq('group_code', f.group);
  if (f.date) q = q.eq('exam_date', f.date);
  const rows = unwrap(await q.order('group_code').order('exam_date', { nullsFirst: false }).order('start_time').order('student_name').limit(ENTRY_LIMIT + 1)) as Record<string, unknown>[];
  return { rows: rows.slice(0, ENTRY_LIMIT).map((r) => fromRow<AdminEntry>(r)), truncated: rows.length > ENTRY_LIMIT };
}

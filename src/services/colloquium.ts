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

export type ColloquiumIdentity =
  | { state: 'matched'; id: number; name: string; group: string; manual: boolean; locked: boolean }
  | { state: 'choose' };

export interface MyColloquium {
  session: { id: string; title: string; note?: string; createdAt: string } | null;
  /** matched: tələbə tapılıb (mine/group dolu). choose: tələbə qrupunu və adını seçməlidir. null: aktiv cədvəl yoxdur. */
  identity: ColloquiumIdentity | null;
  /** choose halında: cədvəldəki qrup kodları və profildən gələn ilkin dəyərlər */
  groups: string[];
  defaults: { group?: string; query?: string };
  mine: ColloquiumItem[];
  group: ColloquiumGroupItem[];
}

/** RPC JSON-undakı null sahələr buraxılır (tətbiq `undefined` ilə işləyir). */
const strip = <T>(o: object): T => fromRow<T>(o as Record<string, unknown>);

export async function getMyColloquium(): Promise<MyColloquium> {
  need();
  const raw = unwrap(await supabase.rpc('my_colloquium')) as {
    session: { id: string; title: string; note?: string | null; createdAt: string } | null;
    identity: { state: 'matched' | 'choose'; id?: number; name?: string; group?: string; manual?: boolean } | null;
    groups?: string[]; defaults?: { group?: string | null; query?: string | null };
    mine: Record<string, unknown>[]; group: Record<string, unknown>[];
  } | null;
  const empty: MyColloquium = { session: null, identity: null, groups: [], defaults: {}, mine: [], group: [] };
  if (!raw || !raw.session) return empty;
  const idt = raw.identity;
  const matched = idt?.state === 'matched' && idt.id !== undefined;
  // Kilid ayrıca RPC-dən gəlir (20261123000003_colloquium_lock.sql). Migrasiya hələ işə salınmayıbsa, kilidsiz sayılır.
  let locked = false;
  if (matched) {
    try { locked = unwrap(await supabase.rpc('my_colloquium_locked')) === true; } catch { locked = false; }
  }
  return {
    session: strip<NonNullable<MyColloquium['session']>>(raw.session),
    identity: matched && idt && idt.id !== undefined
      ? { state: 'matched', id: idt.id, name: idt.name ?? '', group: idt.group ?? '', manual: Boolean(idt.manual), locked }
      : { state: 'choose' },
    groups: raw.groups ?? [],
    defaults: { group: raw.defaults?.group ?? undefined, query: raw.defaults?.query ?? undefined },
    mine: (raw.mine ?? []).map((r) => strip<ColloquiumItem>(r)),
    group: (raw.group ?? []).map((r) => strip<ColloquiumGroupItem>(r)),
  };
}

export interface StudentChoice { id: number; name: string }
export const MIN_SEARCH = 3;

/** Qrupda soyada görə axtarış: ən azı 3 hərf, ən çox 8 nəticə (tam ad, ata adı ilə). */
export async function searchColloquiumStudents(group: string, query: string): Promise<StudentChoice[]> {
  need();
  if (!group || query.trim().length < MIN_SEARCH) return [];
  const rows = unwrap(await supabase.rpc('search_colloquium_students', { p_group: group, p_query: query.trim() })) as StudentChoice[] | null;
  return Array.isArray(rows) ? rows.map((r) => ({ id: Number(r.id), name: String(r.name) })) : [];
}

/** «Bu mənəm»: hesab seçilən tələbə ilə əlaqələndirilir (sonrakı kollokviumlarda da saxlanılır). */
export async function linkColloquiumStudent(id: number) {
  need();
  unwrap(await supabase.rpc('link_colloquium_student', { p_student_id: id }));
}

/** «Bu mənəm»: seçim kilidlənir, bundan sonra yalnız admin sıfırlaya bilər. */
export async function confirmColloquiumStudent() {
  need();
  unwrap(await supabase.rpc('confirm_colloquium_student'));
}

/** «Bu mən deyiləm» (yalnız təsdiqdən əvvəl): əlaqə silinir, tələbə özü seçir. Kilidli seçimi yalnız admin sıfırlayır. */
export async function resetColloquiumStudent() {
  need();
  unwrap(await supabase.rpc('reset_colloquium_student'));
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
export interface EntryFilter { sessionId: string; query?: string; group?: string; date?: string; status?: ColloquiumStatus | '' }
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
  if (f.status) q = q.eq('status', f.status);
  const rows = unwrap(await q.order('group_code').order('exam_date', { nullsFirst: false }).order('start_time').order('student_name').limit(ENTRY_LIMIT + 1)) as Record<string, unknown>[];
  return { rows: rows.slice(0, ENTRY_LIMIT).map((r) => fromRow<AdminEntry>(r)), truncated: rows.length > ENTRY_LIMIT };
}

// ---------------------------------------------------------------------------
// Admin: tələbə siyahısı
// ---------------------------------------------------------------------------
export interface RosterStudent {
  id: number;
  name: string;
  group: string;
  groupKey: string;
  studentKey: string;
  shift?: number;
  entries: number;
  scheduled: number;
  /** Eyni qrupda eyni soyad+ad olan tələbələrin sayı (1 = təkdir) */
  sameName: number;
  /** Bu tələbə ilə əlaqələndirilmiş hesabların sayı */
  accounts: number;
}
export interface RosterStats { total: number; linked: number; sameName: number }
export type RosterFilter = { sessionId: string; query?: string; group?: string; only?: 'same' | 'unlinked' | '' };
export const ROSTER_LIMIT = 300;

export async function listColloquiumRoster(f: RosterFilter): Promise<{ rows: RosterStudent[]; stats: RosterStats; truncated: boolean }> {
  need();
  const raw = unwrap(await supabase.rpc('colloquium_roster_admin', {
    p_session: f.sessionId, p_group: f.group || null, p_query: f.query?.trim() || null, p_only: f.only || null,
  })) as { rows: RosterStudent[]; stats: RosterStats } | null;
  const rows = (raw?.rows ?? []).map((r) => ({ ...r, id: Number(r.id) }));
  return { rows: rows.slice(0, ROSTER_LIMIT), stats: raw?.stats ?? { total: 0, linked: 0, sameName: 0 }, truncated: rows.length > ROSTER_LIMIT };
}

/** Tələbəyə bağlı hesab(lar)ın əlaqəsini sıfırlayır; hesab sahibi növbəti dəfə özünü yenidən seçir. */
export async function unlinkColloquiumStudent(groupKey: string, studentKey: string): Promise<number> {
  need();
  return Number(unwrap(await supabase.rpc('admin_unlink_colloquium_student', { p_group_key: groupKey, p_student_key: studentKey })) ?? 0);
}

// ---------------------------------------------------------------------------
// Admin: sətir redaktəsi, silmə, ixrac (20261123000004_colloquium_admin_edit.sql)
// ---------------------------------------------------------------------------
export interface EntryPatch {
  status: ColloquiumStatus;
  date: string | null;
  start: string | null;
  end: string | null;
  format: string | null;
  message: string | null;
}

/** Bir sətri (applyGroup=true olarsa eyni qrup + fənn üzrə bütün sətirləri) dəyişir. Dəyişən sətir sayını qaytarır. */
export async function updateColloquiumEntry(id: number, p: EntryPatch, applyGroup = false): Promise<number> {
  need();
  return Number(unwrap(await supabase.rpc('admin_update_colloquium_entry', {
    p_id: id, p_status: p.status, p_date: p.date, p_start: p.start, p_end: p.end, p_format: p.format, p_message: p.message, p_apply_group: applyGroup,
  })) ?? 0);
}

export async function deleteColloquiumEntry(id: number) {
  need();
  unwrap(await supabase.rpc('admin_delete_colloquium_entry', { p_id: id }));
}

const EXPORT_PAGE = 1000;
const EXPORT_MAX = 30000;

/** Sessiyanın bütün sətirləri (ixrac üçün): Supabase-in 1000 sətir limiti səbəbindən səhifə-səhifə oxunur. */
export async function fetchAllColloquiumEntries(sessionId: string): Promise<AdminEntry[]> {
  need();
  const out: AdminEntry[] = [];
  for (let from = 0; from < EXPORT_MAX; from += EXPORT_PAGE) {
    const rows = unwrap(await supabase.from('colloquium_entries')
      .select('id, student_name, group_code, subject, status, exam_date, start_time, end_time, format, message')
      .eq('session_id', sessionId)
      .order('group_code').order('student_name').order('id')
      .range(from, from + EXPORT_PAGE - 1)) as Record<string, unknown>[];
    out.push(...rows.map((r) => fromRow<AdminEntry>(r)));
    if (rows.length < EXPORT_PAGE) break;
  }
  return out;
}

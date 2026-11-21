import { useEffect, useSyncExternalStore } from 'react';
import { isConfigured, supabase } from '@/lib/supabase';
import { applyTimetable, resetTimetable, subscribeTimetable, timetableVersion, type TimetableData } from '@/data/timetable';
import { fromRow, need, unwrap } from './db';

/**
 * Dərs cədvəlinin Supabase ilə əlaqəsi.
 *
 * Sayt `src/data/timetable.json` ilə açılır; Supabase-də admin tərəfindən dərc olunmuş aktiv versiya varsa, açılışda
 * onu yükləyib əvəz edir (`public.timetable_versions`, miqrasiya 20261012000001). Son yüklənmiş versiya brauzerdə
 * keşlənir ki, təkrar girişdə köhnə cədvəl “yanıb-sönməsin”. Şəbəkə/miqrasiya xətasında sayt mövcud məlumatla davam edir.
 */

const CACHE_KEY = 'adpk-timetable-v1';
interface Cached { id: string; data: TimetableData }

let activeId: string | null = null;

const readCache = (): Cached | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Cached) : null;
  } catch { return null; }
};
const writeCache = (c: Cached | null) => {
  try { if (c) localStorage.setItem(CACHE_KEY, JSON.stringify(c)); else localStorage.removeItem(CACHE_KEY); } catch { /* məxfi rejim / kvota */ }
};

// Modul yüklənəndə (ilk renderdən əvvəl) keşlənmiş versiya tətbiq olunur.
if (isConfigured) {
  const cached = readCache();
  if (cached && typeof cached.id === 'string' && applyTimetable(cached.data)) activeId = cached.id;
  else if (cached) writeCache(null);
}

/** Supabase-dəki aktiv versiyanı yükləyir. Aktiv versiya yoxdursa saytdakı ilkin cədvələ qayıdır. */
export async function loadTimetable(): Promise<void> {
  if (!isConfigured) return;
  try {
    const rows = unwrap(await supabase.from('timetable_versions').select('id, data').eq('is_active', true).limit(1)) as { id: string; data: unknown }[];
    const row = rows[0];
    if (!row) {
      if (activeId) { resetTimetable(); activeId = null; }
      writeCache(null);
      return;
    }
    if (row.id === activeId) return;
    if (applyTimetable(row.data)) { activeId = row.id; writeCache({ id: row.id, data: row.data as TimetableData }); }
  } catch {
    // Miqrasiya hələ tətbiq olunmayıb və ya şəbəkə xətası: mövcud (ilkin/keşlənmiş) cədvəllə davam.
  }
}

/** Dərc/bərpa sonrası cari brauzerin də yeni cədvəli dərhal görməsi üçün. */
export const refreshTimetable = () => { activeId = null; return loadTimetable(); };

/**
 * Kök komponentdə bir dəfə çağırılır: cədvəli yükləyir və dəyişəndə bütün ağacın yenidən çəkilməsini təmin edir
 * (`src/data/timetable.ts` canlı bağlamalarla işlədiyi üçün komponentlər dəyişikliyi yalnız yenidən çəkiləndə görür).
 */
export function useTimetable(): number {
  const v = useSyncExternalStore(subscribeTimetable, timetableVersion, timetableVersion);
  useEffect(() => { void loadTimetable(); }, []);
  return v;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
export interface TimetableVersion {
  id: string;
  academicYear: string;
  semester: string;
  sourceName?: string;
  note?: string;
  groupCount: number;
  lessonCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface PublishResult { id: string; deactivatedGroups: string[]; affectedProfiles: number }

const toResult = (raw: unknown): PublishResult => {
  const r = (raw ?? {}) as { id?: string; deactivated_groups?: string[]; affected_profiles?: number };
  return { id: String(r.id ?? ''), deactivatedGroups: r.deactivated_groups ?? [], affectedProfiles: Number(r.affected_profiles ?? 0) };
};

/** Versiyaların siyahısı (böyük `data` sütunu olmadan), yenidən köhnəyə. */
export async function listTimetableVersions(): Promise<TimetableVersion[]> {
  need();
  const rows = unwrap(await supabase.from('timetable_versions')
    .select('id, academic_year, semester, source_name, note, group_count, lesson_count, is_active, created_at')
    .order('created_at', { ascending: false }).limit(30)) as Record<string, unknown>[];
  return rows.map((r) => fromRow<TimetableVersion>(r, ['createdAt']));
}

/** Seçilmiş versiyanın tam məlumatı (Excel kimi yükləmək üçün). */
export async function getTimetableVersionData(id: string): Promise<TimetableData | null> {
  need();
  const rows = unwrap(await supabase.from('timetable_versions').select('data').eq('id', id).limit(1)) as { data: unknown }[];
  return (rows[0]?.data as TimetableData | undefined) ?? null;
}

export async function publishTimetable(data: TimetableData, note?: string): Promise<PublishResult> {
  need();
  const res = unwrap(await supabase.rpc('publish_timetable', { p_data: data, p_source: data.meta.source, p_note: note?.trim() || null }));
  await refreshTimetable();
  return toResult(res);
}

export async function activateTimetableVersion(id: string): Promise<PublishResult> {
  need();
  const res = unwrap(await supabase.rpc('activate_timetable_version', { p_id: id }));
  await refreshTimetable();
  return toResult(res);
}

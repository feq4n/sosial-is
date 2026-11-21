import raw from './timetable.json';
import { findSpecialty } from '@/services/specialties';

/** Cədvəldəki ixtisas açarı. Ad/təsvir məlumatları src/data/specialties.ts-dədir (təkrar saxlanılmır). */
export interface Specialty { code: string }
/** Növbə (1 = I növbə, 2 = II növbə) rəsmi cədvəldən götürülür; kurs anlayışı saytda istifadə olunmur. */
export interface Group { code: string; specialty: string; shift: number }
/** Dərs növü yalnız mənbə cədvəl onu göstərəndə doldurulur; şöbənin geniş cədvəlində (ÜMUMİ) yoxdur və null qalır. */
export type LessonKind = 'Mühazirə' | 'Seminar' | 'Praktika';
/** all = hər həftə, upper = üst həftə, lower = alt həftə. */
export type LessonWeek = 'all' | 'upper' | 'lower';
export interface Lesson {
  group: string;
  day: number;
  lesson: number;
  start: string;
  end: string;
  week: LessonWeek;
  /** null = bütün qrup, 1 / 2 = birinci / ikinci yarımqrup. */
  subgroup: 1 | 2 | null;
  subject: string;
  kind: LessonKind | null;
  teacher: string | null;
  room: string | null;
  pending: boolean;
}
export interface TimetableData {
  meta: { academicYear: string; semester: string; source: string };
  specialties: Specialty[];
  groups: Group[];
  lessons: Lesson[];
}

/** Saytın içinə qurulmuş ilkin cədvəl (scripts/import-timetable.py yaradır). Supabase-də dərc olunmuş cədvəl yoxdursa bu işlədilir. */
export const bundledTimetable = raw as unknown as TimetableData;

/**
 * Aktiv cədvəl. Admin paneli yeni cədvəl dərc edəndə `applyTimetable` ilə dəyişir; ES modul “canlı bağlama” (live binding)
 * olduğu üçün bu adları import edən kod həmişə cari dəyəri oxuyur. React komponentləri yenidən çəkilsin deyə
 * `useTimetable()` (src/services/timetable.ts) kökdə çağırılır.
 */
export let timetable: TimetableData = bundledTimetable;
export let specialties: Specialty[] = [];
export let groups: Group[] = [];
export let lessons: Lesson[] = [];
export let shifts: number[] = [];

let groupIndex = new Map<string, Group>();
let lessonIndex = new Map<string, Lesson[]>();

function build(data: TimetableData) {
  timetable = data;
  specialties = data.specialties;
  groups = data.groups;
  lessons = data.lessons;
  shifts = [...new Set(groups.map((g) => g.shift))].sort((a, b) => a - b);
  groupIndex = new Map(groups.map((g) => [g.code, g]));
  lessonIndex = new Map<string, Lesson[]>();
  for (const l of [...lessons].sort((a, b) => a.day - b.day || a.lesson - b.lesson)) {
    const list = lessonIndex.get(l.group);
    if (list) list.push(l); else lessonIndex.set(l.group, [l]);
  }
}
build(bundledTimetable);

let version = 0;
const listeners = new Set<() => void>();
export const timetableVersion = () => version;
export const subscribeTimetable = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const HHMM = /^\d{2}:\d{2}$/;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
/** Supabase-dən gələn məlumat saytı sındırmasın deyə strukturu yoxlayır (yanlış olarsa ilkin cədvəl qalır). */
export function isTimetableData(v: unknown): v is TimetableData {
  if (typeof v !== 'object' || v === null) return false;
  const d = v as Record<string, unknown>;
  const meta = d.meta as Record<string, unknown> | undefined;
  if (!meta || !isStr(meta.academicYear) || !isStr(meta.semester) || typeof meta.source !== 'string') return false;
  if (!Array.isArray(d.specialties) || !Array.isArray(d.groups) || !Array.isArray(d.lessons)) return false;
  if (!d.specialties.every((s) => typeof s === 'object' && s !== null && isStr((s as Specialty).code))) return false;
  const codes = new Set<string>();
  for (const g of d.groups as Group[]) {
    if (typeof g !== 'object' || g === null || !isStr(g.code) || !isStr(g.specialty) || (g.shift !== 1 && g.shift !== 2)) return false;
    codes.add(g.code);
  }
  return (d.lessons as Lesson[]).every((l) => typeof l === 'object' && l !== null
    && codes.has(l.group) && Number.isInteger(l.day) && l.day >= 1 && l.day <= 5 && Number.isInteger(l.lesson) && l.lesson >= 1 && l.lesson <= 8
    && HHMM.test(l.start) && HHMM.test(l.end) && (l.week === 'all' || l.week === 'upper' || l.week === 'lower')
    && (l.subgroup === null || l.subgroup === 1 || l.subgroup === 2) && isStr(l.subject)
    && (l.kind === null || l.kind === 'Mühazirə' || l.kind === 'Seminar' || l.kind === 'Praktika')
    && (l.teacher === null || typeof l.teacher === 'string') && (l.room === null || typeof l.room === 'string') && typeof l.pending === 'boolean');
}

/** Yeni cədvəli aktiv edir və dinləyiciləri xəbərdar edir. Məlumat etibarsızdırsa heç nə dəyişmir və `false` qaytarır. */
export function applyTimetable(data: unknown): boolean {
  if (!isTimetableData(data)) return false;
  build(data);
  version += 1;
  listeners.forEach((l) => l());
  return true;
}

/** Saytın içindəki ilkin cədvələ qayıdır (Supabase-də dərc olunmuş cədvəl yoxdursa). */
export function resetTimetable() {
  build(bundledTimetable);
  version += 1;
  listeners.forEach((l) => l());
}

export const timetableDays = [
  { no: 1, label: 'I gün', weekday: 'Bazar ertəsi' },
  { no: 2, label: 'II gün', weekday: 'Çərşənbə axşamı' },
  { no: 3, label: 'III gün', weekday: 'Çərşənbə' },
  { no: 4, label: 'IV gün', weekday: 'Cümə axşamı' },
  { no: 5, label: 'V gün', weekday: 'Cümə' },
];

export const dayHeading = (no: number) => {
  const d = timetableDays.find((x) => x.no === no);
  return d ? `${d.label} · ${d.weekday}` : String(no);
};

export const dayFromJsDate = (jsDay: number): number | null => (jsDay >= 1 && jsDay <= 5 ? jsDay : null);

export const findGroup = (code: string | undefined | null) => (code ? groupIndex.get(code) : undefined);
export const groupsOfSpecialty = (code: string) => groups.filter((g) => g.specialty === code);
export const lessonsOfGroup = (code: string | undefined | null) => (code ? lessonIndex.get(code) ?? [] : []);
export const isValidPlacement = (specialty: string, group: string) => findGroup(group)?.specialty === specialty;

/** Qısa ad (nişan, siyahı): Sosial İş, KŞATS, KŞŞİ. */
export const specialtyLabel = (code: string) => findSpecialty(code)?.name ?? code;
/** Seçim siyahıları üçün tam ad: “Kompüter Şəbəkəsi və Şəbəkə İnzibatçılığı (KŞŞİ)”. */
export const specialtyFullLabel = (code: string) => {
  const s = findSpecialty(code);
  return !s ? code : s.fullName === s.name ? s.name : `${s.fullName} (${s.name})`;
};
export const shiftLabel = (shift: number) => `${shift === 1 ? 'I' : 'II'} növbə`;

const clean = (value: string) => value.replace(/\bX{2,}\b/gi, '—').replace(/\s*\/\s*/g, ' / ').trim();

export const weekLabel = (week: LessonWeek): string | null => (week === 'upper' ? 'Üst həftə' : week === 'lower' ? 'Alt həftə' : null);
export const subgroupLabel = (sub: 1 | 2 | null): string | null => (sub ? `${sub}-ci yarımqrup` : null);

export function lessonView(l: Lesson) {
  const extra = { kind: l.kind, week: weekLabel(l.week), subgroup: subgroupLabel(l.subgroup) };
  if (l.pending) return { subject: 'Fənn hələ təyin olunmayıb', teacher: null as string | null, room: l.room, ...extra };
  return { subject: clean(l.subject), teacher: l.teacher ? clean(l.teacher) : null, room: l.room, ...extra };
}

/** Həftə/yarımqrup variantını qısa mətn kimi qaytarır (məs. “Üst həftə · 1-ci yarımqrup”); yoxdursa null. */
export const variantLabel = (l: Lesson) => [weekLabel(l.week), subgroupLabel(l.subgroup)].filter(Boolean).join(' · ') || null;

/** Eyni gün/dərs yerindəki variantları (üst/alt həftə, yarımqruplar) bir yerə yığır. Sıra: dərs №, həftə, yarımqrup. */
export function groupBySlot(list: Lesson[]): Lesson[][] {
  const order = { all: 0, upper: 1, lower: 2 } as const;
  const sorted = [...list].sort((a, b) => a.lesson - b.lesson || order[a.week] - order[b.week] || (a.subgroup ?? 0) - (b.subgroup ?? 0));
  const out: Lesson[][] = [];
  for (const l of sorted) {
    const last = out[out.length - 1];
    if (last && last[0].lesson === l.lesson) last.push(l); else out.push([l]);
  }
  return out;
}

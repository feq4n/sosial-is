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

export const bundledTimetable = raw as unknown as TimetableData;

const KINDS = new Set<string>(['Mühazirə', 'Seminar', 'Praktika']);
const WEEKS = new Set<string>(['all', 'upper', 'lower']);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const strOrNull = (v: unknown) => v === null || typeof v === 'string';

export function isTimetableData(value: unknown): value is TimetableData {
  if (!isObj(value)) return false;
  const { meta, specialties: sp, groups: gr, lessons: ls } = value;
  if (!isObj(meta) || !nonEmpty(meta.academicYear) || !nonEmpty(meta.semester) || typeof meta.source !== 'string') return false;
  if (!Array.isArray(sp) || !sp.every((x) => isObj(x) && nonEmpty(x.code))) return false;
  if (!Array.isArray(gr) || gr.length === 0 || !Array.isArray(ls)) return false;
  const codes = new Set<string>();
  for (const g of gr) {
    if (!isObj(g) || !nonEmpty(g.code) || !nonEmpty(g.specialty) || (g.shift !== 1 && g.shift !== 2) || codes.has(g.code)) return false;
    codes.add(g.code);
  }
  return ls.every((l) => isObj(l)
    && typeof l.group === 'string' && codes.has(l.group)
    && Number.isInteger(l.day) && (l.day as number) >= 1 && (l.day as number) <= 5
    && Number.isInteger(l.lesson) && (l.lesson as number) >= 1
    && typeof l.start === 'string' && TIME.test(l.start)
    && typeof l.end === 'string' && TIME.test(l.end)
    && typeof l.week === 'string' && WEEKS.has(l.week)
    && (l.subgroup === null || l.subgroup === 1 || l.subgroup === 2)
    && typeof l.subject === 'string'
    && (l.kind === null || (typeof l.kind === 'string' && KINDS.has(l.kind)))
    && strOrNull(l.teacher) && strOrNull(l.room)
    && typeof l.pending === 'boolean');
}

export let timetable: TimetableData = bundledTimetable;
export let specialties: Specialty[] = bundledTimetable.specialties;
export let groups: Group[] = bundledTimetable.groups;
export let lessons: Lesson[] = bundledTimetable.lessons;
export let shifts: number[] = [];

let groupIndex = new Map<string, Group>();
let lessonIndex = new Map<string, Lesson[]>();
let version = 0;
const listeners = new Set<() => void>();

function load(data: TimetableData) {
  timetable = data;
  specialties = data.specialties;
  groups = data.groups;
  lessons = data.lessons;
  shifts = [...new Set(groups.map((g) => g.shift))].sort((a, b) => a - b);
  groupIndex = new Map(groups.map((g) => [g.code, g]));
  lessonIndex = new Map<string, Lesson[]>();
  for (const l of [...lessons].sort((x, y) => x.day - y.day || x.lesson - y.lesson)) {
    const list = lessonIndex.get(l.group);
    if (list) list.push(l); else lessonIndex.set(l.group, [l]);
  }
}

load(bundledTimetable);

const notify = () => {
  version += 1;
  listeners.forEach((fn) => fn());
};

export const timetableVersion = () => version;

export function subscribeTimetable(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function applyTimetable(data: unknown): boolean {
  if (!isTimetableData(data)) return false;
  load(data);
  notify();
  return true;
}

export function resetTimetable() {
  load(bundledTimetable);
  notify();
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

// ---------------------------------------------------------------------------
// Otaq axtarışı
// ---------------------------------------------------------------------------
const foldRoom = (v: string) => v.normalize('NFC').toLocaleLowerCase('az').replace(/\s+/g, ' ').trim();

/** İstifadəçinin yazdığı sorğunu təmizləyir: “Otaq 210”, “210 ” → “210”. */
export const normalizeRoomQuery = (q: string) => foldRoom(q).replace(/^otaq\s*/, '').replace(/^№\s*/, '').trim();

/** Cədvəldə işlənən bütün otaq adları (yazıldığı kimi), rəqəmlərə görə sıralı. */
export function listRooms(): string[] {
  const set = new Set<string>();
  for (const l of lessons) if (l.room && l.room.trim()) set.add(l.room.trim());
  return [...set].sort((a, b) => a.localeCompare(b, 'az', { numeric: true }));
}

/**
 * Sorğuya uyğun otaq adı. Rəqəm yazılıbsa (“210”) həmin nömrənin hərf şəkilçili variantları da (“210m”, “210s”) uyğun sayılır;
 * mətn yazılıbsa (“idman”) otaq adının içində axtarılır. Boş sorğu heç nəyi uyğun saymır.
 */
export function roomMatches(room: string | null, query: string): boolean {
  const q = normalizeRoomQuery(query);
  if (!room || !q) return false;
  const r = foldRoom(room);
  if (/^\d+$/.test(q)) return r === q || new RegExp(`^${q}[a-zəöüğışç]+$`).test(r);
  return r.includes(q);
}

/** Otaq (və istəyə görə gün) üzrə dərslər: gün → dərs № → qrup sırası ilə. */
export function lessonsInRoom(query: string, day?: number | null): Lesson[] {
  return lessons
    .filter((l) => roomMatches(l.room, query) && (day == null || l.day === day))
    .sort((a, b) => a.day - b.day || a.lesson - b.lesson || a.group.localeCompare(b.group, 'az', { numeric: true }));
}

/** Cədvəldəki otaq adlarının sorğuya uyğun olanları (təklif üçün). */
export const matchingRooms = (query: string) => listRooms().filter((r) => roomMatches(r, query));

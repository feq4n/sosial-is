/**
 * Zəng cədvəli (dərs № | başlama | bitmə → növbə). Kiçik ayrıca modul: ictimai səhifələr admin konfiqurasiyasını buraya yazır,
 * ağır idxal kitabxanası (timetableImport) isə oxuyur: bundle böyümür.
 */
const DEFAULT_SLOTS: [string, 1 | 2][] = [
  ['1|09:00|10:20', 1], ['2|10:30|11:50', 1], ['3|12:00|13:20', 1], ['4|13:30|14:50', 1],
  ['1|13:30|14:50', 2], ['2|15:00|16:20', 2], ['3|16:30|17:50', 2],
];
let slots = new Map<string, 1 | 2>(DEFAULT_SLOTS);

export const getSlots = (): ReadonlyMap<string, 1 | 2> => slots;

/** Admin cədvəli ilə əvəz edir. Boş siyahı = rəsmi standart. */
export function setBellSlots(bells: readonly { shift: 1 | 2; lesson: number; start: string; end: string }[]) {
  slots = bells.length ? new Map(bells.map((b) => [`${b.lesson}|${b.start}|${b.end}`, b.shift] as [string, 1 | 2])) : new Map(DEFAULT_SLOTS);
}

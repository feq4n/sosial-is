/**
 * Cari cədvəli Excel (.xlsx) faylı kimi yazır. Fayl «Hamısı» vərəqi (hər sətir bir dərs) formatındadır:
 * admin onu Excel-də redaktə edib (sətir əlavə/sil, hüceyrə dəyiş, filtr işlət) yenidən yükləyə bilər.
 * «Təlimat» vərəqi oxunmur.
 */
import type { TimetableData } from '@/data/timetable';
import { COLUMNS, DAY_NAMES, KIND_LABELS, SUBGROUP_LABELS, TABULAR_SHEET, WEEK_LABELS } from './timetableImport';
import { writeXlsx, type CellValue } from './xlsx';

export const timetableToRows = (data: TimetableData): CellValue[][] => [
  [...COLUMNS],
  ...data.lessons.map((l): CellValue[] => [
    l.group, DAY_NAMES[l.day - 1], l.lesson, l.start, l.end, WEEK_LABELS[l.week], SUBGROUP_LABELS[l.subgroup ?? 0],
    l.subject, l.kind, l.teacher, l.room,
  ]),
];

const GUIDE: string[][] = [
  ['Dərs cədvəli Excel faylı: istifadə qaydası'],
  [''],
  ['1. «Hamısı» vərəqində hər sətir BİR dərsdir. Sətir əlavə etmək, silmək və xanaları dəyişmək olar. Başlıq sətrini və sütunların sırasını dəyişməyin.'],
  ['2. Qrup: ixtisas kodu + il + nömrə + SB, məs. Sİ25/01SB. İxtisas kodu İxtisaslar bölməsindəki kodla eyni olmalıdır (Ə, İ, Ş kimi hərflərə diqqət).'],
  ['3. Gün, Həftə, Yarımqrup, Növ xanalarında açılan siyahıdan seçin. Üst/alt həftə dərsi üçün həmin həftəni seçin; hər həftə keçirilən dərs üçün «Hər həftə».'],
  ['4. Yarımqrup: bütün qrup üçün «Hamısı», bölünən dərslərdə «1-ci» və «2-ci» (iki ayrı sətir).'],
  ['5. Dərs № və saatlar yalnız rəsmi zəng cədvəlinə uyğun olmalıdır:'],
  ['    I növbə: 1 = 09:00–10:20, 2 = 10:30–11:50, 3 = 12:00–13:20, 4 = 13:30–14:50'],
  ['    II növbə: 1 = 13:30–14:50, 2 = 15:00–16:20, 3 = 16:30–17:50'],
  ['6. Növ (Mühazirə / Seminar / Praktika) məlum deyilsə boş buraxın. Müəllim və ya otaq məlum deyilsə boş buraxın: sistem heç nə uydurmur.'],
  ['7. Hələ təyin olunmamış fənn üçün «XXX» yazın; saytda «Fənn hələ təyin olunmayıb» görünəcək.'],
  ['8. Faylı yaddaşa verin (.xlsx) və admin panelində Dərs cədvəli → Excel yüklə bölməsinə yükləyin. Sistem faylı yoxlayacaq, problemləri siyahı ilə göstərəcək və xəta yoxdursa dərc etməyə imkan verəcək.'],
];

/** Cari cədvəl üçün .xlsx baytları. */
export function buildTimetableXlsx(data: TimetableData): Promise<Uint8Array> {
  const rows = timetableToRows(data);
  const last = Math.max(rows.length, 2000);
  return writeXlsx([
    {
      name: TABULAR_SHEET,
      rows,
      header: true,
      widths: [16, 18, 8, 10, 10, 12, 11, 44, 12, 28, 12],
      lists: [
        { range: `B2:B${last}`, list: [...DAY_NAMES] },
        { range: `F2:F${last}`, list: Object.values(WEEK_LABELS) },
        { range: `G2:G${last}`, list: [...SUBGROUP_LABELS] },
        { range: `I2:I${last}`, list: KIND_LABELS },
      ],
    },
    { name: 'Təlimat', rows: GUIDE, widths: [140], wrap: true },
  ]);
}

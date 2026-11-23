/**
 * Kollokvium admin köməkçiləri (təmiz funksiyalar, testlənə bilən): sətir redaktəsinin yoxlanması,
 * Excel ixracı və boş şablon. İxrac faylının sütunları idxal formatı ilə eynidir: ixrac edilən fayl düzəldilib
 * yenidən yüklənə bilər (`importColloquium`).
 */
import type { CellValue } from './xlsx';
import { dayLabel, parseDateText, type ColloquiumStatus } from './colloquium';

export const STATUS_LABEL: Record<ColloquiumStatus, string> = {
  scheduled: 'Tarixli',
  teacher: 'Müəllim keçirir',
  pending: 'Tarix yoxdur',
};

/** Sətir redaktəsi formu (hamısı mətn: input dəyərləri). */
export interface SlotForm {
  status: ColloquiumStatus;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  start: string;
  end: string;
  format: string;
  message: string;
}

export type SlotErrors = Partial<Record<keyof SlotForm, string>>;

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Bazadakı `admin_update_colloquium_entry` qaydaları ilə eyni yoxlama (səhv varsa sahə → mesaj). */
export function validateSlot(f: SlotForm): SlotErrors {
  const e: SlotErrors = {};
  if (f.status === 'scheduled') {
    if (!f.date) e.date = 'Tarix seçin.';
    else if (!parseDateText(f.date)) e.date = 'Tarix düzgün deyil.';
  }
  if (f.status === 'scheduled') {
    const hasS = f.start.trim() !== '';
    const hasE = f.end.trim() !== '';
    if (hasS !== hasE) e[hasS ? 'end' : 'start'] = 'Başlanğıc və son saatı birlikdə yazın (və ya ikisini də boş buraxın).';
    else if (hasS && hasE) {
      if (!HM.test(f.start)) e.start = 'Saat düzgün deyil.';
      else if (!HM.test(f.end)) e.end = 'Saat düzgün deyil.';
      else if (f.start >= f.end) e.end = 'Son saat başlanğıcdan sonra olmalıdır.';
    }
  }
  if (f.format.trim().length > 120) e.format = 'Ən çox 120 simvol.';
  if (f.message.trim().length > 300) e.message = 'Ən çox 300 simvol.';
  return e;
}

export interface SlotPayload {
  status: ColloquiumStatus;
  date: string | null;
  start: string | null;
  end: string | null;
  format: string | null;
  message: string | null;
}

/** Formu RPC arqumentlərinə çevirir: tarixsiz statuslarda tarix/saat həmişə null, boş mətn null. */
export function slotPayload(f: SlotForm): SlotPayload {
  const scheduled = f.status === 'scheduled';
  const hasTime = scheduled && f.start.trim() !== '' && f.end.trim() !== '';
  return {
    status: f.status,
    date: scheduled ? f.date : null,
    start: hasTime ? f.start : null,
    end: hasTime ? f.end : null,
    format: f.format.trim() || null,
    message: f.message.trim() || null,
  };
}

export const slotChanged = (a: SlotForm, b: SlotForm) =>
  JSON.stringify(slotPayload(a)) !== JSON.stringify(slotPayload(b));

// ---------------------------------------------------------------------------
// Excel ixracı / şablon
// ---------------------------------------------------------------------------
export const EXPORT_HEADER: CellValue[] = ['№', 'Tələbənin soyadı, adı, atasının adı', 'Fənnin adı', 'Qrup', 'Tarix', 'Saat', 'Qeyd'];

export interface ExportEntry {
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

/** «2026-11-20» → «20.11.2026» (idxalın tanıdığı yazılış). */
export const isoToDotted = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Sətirlər → idxal formatında cədvəl. Müəllim keçirir: mətn tarix xanasına, tarix yoxdur: boş. */
export function entriesToSheetRows(entries: ExportEntry[]): CellValue[][] {
  return [
    EXPORT_HEADER,
    ...entries.map((e, i): CellValue[] => [
      i + 1,
      e.studentName,
      e.subject,
      e.groupCode,
      e.status === 'scheduled' && e.examDate ? isoToDotted(e.examDate) : e.status === 'teacher' ? (e.message ?? 'Müəllim tərəfindən keçiriləcək') : null,
      e.startTime && e.endTime ? `${e.startTime}-${e.endTime}` : null,
      e.format ?? null,
    ]),
  ];
}

/** Boş şablon: başlıq + 3 nümunə sətir (tarixli, müəllim keçirir, tarixsiz). */
export const TEMPLATE_ROWS: CellValue[][] = [
  EXPORT_HEADER,
  [1, 'Əliyeva Ayşən Rövşən', 'Sosial işə giriş', 'Sİ25/01SB', '20.11.2026', '09:25-09:40', 'Yazılı'],
  [2, 'Məmmədov Elvin Tofiq', 'Etika', 'Sİ25/01SB', 'II kollokvium müəllim tərəfindən keçiriləcək', null, null],
  [3, 'Həsənova Nərmin Elçin', 'Psixologiya', 'Sİ25/01SB', null, null, null],
];

/** Fayl adı: kollokvium-<başlıq>.xlsx (Azərbaycan hərfləri və boşluqlar təmizlənir). */
export function exportFileName(title: string): string {
  const slug = title.toLocaleLowerCase('az')
    .replace(/ə/g, 'e').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `kollokvium-${slug || 'cedvel'}.xlsx`;
}

/** Sətirin qısa təsviri (təsdiq mətnləri üçün). */
export const slotSummary = (e: Pick<ExportEntry, 'status' | 'examDate' | 'startTime' | 'endTime'>) =>
  e.status === 'scheduled' && e.examDate
    ? `${dayLabel(e.examDate)}${e.startTime && e.endTime ? `, ${e.startTime}–${e.endTime}` : ''}`
    : STATUS_LABEL[e.status].toLocaleLowerCase('az');

import { afterEach, describe, expect, it } from 'vitest';
import { applyTimetable, bundledTimetable, groups, isTimetableData, resetTimetable } from '@/data/timetable';
import { readXlsx, writeXlsx, XlsxError, type CellValue } from '@/lib/xlsx';
import { diffTimetables, importTimetable, COLUMNS, type ImportOptions } from '@/lib/timetableImport';
import { buildTimetableXlsx } from '@/lib/timetableExcel';

const base: ImportOptions = { academicYear: '2026/2027', semester: 'payız', source: 'test.xlsx', knownSpecialties: ['Sİ', 'KŞATS', 'KŞŞİ'] };
const sheetOf = async (name: string, rows: CellValue[][]) => readXlsx(await writeXlsx([{ name, rows }]));
const tabular = (rows: CellValue[][]) => sheetOf('Hamısı', [[...COLUMNS], ...rows]);
const row = (over: Partial<Record<number, CellValue>> = {}): CellValue[] => {
  const r: CellValue[] = ['Sİ25/01SB', 'Bazar ertəsi', 1, '13:30', '14:50', 'Hər həftə', 'Hamısı', 'Riyaziyyat', null, 'Aida Orucova', '212'];
  for (const [i, v] of Object.entries(over)) r[Number(i)] = v as CellValue;
  return r;
};
const codes = (res: { issues: { code: string }[] }) => res.issues.map((i) => i.code);

describe('xlsx oxuyucu/yazıcı', () => {
  it('mətn, ədəd və xüsusi simvolları saxlayır', async () => {
    const wb = await sheetOf('Vərəq & 1', [['Ə<ç>"&', 5, true], [null, 'a  b', 1.5]]);
    const s = wb.sheet('Vərəq & 1');
    expect(s?.cell(1, 1)).toBe('Ə<ç>"&');
    expect(s?.cell(1, 2)).toBe(5);
    expect(s?.cell(1, 3)).toBe(true);
    expect(s?.cell(2, 1)).toBeNull();
    expect(s?.cell(2, 2)).toBe('a  b');
    expect(s?.cell(2, 3)).toBe(1.5);
  });

  it('.xlsx olmayan faylı aydın xəta ilə rədd edir', async () => {
    await expect(readXlsx(new TextEncoder().encode('a,b,c\n1,2,3'))).rejects.toBeInstanceOf(XlsxError);
    await expect(readXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))).rejects.toThrow(/\.xls/);
    await expect(readXlsx(new Uint8Array())).rejects.toBeInstanceOf(XlsxError);
  });
});

describe('Excel import: «Hamısı» formatı', () => {
  it('cari cədvəl Excel-ə yazılıb geri oxunanda eynidir və müqayisədə dəyişiklik yoxdur', async () => {
    const wb = await readXlsx(await buildTimetableXlsx(bundledTimetable));
    const res = importTimetable(wb, { ...base, ...bundledTimetable.meta, previous: bundledTimetable });
    expect(res.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(res.data).toEqual(bundledTimetable);
    expect(res.diff).toMatchObject({ added: 0, removed: 0, changed: 0, unchanged: bundledTimetable.lessons.length });
  });

  it('düzgün sətri qəbul edir; Excel vaxt xanası (kəsr) və tam ədəd saatı tanınır', async () => {
    const res = importTimetable(await tabular([row({ 3: 13.5 / 24, 4: 14 / 24 + 50 / 1440 })]), base);
    expect(res.data?.lessons[0]).toMatchObject({ group: 'Sİ25/01SB', day: 1, start: '13:30', end: '14:50', week: 'all', subgroup: null, kind: null });
    expect(res.data?.groups).toEqual([{ code: 'Sİ25/01SB', specialty: 'Sİ', shift: 2 }]);
  });

  it('bütün problemləri toplayır və cədvəl qaytarmır', async () => {
    const res = importTimetable(await tabular([
      row({ 1: 'Bazar' }), row({ 5: 'Hər' }), row({ 7: null }), row({ 3: '09:00', 4: '10:00' }), row({ 10: '#REF!' }), row({ 0: 'Sİ25/1SB' }),
    ]), base);
    expect(res.data).toBeNull();
    const msg = res.issues.filter((i) => i.level === 'error').map((i) => i.message).join('\n');
    expect(msg).toMatch(/Gün tanınmadı/);
    expect(msg).toMatch(/Həftə tanınmadı/);
    expect(msg).toMatch(/Fənn boşdur/);
    expect(msg).toMatch(/rəsmi zəng cədvəlində yoxdur/);
    expect(codes(res)).toContain('excel-error');
    expect(codes(res)).toContain('bad-group');
  });

  it('başlıq dəyişibsə dayanır', async () => {
    const res = importTimetable(await sheetOf('Hamısı', [['Qrup', 'Tarix'], row()]), base);
    expect(res.data).toBeNull();
    expect(codes(res)).toEqual(['bad-header']);
  });

  it('vərəq yoxdursa xəta verir', async () => {
    const res = importTimetable(await sheetOf('Başqa', [['x']]), base);
    expect(codes(res)).toContain('no-sheet');
  });

  it('Latın “SI” ixtisası bazada yoxdur: Azərbaycan hərfi ilə təklif verir', async () => {
    const res = importTimetable(await tabular([row({ 0: 'SI25/01SB' })]), base);
    const issue = res.issues.find((i) => i.code === 'unknown-specialty');
    expect(issue?.message).toMatch(/«Sİ»/);
  });

  it('növbə qarışıqlığı, təkrar yer, müəllim/otaq toqquşması bildirilir (xəbərdarlıq)', async () => {
    const res = importTimetable(await tabular([
      row(), row(),
      row({ 0: 'Sİ25/02SB', 7: 'Fizika', 8: 'Mühazirə' }),
      row({ 0: 'Sİ25/02SB', 1: 'Çərşənbə', 3: '09:00', 4: '10:20' }),
    ]), base);
    expect(codes(res)).toContain('mixed-shift');
    const ok = importTimetable(await tabular([row(), row(), row({ 0: 'Sİ25/02SB', 7: 'Fizika' })]), base);
    expect(ok.data).not.toBeNull();
    expect(codes(ok)).toEqual(expect.arrayContaining(['duplicate-slot', 'teacher-clash', 'room-clash']));
  });

  it('əvvəlki cədvəldən silinən qrup xəbərdarlıq verir', async () => {
    const res = importTimetable(await tabular([row()]), { ...base, previous: bundledTimetable });
    expect(codes(res)).toContain('groups-removed');
    expect(codes(res)).toContain('lessons-drop');
  });
});

describe('Excel import: «ÜMUMİ» (geniş) format', () => {
  const grid = (rows: [string, string, string, Record<number, [string, string, string]>][]) => {
    const out: CellValue[][] = Array.from({ length: 9 }, (_, i) => [null, `başlıq ${i + 1}`]);
    for (const [g, no, time, days] of rows) {
      const r: CellValue[] = [];
      r[1] = g; r[3] = no; r[4] = time;
      for (const [d, cell] of Object.entries(days)) cell.forEach((v, k) => { r[5 + (Number(d) - 1) * 3 + k] = v; });
      out.push(Array.from(r, (v) => v ?? null));
    }
    return out;
  };

  it('ÜST/ALT, iki müəllim, avtomatik düzəliş və son sətirdəki mətn', async () => {
    const rows = grid([
      ['Sİ25/01SB', 'I', '13:30-14:50', { 1: ['Phyton proqramlaşdırma dili', 'Aida Zamanova', '12\\3'], 2: ['ÜST Psixologiya ALT Sosial iş', 'ÜST Pərvanə Əliyeva ALT Samirə Kərimova', '305'], 3: ['Biologiya', 'Natiqə Abdüləzizova  İnarə Cəfərova', '209'] }],
    ]);
    rows.push([null, 'Müdir: imza']);
    const res = importTimetable(await sheetOf('ÜMUMİ', rows), base);
    expect(res.issues.filter((i) => i.level === 'error')).toEqual([]);
    const ls = res.data?.lessons ?? [];
    expect(ls.map((l) => [l.day, l.week, l.subgroup, l.subject, l.teacher, l.room])).toEqual([
      [1, 'all', null, 'Python proqramlaşdırma dili', 'Aidə Zamanova', '123'],
      [2, 'upper', null, 'Psixologiya', 'Pərvanə Əliyeva', '305'],
      [2, 'lower', null, 'Sosial iş', 'Samirə Kərimova', '305'],
      [3, 'all', 1, 'Biologiya', 'Natiqə Abdüləzizova', '209'],
      [3, 'all', 2, 'Biologiya', 'İnarə Cəfərova', '209'],
    ]);
    expect(codes(res)).toEqual(expect.arrayContaining(['auto-fix', 'room-fix', 'grid-trailing']));
  });

  it('ortadakı səhv qrup kodu sakitcə kəsmir, xəta verir', async () => {
    const day: Record<number, [string, string, string]> = { 1: ['Fənn', 'Ad Soyad', '1'] };
    const res = importTimetable(await sheetOf('ÜMUMİ', grid([['Sİ25/01SB', 'I', '13:30-14:50', day], ['Sİ25/O2SB', 'I', '13:30-14:50', day], ['Sİ25/03SB', 'I', '13:30-14:50', day]])), base);
    expect(res.data).toBeNull();
    expect(codes(res)).toContain('bad-group');
  });

  it('fənn və müəllim xanasında ÜST/ALT uyğun deyilsə xəta verir', async () => {
    const res = importTimetable(await sheetOf('ÜMUMİ', grid([['Sİ25/01SB', 'I', '13:30-14:50', { 1: ['ÜST A ALT B', 'ÜST Ad Soyad', '1'] }]])), base);
    expect(codes(res)).toContain('grid-week-mismatch');
  });
});

describe('cədvəl müqayisəsi və canlı dəyişdirmə', () => {
  afterEach(() => resetTimetable());

  it('dəyişən, əlavə və silinən dərsləri sayır', () => {
    const next = structuredClone(bundledTimetable);
    next.lessons[0].teacher = 'Yeni Müəllim';
    next.lessons.pop();
    const d = diffTimetables(bundledTimetable, next);
    expect(d).toMatchObject({ changed: 1, removed: 1, added: 0 });
    expect(d.changes[0].fields).toEqual(['müəllim']);
  });

  it('etibarsız məlumat tətbiq olunmur, etibarlı məlumat qrupları dəyişir', () => {
    expect(isTimetableData(bundledTimetable)).toBe(true);
    expect(applyTimetable({ meta: {}, groups: [], lessons: [] })).toBe(false);
    expect(applyTimetable({ ...bundledTimetable, lessons: [{ ...bundledTimetable.lessons[0], day: 9 }] })).toBe(false);
    expect(groups).toHaveLength(29);
    const small = { ...bundledTimetable, groups: bundledTimetable.groups.slice(0, 1), lessons: bundledTimetable.lessons.filter((l) => l.group === bundledTimetable.groups[0].code) };
    expect(applyTimetable(small)).toBe(true);
    expect(groups).toHaveLength(1);
    resetTimetable();
    expect(groups).toHaveLength(29);
  });
});

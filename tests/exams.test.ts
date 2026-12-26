import { describe, expect, it } from 'vitest';
import { examSheetRows, importExams, parseExamTime } from '@/lib/exams';
import { readXlsx, writeXlsx, type CellValue, type Workbook } from '@/lib/xlsx';

const HEAD = ['№', 'Tələbənin soyadı, adı, atasının adı', 'Fənnin adı', 'Qrup', 'Tarix', 'Saat', 'Qeyd', 'Cədvəl statusu'];
const sheet = (name: string, rows: CellValue[][]) => ({
  name, maxRow: rows.length, maxCol: Math.max(...rows.map((r) => r.length)), cell: (r: number, c: number) => rows[r - 1]?.[c - 1] ?? null,
});
const book = (...sheets: ReturnType<typeof sheet>[]) => ({ sheets }) as unknown as Workbook;
const row = (name: string, subject: string, grp = 'Sİ25-01SB', date: CellValue = '29.12.2026', time = '09:00–11:00 zal', status = 'Yerləşdirildi') =>
  [1, name, subject, grp, date, time, 'Test', status];

describe('imtahan idxalı', () => {
  it('saatdan sonrakı yeri ayırır', () => {
    expect(parseExamTime('09:00–11:00 zal')).toEqual({ start: '09:00', end: '11:00', place: 'zal' });
    expect(parseExamTime('9.00-9.40')).toEqual({ start: '09:00', end: '09:40', place: null });
    expect(parseExamTime('11:00-09:00')).toBeNull();
    expect(parseExamTime('sonra')).toBeNull();
  });

  it('qrupları süzür, çıxarılanları buraxır, vərəqləri birləşdirir', () => {
    const wb = book(
      sheet('Əsas', [HEAD, row('Sınaq Bir Ata', 'Etika'), row('Sınaq İki Ata', 'Etika', 'DM25-01SB'),
        row('Sınaq Üç Ata', 'Etika', 'Sİ25-01SB', null, '', 'Çıxarılıb: Buraxılmır'), row('Sınaq Bir Ata', 'Tarix', 'Sİ25-01SB', 46386, '10:00-11:00', 'Yerləşdirildi: xüsusi otaq')]),
      sheet('II növbə', [HEAD, row('Sınaq Bir Ata', 'Etika'), row('Sınaq Bir Ata', 'Məntiq')]),
      sheet('29-30', [['Tələbə', 'Qrup', 'Fənn', 'Tarix', 'Saat'], ['Sınaq Bir Ata', 'Sİ25/01SB', 'Riyaziyyat', '29.12.2026', '09:00-10:00']]),
    );
    const res = importExams(wb, { groups: ['Sİ25/01SB'] });
    expect(res.stats).toMatchObject({ rows: 3, students: 1, groups: 1, sheets: ['Əsas', 'II növbə'] });
    expect(res.rows.map((r) => r.place)).toEqual(['zal', 'xüsusi otaq', 'zal']);
    const warnings = res.issues.filter((i) => i.level === 'warning').map((i) => i.message).join(' ');
    expect(warnings).toContain('yalnız «II növbə»');
    expect(warnings).toContain('«29-30» vərəqi idxal edilmir');
  });

  it('boş faylda xəta verir', () => {
    expect(importExams(book(sheet('X', [['a']]))).issues.some((i) => i.level === 'error')).toBe(true);
  });

  it('ixrac edilən fayl yenidən oxunur', async () => {
    const rows = examSheetRows([{ studentName: 'Sınaq Bir Ata', subject: 'Etika', groupCode: 'Sİ25/01SB', examDate: '2026-12-29', startTime: '09:00', endTime: '11:00', format: 'Test', place: 'zal' }]);
    const bytes = await writeXlsx([{ name: 'İmtahan', rows, header: true }]);
    const res = importExams(await readXlsx(bytes.slice().buffer as ArrayBuffer));
    expect(res.rows[0]).toMatchObject({ exam_date: '2026-12-29', start_time: '09:00', end_time: '11:00', place: 'zal', format: 'Test' });
  });
});

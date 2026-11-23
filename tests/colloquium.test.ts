import { describe, expect, it } from 'vitest';
import { readXlsx, writeXlsx, type CellValue } from '@/lib/xlsx';
import {
  buildIcs, canonicalGroup, cleanStudentName, countdownLabel, daysBetween, dayLabel, groupKey, importColloquium, nameKey, parseDateText, parseTimeRange,
  personKey, serialToIso, shiftFromSheetName, weekdayLabel,
} from '@/lib/colloquium';

const HEAD: CellValue[] = ['№', 'Tələbənin soyadı, adı, atasının adı', 'Fənnin adı', 'Qrup', 'Tarix', 'Saat', 'Qeyd'];
const wbOf = async (sheets: { name: string; rows: CellValue[][] }[]) => readXlsx(await writeXlsx(sheets));
const row = (n: number, name: string, subj: string, grp: string, date: CellValue, time: CellValue, note: CellValue = 'Test'): CellValue[] => [n, name, subj, grp, date, time, note];
const EX = 46346; // 2026-11-20
const msgs = (r: { issues: { level: string; message: string }[] }, level: string) => r.issues.filter((i) => i.level === level).map((i) => i.message);

describe('kollokvium köməkçiləri', () => {
  it('Excel seriya nömrəsi tarixə çevrilir', () => {
    expect(serialToIso(46346)).toBe('2026-11-20');
    expect(serialToIso(5)).toBeNull();
    expect(serialToIso(Number.NaN)).toBeNull();
  });
  it('tarix mətni: 20.11.2026, 2026-11-20; yanlış gün rədd edilir', () => {
    expect(parseDateText('20.11.2026')).toBe('2026-11-20');
    expect(parseDateText('2026-11-20')).toBe('2026-11-20');
    expect(parseDateText('31.02.2026')).toBeNull();
    expect(parseDateText('II kollokvium müəllim tərəfindən keçiriləcək')).toBeNull();
  });
  it('saat aralığı', () => {
    expect(parseTimeRange('09:25-09:40')).toEqual({ start: '09:25', end: '09:40' });
    expect(parseTimeRange('9.25 – 9.40')).toEqual({ start: '09:25', end: '09:40' });
    expect(parseTimeRange('25:00-26:00')).toBeNull();
    expect(parseTimeRange('09:25')).toBeNull();
  });
  it('növbə vərəq adından', () => {
    expect(shiftFromSheetName('Sabunçu I növbə')).toBe(1);
    expect(shiftFromSheetName('Sabunçu II növbə')).toBe(2);
    expect(shiftFromSheetName('Vərəq1')).toBeNull();
  });
  it('qrup və ad açarları hərf və -/ fərqinə həssas deyil', () => {
    expect(canonicalGroup(' Sİ25-03SB ')).toBe('Sİ25/03SB');
    expect(groupKey('Sİ25-03SB')).toBe(groupKey('Sİ25/03SB'));
    expect(groupKey('KŞŞİ26-02SB ')).toBe(groupKey('KŞŞİ26/02SB'));
    expect(nameKey('  Ağayeva  Könül ')).toBe(nameKey('AGAYEVA KONUL'));
  });
  it('tarix göstərişi', () => {
    expect(dayLabel('2026-11-20')).toBe('20 noyabr 2026');
    expect(weekdayLabel('2026-11-20')).toBe('cümə');
  });
});

describe('importColloquium', () => {
  it('iki vərəqi oxuyur: tarix, müəllim keçirir və tarixsiz sətirlər; qrup kodu normallaşır', async () => {
    const wb = await wbOf([
      { name: 'Sabunçu I növbə', rows: [HEAD,
        row(1, 'Ağayeva Könül Mirsədi ', 'Sosial iş', 'Sİ25-03SB', EX, '09:25-09:40'),
        row(2, 'Bağırlı Aysun Xəqani', 'Sosial iş', 'Sİ25-03SB', 'II kollokvium müəllim tərəfindən keçiriləcək', null),
      ] },
      { name: 'Sabunçu II növbə', rows: [HEAD,
        row(1, 'Abdulla Xədicə Mürsəl', 'Sosial işə giriş', 'Sİ26-03SB', null, null),
        row(2, 'Abdulla Xədicə Mürsəl', 'Etika', 'Sİ26-03SB', '21.11.2026', '15:25-16:10', 'Yazılı-elektron '),
      ] },
    ]);
    const res = importColloquium(wb);
    expect(msgs(res, 'error')).toEqual([]);
    expect(res.rows).toHaveLength(4);
    expect(res.rows[0]).toMatchObject({ name: 'Ağayeva Könül Mirsədi', grp: 'Sİ25/03SB', shift: 1, status: 'scheduled', exam_date: '2026-11-20', start_time: '09:25', end_time: '09:40', format: 'Test', message: null });
    expect(res.rows[1]).toMatchObject({ status: 'teacher', exam_date: null, start_time: null, message: 'II kollokvium müəllim tərəfindən keçiriləcək' });
    expect(res.rows[2]).toMatchObject({ status: 'pending', shift: 2, exam_date: null, message: null });
    expect(res.rows[3]).toMatchObject({ status: 'scheduled', exam_date: '2026-11-21', format: 'Yazılı-elektron' });
    expect(res.stats).toMatchObject({ rows: 4, students: 3, groups: 2, scheduled: 2, teacher: 1, pending: 1, firstDate: '2026-11-20', lastDate: '2026-11-21' });
    expect(res.perGroup.map((g) => g.group)).toEqual(['Sİ25/03SB', 'Sİ26/03SB']);
  });

  it('başlıq sətri yuxarıda başqa sətirlərdən sonra gəlsə də tapılır; sütun sırası fərqli ola bilər', async () => {
    const wb = await wbOf([{ name: 'Vərəq1', rows: [
      ['Kollokvium cədvəli'], [],
      ['Qrup', 'Fənnin adı', 'Tələbənin adı', 'Saat', 'Tarix'],
      ['Sİ25/01SB', 'Riyaziyyat', 'Əliyev Əli Vüqar', '10:00-10:45', EX],
    ] }]);
    const res = importColloquium(wb);
    expect(res.rows).toEqual([expect.objectContaining({ name: 'Əliyev Əli Vüqar', subject: 'Riyaziyyat', exam_date: '2026-11-20', start_time: '10:00', format: null, shift: null })]);
  });

  it('tələbənin üst-üstə düşən kollokviumları xəbərdarlıqdır; fərqli günlər deyil', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      row(1, 'Əliyev Əli Vüqar', 'Fənn 1', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(2, 'Əliyev Əli Vüqar', 'Fənn 2', 'Sİ25-01SB', EX, '10:30-11:15'),
      row(3, 'Əliyev Əli Vüqar', 'Fənn 3', 'Sİ25-01SB', EX + 1, '10:30-11:15'),
      row(4, 'Əliyev Əli Vüqar', 'Fənn 4', 'Sİ25-01SB', EX, '11:15-12:00'),
    ] }]);
    const res = importColloquium(wb);
    const w = msgs(res, 'warning');
    expect(w).toHaveLength(1);
    expect(w[0]).toContain('Fənn 1');
    expect(w[0]).toContain('Fənn 2');
  });

  it('eyni tələbə+qrup+fənn+vaxt təkrarı bir dəfə sayılır; fərqli qrupda eyni ad ayrı tələbədir', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      row(1, 'Əliyev Əli Vüqar', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(2, 'Əliyev  Əli Vüqar', 'Fənn', 'Sİ25/01SB', EX, '10:00-10:45'),
      row(3, 'Əliyev Əli Vüqar', 'Fənn', 'Sİ25-02SB', EX, '10:00-10:45'),
    ] }]);
    const res = importColloquium(wb);
    expect(res.rows).toHaveLength(2);
    expect(res.stats.students).toBe(2);
    expect(msgs(res, 'note').join(' ')).toContain('1 təkrar');
  });

  it('boş sətirlər səssiz buraxılır; ad/fənn/qrup çatışmayan sətir xəbərdarlıqla buraxılır', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      [null, null, null, null, null, null, null],
      row(1, '', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(2, 'Əliyev Əli', '', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(3, 'Əliyev Əli', 'Fənn', '', EX, '10:00-10:45'),
      row(4, 'Əliyev Əli', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45'),
    ] }]);
    const res = importColloquium(wb);
    expect(res.rows).toHaveLength(1);
    expect(msgs(res, 'warning')).toHaveLength(3);
  });

  it('tarix var, saat yoxdur/yanlışdır: sətir saxlanır, saat boş qalır, xəbərdarlıq verilir', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      row(1, 'Əliyev Əli', 'Fənn 1', 'Sİ25-01SB', EX, null),
      row(2, 'Əliyev Əli', 'Fənn 2', 'Sİ25-01SB', EX, 'səhər'),
      row(3, 'Əliyev Əli', 'Fənn 3', 'Sİ25-01SB', EX, '11:00-10:00'),
    ] }]);
    const res = importColloquium(wb);
    expect(res.rows.map((r) => r.start_time)).toEqual([null, null, null]);
    expect(res.rows.every((r) => r.status === 'scheduled')).toBe(true);
    expect(msgs(res, 'warning')).toHaveLength(3);
  });

  it('eyni tələbənin eyni fənni üçün iki fərqli tarix xəbərdarlıqdır', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      row(1, 'Əliyev Əli', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(2, 'Əliyev Əli', 'Fənn', 'Sİ25-01SB', EX + 2, '10:00-10:45'),
    ] }]);
    expect(msgs(importColloquium(wb), 'warning').join(' ')).toContain('fərqli tarix');
  });

  it('qeydiyyat siyahısında olmayan qruplar haqqında qeyd verilir', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      row(1, 'Əliyev Əli', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(2, 'Həsənov Həsən', 'Fənn', 'DM25-02SB', EX, '10:00-10:45'),
    ] }]);
    const res = importColloquium(wb, { knownGroups: ['Sİ25/01SB'] });
    const note = res.issues.find((i) => i.level === 'note' && i.message.includes('1 / 2'));
    expect(note?.where).toContain('DM25/02SB');
  });

  it('xəta: başlıq yoxdur / sətir yoxdur', async () => {
    expect(msgs(importColloquium(await wbOf([{ name: 'X', rows: [['a', 'b'], ['c', 'd']] }])), 'error')).toHaveLength(1);
    expect(msgs(importColloquium(await wbOf([{ name: 'X', rows: [HEAD] }])), 'error')).toHaveLength(1);
  });

  it('başlığı olmayan vərəq buraxılır, digəri oxunur', async () => {
    const wb = await wbOf([
      { name: 'Təlimat', rows: [['Qaydalar']] },
      { name: 'Sabunçu I növbə', rows: [HEAD, row(1, 'Əliyev Əli', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45')] },
    ]);
    const res = importColloquium(wb);
    expect(res.rows).toHaveLength(1);
    expect(res.stats.sheets).toEqual(['Sabunçu I növbə']);
    expect(msgs(res, 'note').join(' ')).toContain('Təlimat');
  });
});

describe('ad təmizləmə və eyni ad-soyadlı tələbələr', () => {
  it('ata adına qarışmış qrup kodu silinir', () => {
    expect(cleanStudentName('İbrahimli Rüfət Rabil/FTM23/02SB', 'FTM25-03SB')).toBe('İbrahimli Rüfət Rabil');
    expect(cleanStudentName(' İbrahimli Rüfət Rabil/FTM23/02SB', 'FTM25-03SB')).toBe('İbrahimli Rüfət Rabil');
    expect(cleanStudentName('Hənifəyeva Salatın RəfailRəng25/02SB', 'Rəng26-02SB')).toBe('Hənifəyeva Salatın Rəfail');
    expect(cleanStudentName('Hənifəyeva Salatın Rəfail/Rəng25/02SB', 'Rəng26-02SB')).toBe('Hənifəyeva Salatın Rəfail');
    expect(cleanStudentName('Əliyev Əli Vüqar/DM24/01SB', 'Sİ25-01SB')).toBe('Əliyev Əli Vüqar'); // başqa prefiks də silinir
    expect(cleanStudentName('Süleymanova Aysu  İlham', 'Sİ25-03SB')).toBe('Süleymanova Aysu İlham');
  });
  it('adı normal olan tələbə dəyişmir (qrup prefiksi ada oxşasa belə)', () => {
    expect(cleanStudentName('Rəngi Ləman Elşən', 'Rəng25-01SB')).toBe('Rəngi Ləman Elşən');
    expect(cleanStudentName('Məmmədov Elvin Rəşid oğlu', 'Sİ25-01SB')).toBe('Məmmədov Elvin Rəşid oğlu');
  });
  it('personKey ata adını atır', () => {
    expect(personKey('Əliyeva  Aysel Rəşad')).toBe('eliyeva aysel');
    expect(personKey('ƏLİYEVA AYSEL Elçin')).toBe(personKey('Əliyeva Aysel Rəşad'));
  });

  it('import: təmizlənmiş ad bir tələbədir, eyni ad-soyadlı fərqli ata adlar ayrı tələbədir və qeyd verilir', async () => {
    const wb = await wbOf([{ name: 'Sabunçu I növbə', rows: [HEAD,
      row(1, 'İbrahimli Rüfət Rabil', 'Fənn 1', 'FTM25-03SB', EX, '10:00-10:45'),
      row(2, 'İbrahimli Rüfət Rabil/FTM23/02SB', 'Fənn 2', 'FTM25-03SB', EX + 1, '10:00-10:45'),
      row(3, 'Əliyeva Aysel Rəşad', 'Fənn 1', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(4, 'Əliyeva Aysel Elçin', 'Fənn 1', 'Sİ25-01SB', EX + 1, '10:00-10:45'),
      row(5, 'Əliyeva Aysel Elçin', 'Fənn 2', 'Sİ25-01SB', EX + 2, '10:00-10:45'),
    ] }]);
    const res = importColloquium(wb);
    expect(res.stats.students).toBe(3); // Rüfət (1), Aysel Rəşad, Aysel Elçin
    expect(res.rows.filter((r) => r.name === 'İbrahimli Rüfət Rabil')).toHaveLength(2);
    expect(res.stats.sameName).toBe(1);
    const notes = msgs(res, 'note').join(' | ');
    expect(notes).toContain('qrup kodu silindi');
    expect(notes).toContain('Əliyeva Aysel Rəşad; Əliyeva Aysel Elçin');
    expect(notes).toContain('ata adı ilə seçəcək');
  });

  it('eyni soyad+ad fərqli qruplarda eyni ad-soyadlı sayılmır', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD,
      row(1, 'Əliyeva Aysel Rəşad', 'Fənn', 'Sİ25-01SB', EX, '10:00-10:45'),
      row(2, 'Əliyeva Aysel Elçin', 'Fənn', 'Sİ25-02SB', EX, '10:00-10:45'),
    ] }]);
    expect(importColloquium(wb).stats.sameName).toBe(0);
  });

  it('dərs cədvəlində olmayan qruplar xəbərdarlıq deyil, məlumat qeydidir və tələbələrin görə bilməyəcəyini demir', async () => {
    const wb = await wbOf([{ name: 'A', rows: [HEAD, row(1, 'Həsənov Həsən', 'Fənn', 'DM25-02SB', EX, '10:00-10:45')] }]);
    const res = importColloquium(wb, { knownGroups: ['Sİ25/01SB'] });
    const note = res.issues.find((i) => i.message.includes('0 / 1'));
    expect(note?.level).toBe('note');
    expect(note?.message).not.toContain('görməyəcək');
    expect(res.issues.filter((i) => i.level === 'warning')).toHaveLength(0);
  });
});

describe('gün sayğacı və təqvim faylı', () => {
  it('gün fərqi və etiket', () => {
    expect(daysBetween('2026-11-23', '2026-11-25')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(countdownLabel('2026-11-23', '2026-11-23')).toBe('Bu gün');
    expect(countdownLabel('2026-11-24', '2026-11-23')).toBe('Sabah');
    expect(countdownLabel('2026-11-27', '2026-11-23')).toBe('4 gün qalıb');
    expect(countdownLabel('2026-11-20', '2026-11-23')).toBeNull();
  });
  it('.ics yalnız tarixi və saatı olan imtahanları əlavə edir; sətirlər 75 baytı keçmir', () => {
    const ics = buildIcs([
      { subject: 'Sosial iş və ailə zorakılığı, etika; çox uzun fənn adı ki, sətir qatlanmalıdır və Azərbaycan hərfləri ə ö ü ş ç ğ olsun', date: '2026-11-20', start: '09:25', end: '09:40', format: 'Test' },
      { subject: 'Tarixsiz', format: 'Test' },
    ], 'Ağayeva Könül Mirsədi', new Date(Date.UTC(2026, 10, 23, 8, 0, 0)))!;
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('DTSTART:20261120T092500');
    expect(ics).toContain('DTEND:20261120T094000');
    expect(ics).toContain('DTSTAMP:20261123T080000Z');
    expect(ics).toContain('\\;');
    const enc = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    expect(buildIcs([{ subject: 'X' }], 'A B')).toBeNull();
  });
});

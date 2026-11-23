import { describe, expect, it } from 'vitest';
import { readXlsx, writeXlsx } from '@/lib/xlsx';
import { importColloquium } from '@/lib/colloquium';
import {
  entriesToSheetRows, exportFileName, isoToDotted, slotChanged, slotPayload, TEMPLATE_ROWS, validateSlot, type ExportEntry, type SlotForm,
} from '@/lib/colloquiumAdmin';

const base: SlotForm = { status: 'scheduled', date: '2026-11-20', start: '09:25', end: '09:40', format: '', message: '' };

describe('validateSlot', () => {
  it('düzgün tarixli sətir xətasızdır', () => {
    expect(validateSlot(base)).toEqual({});
  });
  it('tarixli statusda tarix məcburidir', () => {
    expect(validateSlot({ ...base, date: '' }).date).toBeTruthy();
  });
  it('saat ya ikisi də yazılır, ya heç biri', () => {
    expect(validateSlot({ ...base, end: '' }).end).toBeTruthy();
    expect(validateSlot({ ...base, start: '' }).start).toBeTruthy();
    expect(validateSlot({ ...base, start: '', end: '' })).toEqual({});
  });
  it('son saat başlanğıcdan sonra olmalıdır', () => {
    expect(validateSlot({ ...base, start: '10:00', end: '09:00' }).end).toBeTruthy();
    expect(validateSlot({ ...base, start: '10:00', end: '10:00' }).end).toBeTruthy();
  });
  it('müəllim/tarixsiz statusda tarix və saat yoxlanmır (göndərilmir)', () => {
    expect(validateSlot({ ...base, status: 'teacher', date: '', start: '', end: '' })).toEqual({});
    expect(validateSlot({ ...base, status: 'pending', date: '', start: '25:00', end: '' })).toEqual({});
  });
  it('format və mesaj uzunluğu məhduddur', () => {
    expect(validateSlot({ ...base, format: 'x'.repeat(121) }).format).toBeTruthy();
    expect(validateSlot({ ...base, message: 'x'.repeat(301) }).message).toBeTruthy();
  });
});

describe('slotPayload', () => {
  it('tarixsiz statuslarda tarix/saat null olur, boş mətn null olur', () => {
    expect(slotPayload({ ...base, status: 'pending', format: '  ', message: '' })).toEqual({ status: 'pending', date: null, start: null, end: null, format: null, message: null });
    expect(slotPayload({ ...base, status: 'teacher', message: ' Müəllim keçirir ' }).message).toBe('Müəllim keçirir');
  });
  it('tarixli statusda saat boşdursa ikisi də null', () => {
    expect(slotPayload({ ...base, start: '', end: '' })).toMatchObject({ date: '2026-11-20', start: null, end: null });
  });
  it('slotChanged yalnız faktiki dəyişikliyi tapır', () => {
    expect(slotChanged(base, { ...base, format: '  ' })).toBe(false);
    expect(slotChanged(base, { ...base, date: '2026-11-21' })).toBe(true);
    expect(slotChanged({ ...base, status: 'pending', date: '' }, { ...base, status: 'pending', date: '2026-01-01' })).toBe(false);
  });
});

describe('ixrac və şablon', () => {
  it('tarix yazılışı', () => {
    expect(isoToDotted('2026-11-20')).toBe('20.11.2026');
  });
  it('fayl adı Azərbaycan hərflərindən təmizlənir', () => {
    expect(exportFileName('I kollokvium (payız 2026)')).toBe('kollokvium-i-kollokvium-payiz-2026.xlsx');
    expect(exportFileName('Şəhər İmtahanı')).toBe('kollokvium-seher-imtahani.xlsx');
    expect(exportFileName('???')).toBe('kollokvium-cedvel.xlsx');
  });
  it('ixrac edilən fayl yenidən idxal olunur və eyni nəticəni verir', async () => {
    const entries: ExportEntry[] = [
      { studentName: 'Ağayeva Könül Mirsədi', groupCode: 'Sİ25/03SB', subject: 'Sosial iş', status: 'scheduled', examDate: '2026-11-20', startTime: '09:25', endTime: '09:40', format: 'Yazılı' },
      { studentName: 'Bağırlı Aysun Xəqani', groupCode: 'Sİ25/03SB', subject: 'Sosial iş', status: 'teacher', message: 'II kollokvium müəllim tərəfindən keçiriləcək' },
      { studentName: 'Abdulla Xədicə Mürsəl', groupCode: 'Sİ26/03SB', subject: 'Etika', status: 'pending' },
    ];
    const wb = await readXlsx(await writeXlsx([{ name: 'Kollokvium', rows: entriesToSheetRows(entries), header: true }]));
    const r = importColloquium(wb);
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(r.rows.map((x) => [x.name, x.grp, x.status, x.exam_date, x.start_time, x.end_time, x.format])).toEqual([
      ['Ağayeva Könül Mirsədi', 'Sİ25/03SB', 'scheduled', '2026-11-20', '09:25', '09:40', 'Yazılı'],
      ['Bağırlı Aysun Xəqani', 'Sİ25/03SB', 'teacher', null, null, null, null],
      ['Abdulla Xədicə Mürsəl', 'Sİ26/03SB', 'pending', null, null, null, null],
    ]);
  });
  it('boş şablon xətasız oxunur (3 nümunə sətir, 3 status)', async () => {
    const wb = await readXlsx(await writeXlsx([{ name: 'Kollokvium', rows: TEMPLATE_ROWS, header: true }]));
    const r = importColloquium(wb);
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(r.rows.map((x) => x.status)).toEqual(['scheduled', 'teacher', 'pending']);
  });
});

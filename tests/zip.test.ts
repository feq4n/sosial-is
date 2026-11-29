import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { readXlsx, writeXlsx } from '@/lib/xlsx';
import { readZip, writeZip } from '@/lib/zip';

describe('lib/zip', () => {
  it('deflate ilə sıxılmış arxivi (Excel kimi) oxuyur', async () => {
    const z = new JSZip();
    z.file('a.txt', 'Salam, Azərbaycan! '.repeat(200));
    z.file('d/b.xml', '<x>ə</x>');
    const bytes = await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    const r = readZip(bytes);
    expect(await r.text('a.txt')).toBe('Salam, Azərbaycan! '.repeat(200));
    expect(await r.text('d/b.xml')).toBe('<x>ə</x>');
    expect(r.size('a.txt')).toBe(new TextEncoder().encode('Salam, Azərbaycan! '.repeat(200)).length);
    expect(r.has('yox')).toBe(false);
    expect(await r.text('yox')).toBeNull();
  });
  it('yazdığı arxivi başqa oxuyucu (jszip) açır', async () => {
    const out = writeZip({ 'x/y.txt': 'ə ö ü', 'z.xml': '<a/>' });
    const z = await JSZip.loadAsync(out);
    expect(await z.file('x/y.txt')!.async('string')).toBe('ə ö ü');
    expect(await z.file('z.xml')!.async('string')).toBe('<a/>');
  });
  it('zədəli fayl xəta verir', () => { expect(() => readZip(new Uint8Array(40))).toThrow(); });
  it('xlsx: yazılan fayl oxunur; deflate ilə sıxılmış xlsx də oxunur', async () => {
    const bytes = await writeXlsx([{ name: 'S', rows: [['a', 1], ['ə', true]] }] as never);
    const re = await JSZip.loadAsync(bytes);
    const deflated = await re.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    for (const b of [bytes, deflated]) {
      const sheet = (await readXlsx(b)).sheets[0];
      expect(sheet.name).toBe('S');
      expect(sheet.cell(1, 1)).toBe('a');
      expect(sheet.cell(1, 2)).toBe(1);
      expect(sheet.cell(2, 1)).toBe('ə');
      expect(sheet.cell(2, 2)).toBe(true);
    }
  });
});

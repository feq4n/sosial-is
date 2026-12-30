// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { importQuiz, parseLines } from '@/lib/quizImport';
import { writeZip } from '@/lib/zip';

function buildDocx(body: string): File {
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
  const bytes = writeZip({ 'word/document.xml': `<?xml version="1.0"?><w:document ${ns}><w:body>${body}</w:body></w:document>` });
  return { name: 'a.docx', size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer } as File;
}

describe('test idxalı', () => {
  it('mötərizədəki B) sualı bölmür, bir sətirdəki variantlar bölünür', () => {
    const [q] = parseLines([{ text: '1. (A ∧ B) nə vaxt doğrudur?' }, { text: 'A) bir   B) iki' }]);
    expect(q.q).toBe('(A ∧ B) nə vaxt doğrudur?');
    expect(q.o).toEqual(['bir', 'iki']);
  });

  it('Word düsturları oxunur, qırmızı düstur düzgün cavab sayılır', async () => {
    const t = (s: string) => `<m:r><m:t>${s}</m:t></m:r>`;
    const frac = `<m:oMath><m:f><m:num>${t('1')}</m:num><m:den>${t('6')}</m:den></m:f></m:oMath>`;
    const matrix = `<m:oMath><m:d><m:e><m:m><m:mr><m:e>${t('1')}</m:e><m:e>${t('2')}</m:e></m:mr></m:m></m:e></m:d></m:oMath>`;
    const redSquare = `<m:oMath><m:sSup><m:e><m:r><w:rPr><w:color w:val="FF0000"/></w:rPr><m:t>x</m:t></m:r></m:e><m:sup>${t('2')}</m:sup></m:sSup></m:oMath>`;
    const p = (s: string, extra = '') => `<w:p><w:r><w:t xml:space="preserve">${s}</w:t></w:r>${extra}</w:p>`;
    const [q] = await importQuiz(buildDocx(p('1. Hansı?') + p('A) ', frac) + p('B) ', matrix) + p('C) ', redSquare)));
    expect(q.o).toEqual(['1/6', '[[1, 2]]', 'x²']);
    expect(q.c).toBe(2);
  });

  it('Word-də Shift+Enter və Tab ilə yazılmış variantlar ayrılır, yalnız qırmızı sətir düzgündür', async () => {
    const r = (s: string, red = false) => `<w:r>${red ? '<w:rPr><w:color w:val="FF0000"/></w:rPr>' : ''}<w:t>${s}</w:t></w:r>`;
    const br = '<w:r><w:br/></w:r>';
    const tab = '<w:r><w:tab/></w:r>';
    const [a, b] = await importQuiz(buildDocx(
      `<w:p>${r('1. Hansı?')}${br}${r('A) bir')}${br}${r('B) iki', true)}${br}${r('C) üç')}</w:p>` +
      `<w:p>${r('2. Neçə?')}</w:p><w:p>${r('A) dörd', true)}${tab}${r('B) beş')}</w:p>`,
    ));
    expect([a.q, a.o, a.c]).toEqual(['Hansı?', ['bir', 'iki', 'üç'], 1]);
    expect(b.o).toEqual(['dörd', 'beş']);
  });
});

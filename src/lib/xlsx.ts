/**
 * Minimal .xlsx oxuyucu və yazıcı (yalnız `jszip` ilə; əlavə Excel kitabxanası tələb olunmur).
 *
 * Oxuyucu: vərəqlərin dəyərlərini (mətn, ədəd, məntiqi) qaytarır. Düsturlar üçün Excel-in yaddaşa yazdığı
 * son nəticə oxunur (openpyxl `data_only=True` ilə eyni). Üslublar, rənglər, birləşdirilmiş xanalar nəzərə alınmır.
 * Yazıcı: başlıq sətri, sütun enləri, dondurulmuş başlıq, filtr və açılan siyahı (data validation) dəstəklənir.
 * XML DOM ilə deyil, sadə tokenləşdirmə ilə işlənir: Node və brauzerdə eyni işləyir, DTD/entity genişlənməsi yoxdur.
 */

export type CellValue = string | number | boolean | null;

export class XlsxError extends Error {
  constructor(message: string) { super(message); this.name = 'XlsxError'; }
}

export interface Sheet {
  name: string;
  /** sətir nömrəsi (1-dən) → sütun nömrəsi (1-dən) → dəyər. Boş xanalar saxlanmır. */
  rows: Map<number, Map<number, CellValue>>;
  maxRow: number;
  maxCol: number;
  cell(row: number, col: number): CellValue;
}
export interface Workbook { sheets: Sheet[]; sheet(name: string): Sheet | undefined }

/** Hədsiz böyük/zərərli fayllardan qorunma. */
export const MAX_XLSX_BYTES = 10 * 1024 * 1024;
const MAX_XML_CHARS = 40_000_000;

// ---------------------------------------------------------------------------
// XML köməkçiləri
// ---------------------------------------------------------------------------
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(s: string): string {
  if (!s.includes('&') && !s.includes('_x')) return s;
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    // OOXML-in escape qaydası: _x000D_ → simvol
    .replace(/_x([0-9a-fA-F]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

function attr(attrs: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? decodeXml(m[1] ?? m[2] ?? '') : undefined;
}

/** `<si>` / `<is>` daxilindəki bütün `<t>` hissələrinin (rich text daxil) birləşməsi; fonetik hissələr atılır. */
function textOf(inner: string): string {
  const clean = inner.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let out = '';
  for (const t of clean.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += decodeXml(t[1] ?? '');
  return out;
}

const colIndex = (letters: string) => {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
};

export const colLetters = (col: number) => {
  let s = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

const joinPath = (base: string, target: string) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = `${base}${target}`.split('/');
  const out: string[] = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
  return out.join('/');
};

// ---------------------------------------------------------------------------
// Oxuma
// ---------------------------------------------------------------------------
function parseSheetXml(xml: string, shared: string[]): { rows: Map<number, Map<number, CellValue>>; maxRow: number; maxCol: number } {
  const rows = new Map<number, Map<number, CellValue>>();
  let maxRow = 0;
  let maxCol = 0;
  let lastRow = 0;
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rAttr = attr(rm[1], 'r');
    const rowNo = rAttr ? parseInt(rAttr, 10) : lastRow + 1;
    lastRow = rowNo;
    if (!rm[2]) continue;
    let lastCol = 0;
    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], 'r');
      const refMatch = ref ? /^([A-Za-z]+)(\d+)$/.exec(ref) : null;
      const col = refMatch ? colIndex(refMatch[1]) : lastCol + 1;
      lastCol = col;
      const inner = cm[2] ?? '';
      const type = attr(cm[1], 't') ?? 'n';
      let value: CellValue = null;
      if (type === 'inlineStr') {
        const is = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inner);
        value = is ? textOf(is[1]) : null;
      } else {
        const v = /<v\b[^>]*?(?:\/>|>([\s\S]*?)<\/v>)/.exec(inner);
        const raw = v?.[1];
        if (raw !== undefined && raw !== '') {
          if (type === 's') value = shared[parseInt(raw, 10)] ?? null;
          else if (type === 'str' || type === 'e') value = decodeXml(raw);
          else if (type === 'b') value = raw.trim() === '1';
          else { const n = Number(raw); value = Number.isFinite(n) ? n : decodeXml(raw); }
        }
      }
      if (value === null || value === '') continue;
      let row = rows.get(rowNo);
      if (!row) { row = new Map(); rows.set(rowNo, row); }
      row.set(col, value);
      if (rowNo > maxRow) maxRow = rowNo;
      if (col > maxCol) maxCol = col;
    }
  }
  return { rows, maxRow, maxCol };
}

/** `.xlsx` faylını oxuyur. Format yanlışdırsa aydın mesajlı `XlsxError` atır. */
export async function readXlsx(input: ArrayBuffer | Uint8Array): Promise<Workbook> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length === 0) throw new XlsxError('Fayl boşdur.');
  if (bytes.length > MAX_XLSX_BYTES) throw new XlsxError('Fayl 10 MB-dan böyükdür.');
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) {
    const isOle = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
    throw new XlsxError(isOle
      ? 'Bu köhnə .xls formatıdır (və ya şifrəli fayldır). Faylı Excel-də «Fərqli yadda saxla → Excel İş Kitabı (.xlsx)» ilə çevirib yenidən yükləyin.'
      : 'Bu fayl .xlsx formatında deyil. Yalnız Excel İş Kitabı (.xlsx) qəbul edilir.');
  }

  const { default: JSZip } = await import('jszip');
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try { zip = await JSZip.loadAsync(bytes); } catch { throw new XlsxError('Fayl zədəlidir və ya Excel faylı deyil.'); }

  const read = async (path: string) => {
    const f = zip.file(path);
    if (!f) return null;
    // Zip bombasından qorunma: açmazdan ƏVVƏL elan edilmiş açılmış ölçü yoxlanılır (sıxılmış fayl 10 MB-dan kiçik ola bilər).
    const declared = (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
    if (typeof declared === 'number' && declared > MAX_XML_CHARS * 2) throw new XlsxError('Faylın daxili məzmunu həddindən artıq böyükdür.');
    const s = await f.async('string');
    if (s.length > MAX_XML_CHARS) throw new XlsxError('Faylın daxili məzmunu həddindən artıq böyükdür.');
    return s;
  };

  const wbXml = await read('xl/workbook.xml');
  if (!wbXml) throw new XlsxError('Bu fayl Excel İş Kitabı kimi tanınmadı (xl/workbook.xml yoxdur).');
  const relsXml = (await read('xl/_rels/workbook.xml.rels')) ?? '';
  const targets = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const id = attr(m[1], 'Id');
    const target = attr(m[1], 'Target');
    if (id && target) targets.set(id, joinPath('xl/', target));
  }
  const sstXml = await read('xl/sharedStrings.xml');
  const shared = sstXml ? [...sstXml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textOf(m[1] ?? '')) : [];

  const sheets: Sheet[] = [];
  let n = 0;
  for (const m of wbXml.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    n += 1;
    const name = attr(m[1], 'name');
    if (!name) continue;
    const rid = attr(m[1], 'r:id') ?? attr(m[1], 'id');
    const path = (rid && targets.get(rid)) || `xl/worksheets/sheet${n}.xml`;
    const xml = await read(path);
    if (xml === null) continue; // diaqram/makro vərəqi
    const parsed = parseSheetXml(xml, shared);
    sheets.push({ name, ...parsed, cell: (r, c) => parsed.rows.get(r)?.get(c) ?? null });
  }
  if (sheets.length === 0) throw new XlsxError('Faylda oxuna bilən vərəq tapılmadı.');
  return { sheets, sheet: (name) => sheets.find((s) => s.name === name) };
}

// ---------------------------------------------------------------------------
// Yazma
// ---------------------------------------------------------------------------
export interface WriteSheet {
  name: string;
  rows: CellValue[][];
  /** Sütun enləri (simvol sayı). */
  widths?: number[];
  /** İlk sətir qalın başlıqdır: dondurulur və filtr qoyulur. */
  header?: boolean;
  /** Mətn sətirlərini sətirə sığdır (təlimat vərəqi üçün). */
  wrap?: boolean;
  /** Açılan siyahılar: `range` məs. "B2:B2000", `list` ≤ 255 simvol. */
  lists?: { range: string; list: string[] }[];
}

const XML_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const esc = (s: string) => s.replace(XML_BAD, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function sheetXml(sheet: WriteSheet, sheetNo: number): string {
  const rowsXml = sheet.rows.map((row, i) => {
    const r = i + 1;
    const cells = row.map((v, j) => {
      if (v === null || v === '') return '';
      const ref = `${colLetters(j + 1)}${r}`;
      const style = sheet.header && r === 1 ? ' s="1"' : sheet.wrap ? ' s="2"' : '';
      if (typeof v === 'number') return `<c r="${ref}"${style}><v>${v}</v></c>`;
      if (typeof v === 'boolean') return `<c r="${ref}"${style} t="b"><v>${v ? 1 : 0}</v></c>`;
      return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return cells ? `<row r="${r}">${cells}</row>` : '';
  }).join('');
  const maxCol = Math.max(1, ...sheet.rows.map((r) => r.length));
  const cols = sheet.widths?.length
    ? `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const view = sheet.header
    ? '<sheetViews><sheetView workbookViewId="0"' + (sheetNo === 1 ? ' tabSelected="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"' + (sheetNo === 1 ? ' tabSelected="1"' : '') + '/></sheetViews>';
  const filter = sheet.header && sheet.rows.length > 1 ? `<autoFilter ref="A1:${colLetters(maxCol)}${sheet.rows.length}"/>` : '';
  const lists = sheet.lists?.length
    ? `<dataValidations count="${sheet.lists.length}">${sheet.lists.map((l) =>
      `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Yanlış dəyər" error="Siyahıdan seçin." sqref="${l.range}"><formula1>"${esc(l.list.join(','))}"</formula1></dataValidation>`).join('')}</dataValidations>` : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + view + '<sheetFormatPr defaultRowHeight="15"/>' + cols + `<sheetData>${rowsXml}</sheetData>` + filter + lists + '</worksheet>';
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFDCE9F7"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** Verilən vərəqlərdən `.xlsx` faylı (bayt massivi) yaradır. */
export async function writeXlsx(sheets: WriteSheet[]): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + '</Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + `<sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', STYLES);
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, i + 1)));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

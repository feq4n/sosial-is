/** AI bəzən qadağaya baxmayaraq HTML cədvəli yazır: onu Markdown cədvəlinə (və ya düz mətnə) çeviririk. */
const TABLE = /<table\b[^>]*>[\s\S]*?(?:<\/table\s*>|$)/gi;
const FENCED_TABLE = /```(?:html)?[ \t]*\n\s*(<table\b[\s\S]*?<\/table\s*>)\s*\n[ \t]*```/gi;

function toMarkdown(table: string): string {
  const rows = table
    .split(/<tr\b[^>]*>/i)
    .map((r) => [...r.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)(?=<\/t[hd]|<t[hd]\b|<\/tr|<\/table|$)/gi)]
      .map((m) => m[1].replace(/<br\s*\/?>/gi, ' · ').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim()))
    .filter((r) => r.length);
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  // Tək sətir və ya tək sütun cədvəl deyil, adi mətndir
  if (rows.length === 1 || width === 1) return `\n\n${rows.map((r) => r.join(' · ')).join('\n')}\n\n`;
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
  return `\n\n${[line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n')}\n\n`;
}

/** Kod blokları və `inline kod` toxunulmaz qalır. */
export const htmlTablesToMarkdown = (text: string) =>
  text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]+`)/).map((part, i) => (i % 2 ? part : part.replace(TABLE, toMarkdown))).join('');

/** Test izahı üçün: kod blokuna salınmış cədvəl də açılır. */
export const unfenceTables = (text: string) => text.replace(FENCED_TABLE, '$1').replace(/HTML[- ]cədvəl/gi, 'Cədvəl');

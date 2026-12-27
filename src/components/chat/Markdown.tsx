import { Fragment, type ReactNode } from 'react';

/**
 * AI cavabları üçün kiçik və TƏHLÜKƏSİZ Markdown renderer-i.
 * dangerouslySetInnerHTML istifadə olunmur: bütün mətn React node-ları kimi çıxır, xam HTML işləmir.
 * Dəstək: başlıqlar, siyahılar (iç-içə yox), kod blokları, sitat, sadə cədvəl, **qalın**, *kursiv*, `kod`, [mətn](http/https/mailto), [n] istinadları.
 */

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\((?:https?:\/\/(?:[^\s()]|\([^\s()]*\))+|mailto:[^\s)]+)\))|(\*[^*\s][^*\n]*\*)|(\[\d{1,2}\](?!\())/g;

function inline(text: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const tok = m[0];
    if (m[1]) {
      out.push(<code key={key++} className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[0.85em] text-ink">{tok.slice(1, -1)}</code>);
    } else if (m[2]) {
      out.push(<strong key={key++} className="font-bold">{depth < 2 ? inline(tok.slice(2, -2), depth + 1) : tok.slice(2, -2)}</strong>);
    } else if (m[3]) {
      const close = tok.indexOf('](');
      const label = tok.slice(1, close);
      const href = tok.slice(close + 2, -1);
      out.push(<a key={key++} href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-brand underline underline-offset-2">{label}</a>);
    } else if (m[4]) {
      out.push(<em key={key++}>{depth < 2 ? inline(tok.slice(1, -1), depth + 1) : tok.slice(1, -1)}</em>);
    } else if (m[5]) {
      out.push(<span key={key++} className="mx-0.5 rounded bg-brand-soft px-1 text-[0.75em] font-bold text-brand align-baseline">{tok}</span>);
    }
    last = i + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const lines = (s: string) => s.split('\n').map((l, i, a) => <Fragment key={i}>{inline(l)}{i < a.length - 1 && <br />}</Fragment>);

const FENCE = /^\s*```\s*([\w+#.-]*)\s*$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const UL = /^\s*[-*+•]\s+(.*)$/;
const OL = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

// Model bəzən Markdown əvəzinə HTML cədvəl yazır: yalnız mətn çıxarılır, HTML icra olunmur.
const HTML_TABLE = /^\s*<table[\s>]/i;
const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const cellText = (s: string) => s
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/?(?:strong|b)>/gi, '**')
  .replace(/<\/?(?:em|i|p|span|code|ul|ol)(?:\s[^<>]*)?>/gi, '')
  .replace(/<li(?:\s[^<>]*)?>/gi, '\n• ')
  .replace(/<\/li>/gi, '')
  .replace(/&(?:lt|gt|amp|quot|#39|nbsp);/g, (e) => ENTITIES[e])
  .trim();

/** Sətirdən başlayan HTML cədvəli oxuyur; cavab yarımçıq kəsilibsə, olan hissəni qaytarır. */
function htmlTable(src: string[], start: number) {
  if (!HTML_TABLE.test(src[start])) return null;
  let end = start;
  while (end < src.length - 1 && !/<\/table>/i.test(src[end])) end++;
  const block = src.slice(start, end + 1).join('\n');
  const close = block.search(/<\/table>/i);
  const body = close < 0 ? block : block.slice(0, close);
  const rows = body.split(/<tr(?:\s[^<>]*)?>/i).slice(1)
    .map((row) => row.split(/<t[hd](?:\s[^<>]*)?>/i).slice(1)
      .map((c) => cellText(c.replace(/<\/(?:t[hd]|tr|thead|tbody)>|<(?:\/)?(?:thead|tbody)>/gi, ''))))
    .filter((r) => r.length);
  if (!rows.length) return null;
  return { rows, end, rest: close < 0 ? '' : block.slice(close + '</table>'.length).trim(), header: /<th[\s>]/i.test(body.split(/<\/tr>/i)[0]) };
}

function table(key: number, head: string[] | null, rows: string[][]) {
  const width = Math.max(head?.length ?? 0, ...rows.map((r) => r.length));
  const cols = Array.from({ length: width }, (_, j) => j);
  return (
    <div key={key} className="my-2 overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-[0.85rem]">
        {head && <thead className="bg-surface-2"><tr>{cols.map((j) => <th key={j} className="px-2.5 py-1.5 font-bold">{inline(head[j] ?? '')}</th>)}</tr></thead>}
        <tbody>{rows.map((r, ri) => <tr key={ri} className="border-t border-line">{cols.map((j) => <td key={j} className="px-2.5 py-1.5 align-top">{lines(r[j] ?? '')}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

// Model bəzən düsturu LaTeX ilə yazır: ayrıca kitabxana olmadan oxunaqlı mətnə çevrilir.
const SYMBOLS: Record<string, string> = {
  div: '÷', times: '×', cdot: '·', pm: '±', approx: '≈', neq: '≠', leq: '≤', le: '≤', geq: '≥', ge: '≥',
  rightarrow: '→', to: '→', Rightarrow: '⇒', infty: '∞', pi: 'π', alpha: 'α', beta: 'β', Delta: 'Δ', sum: '∑',
};
const group = (s: string) => (/^[\w.,]+$/.test(s) ? s : `(${s})`);

function mathText(tex: string): string {
  let s = tex;
  let before = '';
  while (s !== before) {
    before = s;
    s = s
      .replace(/\\(?:text|mathrm|mathbf|textbf|operatorname|boxed)\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => `${group(a.trim())} / ${group(b.trim())}`)
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
      .replace(/\^\{([^{}]*)\}/g, (_, a: string) => `^${group(a)}`)
      .replace(/_\{([^{}]*)\}/g, (_, a: string) => `_${group(a)}`);
  }
  return s
    .replace(/\\([A-Za-z]+)/g, (m, name: string) => SYMBOLS[name] ?? (name === 'left' || name === 'right' || name === 'quad' ? ' ' : m))
    .replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³')
    .replace(/\\([%$#&_{}])/g, '$1')
    .replace(/\\[\\,;:! ]/g, ' ')
    .replace(/\*/g, '×')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Kod bloklarına toxunmadan \[ \], \( \) və $$ $$ düsturlarını sadə mətnə çevirir. */
const plainMath = (text: string) => text
  .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
  .map((part, i) => (i % 2 ? part : part.replace(/\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$\$([\s\S]+?)\$\$/g, (_, a?: string, b?: string, c?: string) => mathText(a ?? b ?? c ?? ''))))
  .join('');

export function Markdown({ text, className }: { text: string; className?: string }) {
  const src = plainMath(text.replace(/\r\n?/g, '\n')).split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;

  while (i < src.length) {
    const line = src[i];
    if (!line.trim()) { i++; continue; }

    const fence = line.match(FENCE);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < src.length && !FENCE.test(src[i])) code.push(src[i++]);
      i++; // bağlanış çəpəri (olmaya da bilər)
      blocks.push(
        <pre key={k++} className="my-2 overflow-x-auto rounded-xl border border-line bg-surface-2 p-3 text-[0.82rem] leading-relaxed" tabIndex={0} aria-label={fence[1] ? `${fence[1]} kod bloku` : 'Kod bloku'}>
          <code className="font-mono">{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    const html = htmlTable(src, i);
    if (html) {
      const [first, ...others] = html.rows;
      blocks.push(table(k++, html.header ? first : null, html.header ? others : html.rows));
      if (html.rest) src[html.end] = html.rest;
      i = html.rest ? html.end : html.end + 1;
      continue;
    }

    const h = line.match(HEADING);
    if (h) {
      blocks.push(<p key={k++} role="heading" aria-level={h[1].length <= 2 ? 3 : 4} className="mb-1 mt-3 font-display text-[0.98rem] font-bold first:mt-0">{inline(h[2])}</p>);
      i++;
      continue;
    }

    if (line.includes('|') && i + 1 < src.length && TABLE_SEP.test(src[i + 1]) && src[i + 1].includes('-')) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < src.length && src[i].includes('|') && src[i].trim()) rows.push(cells(src[i++]));
      blocks.push(table(k++, head, rows));
      continue;
    }

    if (UL.test(line) || OL.test(line)) {
      const ordered = OL.test(line);
      const items: string[] = [];
      const re = ordered ? OL : UL;
      // Siyahı araya girən mətnlə bölünəndə nömrə 1-dən yenidən başlamasın
      const start = ordered ? Number((line.match(OL) as RegExpMatchArray)[1]) : undefined;
      while (i < src.length && re.test(src[i])) {
        const m = src[i].match(re) as RegExpMatchArray;
        items.push(ordered ? m[2] : m[1]);
        i++;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(
        <List key={k++} start={start} className={ordered ? 'my-2 list-decimal space-y-1 pl-5' : 'my-2 list-disc space-y-1 pl-5'}>
          {items.map((it, j) => <li key={j} className="pl-0.5">{inline(it)}</li>)}
        </List>,
      );
      continue;
    }

    if (QUOTE.test(line)) {
      const q: string[] = [];
      while (i < src.length && QUOTE.test(src[i])) q.push((src[i++].match(QUOTE) as RegExpMatchArray)[1]);
      blocks.push(<blockquote key={k++} className="my-2 border-l-4 border-brand/40 pl-3 text-muted">{lines(q.join('\n'))}</blockquote>);
      continue;
    }

    const para: string[] = [];
    while (i < src.length && src[i].trim() && !FENCE.test(src[i]) && !HEADING.test(src[i]) && !UL.test(src[i]) && !OL.test(src[i]) && !QUOTE.test(src[i]) && !htmlTable(src, i)) para.push(src[i++]);
    blocks.push(<p key={k++} className="my-2 first:mt-0 last:mb-0">{lines(para.join('\n'))}</p>);
  }

  return <div className={className}>{blocks}</div>;
}

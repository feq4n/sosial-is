import type { ReactNode } from 'react';

const ROWS = String.raw`\[[^[\]]*\](?:\s*,\s*\[[^[\]]*\])*`;
const TOKEN = new RegExp(String.raw`(\|\s*\[\s*${ROWS}\s*\]\s*\||\|${ROWS}\||\[\s*${ROWS}\s*\]|\{[^{}]*[=<>≤≥][^{}]*;[^{}]*\})`, 'g');
const FN = 'arcsin|arccos|arctg|sin|cos|ctg|tg|log|ln|lg';
const SCRIPT = new RegExp(String.raw`(?:(?<=(?<![\p{L}\p{N}_])[\p{L}\p{N}]|[)\]⁰-₟ⁿ∫∑∏Σ]|\]\s*\||[_^][\p{L}\p{N}]{1,3}|(?<!\p{L})(?:lim|${FN}))|(?<=\p{N})(?=\^))([_^](?:\([^()]*\)|\{[^{}]*\}|[-−](?:\p{N}+|\p{L})|\p{N}+|\p{L}[\p{L}\p{N}]*))`, 'gu');
const BRACE = String.raw`\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}`;
const SPECIAL = new RegExp(String.raw`\\d?frac\s*(${BRACE})\s*(${BRACE})|\\sqrt\s*(${BRACE})|(?:(?<!\p{L})sqrt(?=\()|√)(${String.raw`\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`}|\p{N}+(?:[.,]\p{N}+)?|\p{L}(?!\p{L}))`, 'gu');
const DOLLARS = /\$(?=[^$]*[\\^_=])[^$\s](?:[^$]*[^$\s])?\$/g;
const SYMBOLS: Record<string, string> = { '<=': '≤', '>=': '≥', '\\le': '≤', '\\leq': '≤', '\\ge': '≥', '\\geq': '≥', '\\ne': '≠', '\\neq': '≠', '\\cdot': '·', '\\times': '×', '\\pm': '±', '\\infty': '∞', '\\to': '→', '\\pi': 'π', '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\Delta': 'Δ', '\\int': '∫', '\\sum': '∑', '\\lim': 'lim', '\\sin': 'sin', '\\cos': 'cos', '\\ln': 'ln', '\\log': 'log' };
const display = (s: string) => s.replace(/<=(?![=>])|>=(?!=)|\\[A-Za-z]+/g, (found) => SYMBOLS[found] ?? found);
const PAREN = String.raw`\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
const POWER = String.raw`(?:[²³¹⁰⁴-⁹ⁿ]+|\^(?:\([^()]*\)|[-−]?[\p{L}\p{N}]+))`;
const SIMPLE = String.raw`√\d+|\d*(?:π|\p{Ll}(?:_[\p{L}\p{N}])?)|\d+(?:[.,]\d+)?`;
const OPERAND = String.raw`(?:(?:${FN})(?:[_^]\p{N}+)?(?:\s*${PAREN}|\s+(?:${SIMPLE})(?![\p{L}\p{N}]))|\\sqrt\s*${BRACE}|√?${PAREN}|d[²³]?[xyzt](?!\p{L})|${SIMPLE})${POWER}?!?`;
const FRACTION = new RegExp(String.raw`(?<![\p{L}\p{N}_^/\\.√)\]²³ⁿ]|\p{N},)(${OPERAND})\s*/\s*(${OPERAND})(?![\p{L}\p{N}_^/(²³]|[.,]\p{N})`, 'gu');
const LINK = /(?:[a-z][\w+.-]*:\/\/|www\.)\S+|\S+\.[a-z]{2,}\/\S*/gi;

const powered = (s: string) => /[²³⁴-⁹ⁿ^√π]|\\sqrt/.test(s);
const expression = (s: string) => s.startsWith('(') && /[\p{L}\p{N})!]\s*[+\-−*·×÷]\s*[\p{L}\p{N}(√]/u.test(s) && !/\p{L}{2}/u.test(s.replace(new RegExp(`${FN}|π`, 'g'), ' '));
const variable = (s: string) => /^\d*[xyz]$/.test(s);
const numeric = (s: string) => /^\d+(?:[.,]\d+)?$/.test(s);
const call = (s: string) => new RegExp(String.raw`^(?:${FN})[\s(_^]`).test(s);
const differential = (s: string) => /^d[²³]?[xyzt][²³]?$/.test(s);
const stacked = (a: string, b: string) =>
  [a, b].some((s) => powered(s) || expression(s) || call(s)) || (differential(a) && differential(b)) || (variable(a) && (variable(b) || numeric(b))) || (numeric(a) && variable(b));

type Range = [number, number];

function render(text: string, term: string) {
  const hits: Range[] = [];
  const needle = term.trim().toLocaleLowerCase('az');
  if (needle) {
    const hay = text.toLocaleLowerCase('az');
    for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + needle.length)) hits.push([at, at + needle.length]);
  }
  const links = Array.from(text.matchAll(LINK), (m): Range => [m.index, m.index + m[0].length]);

  const hidden = new Set<number>();
  for (const m of text.matchAll(DOLLARS)) hidden.add(m.index).add(m.index + m[0].length - 1);
  const cut = (from: number, to: number) => {
    let out = '';
    for (let i = from; i < to; i++) if (!hidden.has(i)) out += text[i];
    return display(out);
  };

  const indexed = Array.from(text.matchAll(/[_^](?:\([^()]*\)|\{[^{}]*\})/g), (m): Range => [m.index, m.index + m[0].length]);

  const plain = (from: number, to: number): ReactNode => {
    const out: ReactNode[] = [];
    let done = from;
    for (const [start, end] of hits) {
      const a = Math.max(start, done);
      const b = Math.min(end, to);
      if (a >= b) continue;
      if (a > done) out.push(cut(done, a));
      out.push(<mark key={a}>{cut(a, b)}</mark>);
      done = b;
    }
    if (!out.length) return cut(from, to);
    if (done < to) out.push(cut(done, to));
    return out;
  };

  const scripts = (from: number, to: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let done = from;
    SCRIPT.lastIndex = from;
    for (const m of text.slice(0, to).matchAll(SCRIPT)) {
      const at = m.index;
      const end = at + m[0].length;
      const wrapped = m[0][1] === '(' || m[0][1] === '{';
      const body = wrapped ? layout(at + 2, end - 1) : plain(at + 1, end);
      if (at > done) out.push(<span key={done}>{plain(done, at)}</span>);
      out.push(m[0][0] === '_' ? <sub key={at}>{body}</sub> : <sup key={at} className={/[\]|]\s*$/.test(text.slice(0, at)) ? 'top-0 align-top' : undefined}>{body}</sup>);
      done = end;
    }
    if (done < to) out.push(<span key={done}>{plain(done, to)}</span>);
    return out;
  };

  const side = (from: number, to: number) => (/^\(.*\)$/s.test(text.slice(from, to)) ? layout(from + 1, to - 1) : layout(from, to));

  const fraction = (key: number, top: ReactNode, bottom: ReactNode) => (
    <span key={`f${key}`} data-frac className="mx-0.5 inline-flex max-w-full flex-col items-center text-center align-middle leading-tight">
      <span className="px-1">{top}</span>
      <span className="sr-only">/</span>
      <span className="self-stretch border-t border-current px-1">{bottom}</span>
    </span>
  );

  const root = (key: number, body: ReactNode) => (
    <span key={`r${key}`} data-root className="inline-flex max-w-full items-stretch align-middle">
      <span>√</span>
      <span className="border-t border-current px-0.5 pt-1">{body}</span>
    </span>
  );

  const next = (pattern: RegExp, from: number, to: number) => {
    const search = new RegExp(pattern);
    search.lastIndex = from;
    return search.exec(text.slice(0, to));
  };

  const ratio = (from: number, to: number) => {
    let found = next(FRACTION, from, to);
    while (found) {
      const [all, top = '', bottom = ''] = found;
      const at = found.index;
      const end = at + all.length;
      if (stacked(top, bottom) && !links.some(([a, b]) => at < b && end > a) && !indexed.some(([a, b]) => a < at && end < b)) return { at, end, top, bottom };
      found = next(FRACTION, end, to);
    }
    return null;
  };

  const layout = (from: number, to: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let done = from;
    for (;;) {
      const frac = ratio(done, to);
      const special = next(SPECIAL, done, to);
      if (special && (!frac || special.index < frac.at)) {
        const at = special.index;
        const end = at + special[0].length;
        const [all, top, bottom, latex, radicand] = special;
        out.push(...scripts(done, at));
        if (top && bottom) {
          const first = at + all.indexOf('{');
          out.push(fraction(at, layout(first + 1, first + top.length - 1), layout(end - bottom.length + 1, end - 1)));
        } else if (latex) out.push(root(at, layout(end - latex.length + 1, end - 1)));
        else out.push(root(at, side(end - radicand!.length, end)));
        done = end;
      } else if (frac) {
        out.push(...scripts(done, frac.at));
        out.push(fraction(frac.at, side(frac.at, frac.at + frac.top.length), side(frac.end - frac.bottom.length, frac.end)));
        done = frac.end;
      } else break;
    }
    out.push(...scripts(done, to));
    return out;
  };

  const cells = (from: number, to: number, separator: string | RegExp): Range[] => {
    let at = from;
    return text.slice(from, to).split(separator).map((piece): Range => {
      const start = at + piece.length - piece.trimStart().length;
      at += piece.length + 1;
      return [start, start + piece.trim().length];
    });
  };

  const grid = (token: string, from: number): ReactNode => {
    const system = token.startsWith('{');
    const det = token.startsWith('|');
    const rows = system
      ? cells(from + 1, from + token.length - 1, ';').map((r) => [r])
      : Array.from(token.matchAll(/\[([^[\]]*)\]/g), (m) => cells(from + m.index + 1, from + m.index + m[0].length - 1, ','));
    if (rows.some((r) => r.length !== rows[0]!.length)) return <span key={from}>{plain(from, from + token.length)}</span>;
    const edge = 'pointer-events-none absolute inset-y-0 w-1.5 border-current';
    const sides = system ? 'border-l-2 rounded-l-lg' : det ? 'border-l-2' : 'border-y-2 border-l-2';
    return (
      <span key={from} className="mx-1 my-1 inline-block max-w-full overflow-x-auto whitespace-nowrap align-middle tabular-nums">
        <span className="relative inline-block px-2.5 py-0.5">
          <span aria-hidden className={`${edge} left-0 ${sides}`} />
          <span className={`inline-grid items-center gap-x-4 gap-y-1 ${system ? 'text-left' : 'text-center'}`} style={{ gridTemplateColumns: `repeat(${rows[0]!.length}, auto)` }}>
            {rows.flat().map(([a, b], i) => <span key={i}>{layout(a, b)}</span>)}
          </span>
          {!system && <span aria-hidden className={`${edge} right-0 ${det ? 'border-r-2' : 'border-y-2 border-r-2'}`} />}
        </span>
      </span>
    );
  };

  const out: ReactNode[] = [];
  let done = 0;
  for (const m of text.matchAll(TOKEN)) {
    out.push(...layout(done, m.index), grid(m[0], m.index));
    done = m.index + m[0].length;
  }
  out.push(...layout(done, text.length));
  return out;
}

export default function MathText({ text, mark = '' }: { text: string; mark?: string }) {
  return <>{render(text, mark)}</>;
}

import type { ReactNode } from 'react';

const ROWS = String.raw`\[[^[\]]*\](?:\s*,\s*\[[^[\]]*\])*`;
const TOKEN = new RegExp(String.raw`(\|\s*\[\s*${ROWS}\s*\]\s*\||\|${ROWS}\||\[\s*${ROWS}\s*\]|\{[^{}]*[=<>≤≥][^{}]*;[^{}]*\})`);
const SCRIPT = /(?<=(?<![\p{L}\p{N}_])[\p{L}\p{N}]|[)\]⁰-₟ⁿ]|[_^][\p{L}\p{N}]{1,3})([_^](?:\([^()]*\)|[\p{L}\p{N}]+))/u;

function scripts(text: string): ReactNode {
  const parts = text.split(SCRIPT);
  if (parts.length === 1) return text;
  return parts.map((part, i) => {
    if (i % 2 === 0) return part;
    const body = part.slice(1).replace(/^\((.*)\)$/, '$1');
    return part[0] === '_' ? <sub key={i}>{body}</sub> : <sup key={i}>{body}</sup>;
  });
}

function Grid({ token }: { token: string }) {
  const system = token.startsWith('{');
  const det = token.startsWith('|');
  const rows = system
    ? token.slice(1, -1).split(';').map((r) => [r.trim()])
    : Array.from(token.matchAll(/\[([^[\]]*)\]/g), (m) => m[1]!.trim().split(/\s*,\s*/));
  if (rows.some((r) => r.length !== rows[0]!.length)) return token;
  const edge = 'pointer-events-none absolute inset-y-0 w-1.5 border-current';
  const sides = system ? 'border-l-2 rounded-l-lg' : det ? 'border-l-2' : 'border-y-2 border-l-2';
  return (
    <span className="relative mx-1 my-1 inline-block whitespace-nowrap px-2.5 py-0.5 align-middle tabular-nums">
      <span aria-hidden className={`${edge} left-0 ${sides}`} />
      <span className={`inline-grid gap-x-4 gap-y-1 ${system ? 'text-left' : 'text-center'}`} style={{ gridTemplateColumns: `repeat(${rows[0]!.length}, auto)` }}>
        {rows.flat().map((cell, i) => <span key={i}>{scripts(cell)}</span>)}
      </span>
      {!system && <span aria-hidden className={`${edge} right-0 ${det ? 'border-r-2' : 'border-y-2 border-r-2'}`} />}
    </span>
  );
}

export default function MathText({ text }: { text: string }) {
  return text.split(TOKEN).map((part, i) => (i % 2 ? <Grid key={i} token={part} /> : <span key={i}>{scripts(part)}</span>));
}

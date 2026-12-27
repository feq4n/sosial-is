import { letterOf, type Question } from '@/lib/quiz';

/** Testi çap pəncərəsində açır (oradan PDF kimi saxlamaq olur). Mətn yalnız textContent ilə yazılır. */
export function printQuiz(title: string, list: Question[], answers: boolean): void {
  const w = window.open('', '_blank');
  if (!w) return;
  const add = (tag: string, text: string) => { const el = w.document.createElement(tag); el.textContent = text; w.document.body.append(el); };
  w.document.title = title;
  add('h1', title);
  list.forEach((x, i) => {
    add('h4', `${i + 1}. ${x.q}`);
    x.o.forEach((o, n) => add('div', `${letterOf(n)}) ${o}${answers && n === x.c ? '  ✓' : ''}`));
  });
  w.print();
}

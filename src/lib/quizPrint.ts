import { createElement as h } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import MathText from '@/components/MathText';
import { letterOf, type Question } from '@/lib/quiz';

function copyStyles(target: Document): Promise<unknown> {
  const loading: Promise<void>[] = [];
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    const copy = target.importNode(node, true) as HTMLElement;
    if (node instanceof HTMLLinkElement) {
      copy.setAttribute('href', node.href);
      loading.push(new Promise((done) => {
        copy.addEventListener('load', () => done());
        copy.addEventListener('error', () => done());
      }));
    }
    target.head.append(copy);
  });
  return Promise.race([
    Promise.all(loading).then(() => target.fonts?.ready),
    new Promise((done) => setTimeout(done, 3000)),
  ]);
}

export function printQuiz(title: string, list: Question[], answers: boolean): void {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.title = title;
  const ready = copyStyles(w.document);
  const host = w.document.createElement('div');
  w.document.body.append(host);
  const math = (text: string) => h(MathText, { text });
  flushSync(() => createRoot(host).render(
    h('main', { className: 'p-6' },
      h('h1', { className: 'mb-4 text-2xl font-bold' }, title),
      list.map((x, i) => h('section', { key: i, className: 'mb-4 break-inside-avoid' },
        h('h4', { className: 'mb-1 font-bold' }, `${i + 1}. `, math(x.q)),
        x.o.map((o, n) => h('div', { key: n, className: 'whitespace-pre-line' }, `${letterOf(n)}) `, math(o), answers && n === x.c ? '  ✓' : '')),
      )),
    ),
  ));
  void ready.then(() => w.print());
}

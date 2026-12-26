import { useState } from 'react';
import { Button } from '@/components/ui';
import { MAX_MESSAGE_CHARS, sendChat } from '@/lib/chat';
import type { Question } from '@/lib/quiz';

const ASK = {
  explain: ['AI izah etsin', 'Düzgün cavabın səbəbini və mövzunu sadə dildə qısa izah et.'],
  similar: ['Oxşar suallar', 'Bu mövzuda 3 oxşar test sualı yarat, hər birinin düzgün cavabını göstər.'],
} as const;

export function QuizTutor({ question: x }: { question: Question }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async (kind: keyof typeof ASK) => {
    setBusy(true);
    // Tapşırıq və düzgün cavab əvvəldə durur: uzun variantlar kəsilsə də itmir
    const content = `Bu, saytın test bankından dərs sualıdır. Fənnindən asılı olmayaraq cavab ver.\n${ASK[kind][1]}\nTest bankındakı düzgün cavab dəqiqdir, ona zidd getmə.\nSual: ${x.q}\nDüzgün cavab: ${x.o[x.c]}\nVariantlar: ${x.o.join(' | ')}`;
    try { setReply((await sendChat([{ role: 'user', content: content.slice(0, MAX_MESSAGE_CHARS) }])).reply.replace(/\*\*/g, '')); }
    catch (e) { setReply(e instanceof Error ? e.message : 'AI cavab vermədi.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {(['explain', 'similar'] as const).map((k) => <Button key={k} variant="secondary" disabled={busy} onClick={() => void ask(k)}>{ASK[k][0]}</Button>)}
      </div>
      <div aria-live="polite">
        {busy && <p className="text-sm text-muted">AI yazır…</p>}
        {!busy && reply && <p className="whitespace-pre-wrap rounded-xl border border-line p-3 text-sm">{reply}<span className="mt-2 block text-muted">AI səhv edə bilər.</span></p>}
      </div>
    </div>
  );
}

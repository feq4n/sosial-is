import { useState } from 'react';
import { Markdown } from '@/components/chat/Markdown';
import { Button } from '@/components/ui';
import { unfenceTables } from '@/lib/aiText';
import { MAX_MESSAGE_CHARS, sendChat } from '@/lib/chat';
import type { Question } from '@/lib/quiz';

const ASK = {
  explain: ['AI izah etsin', 'Düzgün cavabın səbəbini və mövzunu sadə dildə qısa izah et.'],
  similar: ['Oxşar suallar', 'Bu mövzuda 3 oxşar test sualı yarat. Hər sualı ayrıca başlıqla ver, variantları hərflərlə (A, B, C, D) ayrı sətirlərdə siyahı kimi yaz, altında düzgün cavabı göstər.'],
} as const;

export function QuizTutor({ question: x }: { question: Question }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ask = async (kind: keyof typeof ASK) => {
    setBusy(true);
    setError('');
    // Tapşırıq və düzgün cavab əvvəldə durur: uzun variantlar kəsilsə də itmir
    const content = `Bu, saytın test bankından dərs sualıdır. Fənnindən asılı olmayaraq cavab ver. Telefon ekranı üçün qısa yaz: cədvəl və HTML teqi işlətmə.\n${ASK[kind][1]}\nTest bankındakı düzgün cavab dəqiqdir, ona zidd getmə.\nSual: ${x.q}\nDüzgün cavab: ${x.o[x.c]}\nVariantlar: ${x.o.join(' | ')}`;
    try {
      const { reply: full, sources } = await sendChat([{ role: 'user', content: content.slice(0, MAX_MESSAGE_CHARS) }]);
      // Burada mənbə siyahısı göstərilmir: boşda qalan [1] istinadlarını silirik
      const raw = full.replace(/ \[(\d{1,2})\]/g, (m, n) => (sources.some((s) => s.n === Number(n)) ? '' : m));
      // Sualın özü HTML haqqındadırsa, kod nümunəsinə toxunmuruq
      const isHtml = /html|teq|<[a-z]/i.test([x.q, ...x.o].join(' '));
      setReply(isHtml ? raw : unfenceTables(raw).replace(/<br\s*\/?>/gi, ' · '));
    }
    catch (e) { setError(e instanceof Error ? e.message : 'AI cavab vermədi.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {(['explain', 'similar'] as const).map((k) => <Button key={k} variant="secondary" disabled={busy} onClick={() => void ask(k)}>{ASK[k][0]}</Button>)}
      </div>
      <div aria-live="polite">
        {busy && <p className="text-sm text-muted">AI yazır…</p>}
        {!busy && error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {!busy && !error && reply && (
          <div className="min-w-0 break-words rounded-xl border border-line p-3 text-sm">
            <Markdown text={reply} />
            <p className="mt-2 text-muted">AI səhv edə bilər.</p>
          </div>
        )}
      </div>
    </div>
  );
}

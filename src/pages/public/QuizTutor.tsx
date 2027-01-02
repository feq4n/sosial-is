import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Markdown } from '@/components/chat/Markdown';
import { Button } from '@/components/ui';
import { readCache, writeCache } from '@/lib/offline';
import { isBuiltinQuestion } from '@/lib/builtinBank';
import { sendQuizHelp } from '@/lib/chat';
import { qkey, type Question } from '@/lib/quiz';

const ASK = { explain: 'AI izah etsin', similar: 'Oxşar suallar' } as const;

export function QuizTutor({ question: x }: { question: Question }) {
  const { token } = useParams();
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async (kind: keyof typeof ASK) => {
    setBusy(true);
    setReply('');
    const cacheKey = `ai:${qkey(x)}:${x.o[x.c]}`;
    const saved = kind === 'explain' && !navigator.onLine ? readCache<string>(cacheKey) : undefined;
    if (saved) { setReply(saved); setBusy(false); return; }
    try {
      const clean = (t: string) => t.replace(/<br\s*\/?>/gi, ' · ');
      const send = () => sendQuizHelp({ kind, id: qkey(x), guest: token }, (t) => setReply(clean(t)));
      // Xidmət məşğuldursa, istifadəçini narahat etmədən bir dəfə də yoxlayırıq
      const result = await send().catch(async (e: unknown) => {
        if ((e as { code?: string } | null)?.code !== 'busy') throw e;
        await new Promise((r) => setTimeout(r, 4000));
        return send();
      });
      const answer = clean(result.reply);
      if (kind === 'explain') writeCache(cacheKey, answer);
      setReply(answer);
    }
    catch (e) { setReply(e instanceof Error ? e.message : 'AI cavab vermədi.'); }
    finally { setBusy(false); }
  };
  // AI sualı serverdəki bankdan tapır, daxili fəndə isə o yoxdur
  if (isBuiltinQuestion(qkey(x))) return null;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {(['explain', 'similar'] as const).map((k) => <Button key={k} variant="secondary" disabled={busy} onClick={() => void ask(k)}>{ASK[k]}</Button>)}
      </div>
      <div aria-live="polite">
        {busy && !reply && <p className="text-sm text-muted">AI yazır…</p>}
        {reply && (
          <div className="min-w-0 break-words rounded-xl border border-line p-3 text-sm">
            <Markdown text={reply} />
            <p className="mt-2 text-muted">AI səhv edə bilər.</p>
          </div>
        )}
      </div>
    </div>
  );
}

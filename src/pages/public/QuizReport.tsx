import { useState } from 'react';
import { Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { isBuiltinQuestion } from '@/lib/builtinBank';
import { supabase } from '@/lib/supabase';

export function QuizReport({ id, question }: { id: string; question: string }) {
  const [state, setState] = useState('');
  const { user } = useAuth();
  const send = async () => {
    const note = window.prompt('Səhv nədədir? (istəyə bağlı)');
    if (note === null) return;
    const { error } = await supabase.from('quiz_reports').insert({ question_id: id.slice(0, 500), question: question.slice(0, 1000), note: note.slice(0, 300) });
    setState(!error || error.code === '23505' ? 'Bildiriş göndərildi.' : 'Göndərilmədi, internet olanda yenidən yoxlayın.');
  };
  if (!user || isBuiltinQuestion(id)) return null;
  return state ? <p role="status" className="text-sm text-muted">{state}</p> : <Button variant="secondary" onClick={() => void send()}>Sualda səhv var</Button>;
}

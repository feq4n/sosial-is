import { useEffect, useState } from 'react';
import { Card } from '@/components/ui';
import { withCache } from '@/lib/offline';
import { getMyExams, type ExamItem } from '@/services/exams';
import { normalize } from '@/utils/format';

const daysTo = (date: string) => Math.round((new Date(`${date}T00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5);

/** İmtahan tarixi saytın imtahan cədvəlindən gəlir; tələbə heç nə yazmır. */
export function ExamCountdown({ userId, title, rest }: { userId: string; title: string; rest: number }) {
  const [items, setItems] = useState<ExamItem[]>([]);
  useEffect(() => {
    let live = true;
    withCache(`exams:${userId}`, getMyExams).then((r) => { if (live) setItems(r.items); }, () => {});
    return () => { live = false; };
  }, [userId]);
  const coming = items.filter((i) => i.date && daysTo(i.date) >= 0).sort((a, b) => a.date!.localeCompare(b.date!));
  const bank = normalize(title);
  // Bankın adı fənnin adı ilə uyğun gəlirsə, həmin imtahan; yoxsa ən yaxını
  const own = coming.find((i) => { const s = normalize(i.subject); return !!s && !!bank && (bank.includes(s) || s.includes(bank)); });
  const exam = own ?? coming[0];
  if (!exam) return null;
  const days = daysTo(exam.date!);
  return (
    <Card className="mb-3 grid gap-1 p-4 text-sm">
      <p className="font-black">{own ? 'İmtahan' : 'Ən yaxın imtahan'}: {exam.subject}</p>
      <p>{exam.date!.split('-').reverse().join('.')}{exam.start ? `, ${exam.start.slice(0, 5)}` : ''} · {days === 0 ? 'bu gün' : `${days} gün qalıb`}</p>
      {own && rest > 0 && <p>Öyrənilməyən {rest} sual var, gündə təxminən {Math.ceil(rest / Math.max(1, days))} sual edin.</p>}
    </Card>
  );
}

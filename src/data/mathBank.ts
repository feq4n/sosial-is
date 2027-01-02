import { BUILTIN_BANK_ID } from '@/lib/builtinBank';
import { isNetworkError } from '@/lib/offline';
import type { Question } from '@/lib/quiz';
import type { Bank } from '@/services/quiz';
import questions from './riyaziyyat.json';

export const MATH_BANK: Bank = { id: BUILTIN_BANK_ID, title: 'Riyaziyyat', questions: questions as Question[] };

/** Riyaziyyatı serverdən gələn fənlərin sonuna əlavə edir. İnternet yoxdursa, yalnız o açılır. */
export const withMath = (load: () => Promise<Bank[]>) => () =>
  load().then(
    (banks) => [...banks, MATH_BANK],
    (e: unknown) => { if (isNetworkError(e)) return [MATH_BANK]; throw e; },
  );

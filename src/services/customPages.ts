import { isConfigured, supabase } from '@/lib/supabase';
import type { CustomPage } from '@/types';
import { makeResource } from './content';
import { fromRow, unwrap } from './db';

const bySort = (a: CustomPage, b: CustomPage) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt);

export const customPagesApi = makeResource<CustomPage>('custom_pages', [], [], bySort, { column: 'active', value: true });

/** Ünvandakı slug-ın səhifəsi (yalnız aktiv). Baza qoşulmayıbsa və ya tapılmayıbsa null. */
export async function getCustomPageBySlug(slug: string): Promise<CustomPage | null> {
  if (!isConfigured || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  const row = unwrap(await supabase.from('custom_pages').select('*').eq('slug', slug).eq('active', true).maybeSingle());
  return row ? fromRow<CustomPage>(row as Record<string, unknown>, ['createdAt']) : null;
}

/** Slug-ın sistem marşrutları ilə toqquşmaması üçün qadağan olunmuş adlar. */
export const RESERVED_SLUGS = ['admin', 'dashboard', 'login', 'register', 'forgot-password', 'reset-password', 'f', 'api', 'p'];

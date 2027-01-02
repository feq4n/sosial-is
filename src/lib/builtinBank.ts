/** Sistemin öz içindəki fənn: Supabase-də saxlanmır, serverə sorğu göndərmir. */
export const BUILTIN_BANK_ID = 'builtin-riyaziyyat';
export const isBuiltinQuestion = (id: string) => id.startsWith('riy-');

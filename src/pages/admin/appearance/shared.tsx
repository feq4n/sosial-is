import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui';
import { normalizeHex } from '@/lib/color';
import { toLocalInput } from '@/utils/format';
import type { SiteConfig } from '@/lib/siteConfig';

export type Updater = (fn: (d: SiteConfig) => SiteConfig) => void;
export interface TabProps { draft: SiteConfig; update: Updater }

export function Panel({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <Card className="grid h-fit gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {text && <p className="mt-1 text-sm text-muted">{text}</p>}
      </div>
      {children}
    </Card>
  );
}

const iconBtn = 'grid size-9 place-items-center rounded-lg border border-line bg-surface text-muted transition hover:bg-surface-2 hover:text-ink disabled:pointer-events-none disabled:opacity-40 [@media(pointer:coarse)]:size-11';

/** Siyahı elementi üçün yuxarı / aşağı / sil düymələri. */
export function RowActions({ onUp, onDown, onRemove, first, last, name }: { onUp?: () => void; onDown?: () => void; onRemove?: () => void; first?: boolean; last?: boolean; name: string }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {onUp && <button type="button" className={iconBtn} onClick={onUp} disabled={first} aria-label={`${name}: yuxarı`}><ArrowUp className="size-4" aria-hidden /></button>}
      {onDown && <button type="button" className={iconBtn} onClick={onDown} disabled={last} aria-label={`${name}: aşağı`}><ArrowDown className="size-4" aria-hidden /></button>}
      {onRemove && <button type="button" className={`${iconBtn} hover:text-danger`} onClick={onRemove} aria-label={`${name}: sil`}><Trash2 className="size-4" aria-hidden /></button>}
    </div>
  );
}

export function moveItem<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const selectCls = 'w-full rounded-xl border border-field-line bg-field px-3.5 py-2.5 text-[0.95rem] text-ink transition focus:border-brand';

/** ISO (UTC) → <input type="datetime-local"> dəyəri (cihazın vaxt qurşağı ilə) və əksi. */
export const isoToLocal = (iso: string): string => (iso ? toLocalInput(iso) : '');
export const localToIso = (v: string): string => { if (!v) return ''; const t = new Date(v).getTime(); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };

export function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold">
      {label}
      <span className="flex items-center gap-2">
        <input type="color" value={normalizeHex(value)} onChange={(e) => onChange(normalizeHex(e.target.value))} className="size-11 cursor-pointer rounded-lg border border-field-line bg-field p-0.5" />
        <span className="tabular font-mono text-xs font-normal text-muted">{normalizeHex(value)}</span>
      </span>
    </label>
  );
}

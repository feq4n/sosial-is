import type { ReactNode } from 'react';
import { cx } from '@/components/ui';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Kartda başlıq kimi göstərilir (etiketsiz, qalın). Cədvəldə adi sütundur. */
  primary?: boolean;
  /** Kartda gizlədilir (məs. əməliyyat sütunu ayrıca göstərilir). */
  hideInCard?: boolean;
  /** Kartda bu sətir üçün sahə boşdursa (məs. saat yoxdur) göstərilmir; cədvəldə sütun qalır. */
  skipInCard?: (row: T) => boolean;
  className?: string;
}

/**
 * Geniş ekranda (md+) adi cədvəl, telefonda (<md) kart siyahısı: üfüqi sürüşdürmə olmur.
 * `actions` hər sətir üçün düymələr; cədvəldə son sütunda, kartda aşağı sağda göstərilir.
 */
export function ResponsiveTable<T>({ rows, columns, rowKey, actions, actionsLabel = 'Əməliyyat', caption }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  actions?: (row: T) => ReactNode;
  actionsLabel?: string;
  caption?: string;
}) {
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary && !c.hideInCard);
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
        <table className="w-full text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface-2 text-xs uppercase text-muted">
            <tr>
              {columns.map((c) => <th key={c.key} scope="col" className="px-3 py-2">{c.header}</th>)}
              {actions && <th scope="col" className="px-3 py-2"><span className="sr-only">{actionsLabel}</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)} className="border-t border-line">
                {columns.map((c) => <td key={c.key} className={cx('px-3 py-2', c.primary && 'font-semibold', c.className)}>{c.cell(r)}</td>)}
                {actions && <td className="px-3 py-2 text-right"><div className="flex justify-end gap-1.5">{actions(r)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-2.5 md:hidden" aria-label={caption}>
        {rows.map((r) => (
          <li key={rowKey(r)} className="rounded-xl border border-line bg-surface-2/60 p-3.5">
            <div className="break-words font-semibold leading-snug">{primary.cell(r)}</div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              {rest.filter((c) => !c.skipInCard?.(r)).map((c) => (
                <div key={c.key} className="col-span-2 grid grid-cols-subgrid items-baseline">
                  <dt className="text-xs font-semibold uppercase text-muted">{c.header}</dt>
                  <dd className="min-w-0 break-words">{c.cell(r)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-line pt-3">{actions(r)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}

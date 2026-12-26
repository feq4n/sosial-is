import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Info, RotateCcw, Trash2, Upload, XCircle } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, ListSkeleton } from '@/components/ui';
import type { Issue, IssueLevel } from '@/lib/colloquium';
import { formatDateTime } from '@/utils/format';
import { saveBlob } from '@/utils/download';

export const LEVELS: { level: IssueLevel; label: string; tone: 'danger' | 'accent' | 'neutral'; icon: typeof XCircle }[] = [
  { level: 'error', label: 'Xəta', tone: 'danger', icon: XCircle },
  { level: 'warning', label: 'Xəbərdarlıq', tone: 'accent', icon: AlertTriangle },
  { level: 'note', label: 'Qeyd', tone: 'neutral', icon: Info },
];
const SHOW_LIMIT = 50;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function downloadBytes(name: string, bytes: Uint8Array) {
  void saveBlob(name, new Blob([bytes as BlobPart], { type: XLSX_MIME }));
}

export const isXlsx = (f: File) => /\.xlsx$/i.test(f.name);

export function IssueList({ issues, level }: { issues: Issue[]; level: IssueLevel }) {
  const [all, setAll] = useState(false);
  const meta = LEVELS.find((l) => l.level === level)!;
  const items = issues.filter((i) => i.level === level);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, SHOW_LIMIT);
  const Icon = meta.icon;
  const body = (
    <ul className="mt-2 grid gap-2">
      {shown.map((i, idx) => (
        <li key={idx} className="flex items-start gap-2.5 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
          <Icon className={`mt-0.5 size-4 shrink-0 ${level === 'error' ? 'text-danger' : level === 'warning' ? 'text-accent' : 'text-muted'}`} aria-hidden />
          <div className="min-w-0"><p className="break-words">{i.message}</p>{i.where && <p className="mt-0.5 break-words text-xs text-muted">{i.where}</p>}</div>
        </li>
      ))}
      {items.length > shown.length && <li><Button size="sm" variant="secondary" onClick={() => setAll(true)}>Hamısını göstər (+{items.length - shown.length})</Button></li>}
    </ul>
  );
  return level === 'note'
    ? <details className="mt-4"><summary className="cursor-pointer text-sm font-bold">Qeydlər ({items.length})</summary>{body}</details>
    : <section className="mt-4"><h3 className="flex items-center gap-2 text-sm font-bold"><Badge tone={meta.tone}>{meta.label}</Badge>{items.length}</h3>{body}</section>;
}


export function XlsxDrop({ id, file, checking, onFile, onReject, onTemplate }: {
  id: string; file: File | null; checking: boolean; onFile: (f: File | null) => void; onReject: (message: string) => void; onTemplate: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault(); setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (!f) return;
              if (!isXlsx(f)) { onReject('Yalnız Excel (.xlsx) faylı yükləyin.'); return; }
              onFile(f);
            }}
            className={`mt-4 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition ${dragging ? 'border-brand bg-brand-soft' : 'border-line bg-surface-2/50'}`}>
            <input ref={ref} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" id={id} onChange={(e) => { onFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            <FileSpreadsheet className="mx-auto size-8 text-brand" aria-hidden />
            {file
              ? <p className="mt-2 break-all text-sm font-semibold">{file.name}</p>
              : <p className="mt-2 text-sm text-muted"><span className="hidden sm:inline">Faylı bura sürüşdürün və ya </span>Excel (.xlsx) faylı seçin</p>}
            <div className="mt-3 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
              <Button onClick={() => ref.current?.click()} loading={checking}><Upload className="size-4" aria-hidden />{file ? 'Başqa fayl seç' : 'Excel faylı seç'}</Button>
              <Button variant="secondary" onClick={() => onTemplate()}><Download className="size-4" aria-hidden />Boş şablonu yüklə</Button>
            </div>
          </div>
  );
}

interface SessionRow { id: string; title: string; sourceName?: string; note?: string; entryCount: number; studentCount: number; groupCount: number; isActive: boolean; createdAt: string }

export function SessionHistory({ sessions, onRestore, onDelete }: {
  sessions: { data?: SessionRow[] | null; loading: boolean; error?: string | null; reload: () => void };
  onRestore: (id: string) => void; onDelete: (id: string) => void;
}) {
  if (sessions.loading) return <ListSkeleton rows={2} />;
  if (sessions.error) return <ErrorState message={sessions.error} onRetry={sessions.reload} />;
  if (!sessions.data?.length) return <EmptyState title="Hələ sessiya yoxdur" />;
  return (
    <ul className="mt-3 grid gap-2">
      {sessions.data.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
          <div className="min-w-0 flex-1 basis-[14rem]">
            <p className="font-semibold">{s.title} {s.isActive && <Badge tone="success" className="ml-1"><CheckCircle2 className="size-3" aria-hidden />Aktiv</Badge>}</p>
            <p className="text-xs text-muted">{formatDateTime(s.createdAt)} · {s.entryCount} sətir · {s.studentCount} tələbə · {s.groupCount} qrup{s.sourceName ? ` · ${s.sourceName}` : ''}{s.note ? ` · ${s.note}` : ''}</p>
          </div>
          {!s.isActive && <Button size="sm" variant="secondary" onClick={() => onRestore(s.id)}><RotateCcw className="size-4" aria-hidden />Bərpa et</Button>}
          {!s.isActive && <Button size="sm" variant="secondary" onClick={() => onDelete(s.id)} aria-label={`${s.title} sessiyasını sil`}><Trash2 className="size-4" aria-hidden /></Button>}
        </li>
      ))}
    </ul>
  );
}

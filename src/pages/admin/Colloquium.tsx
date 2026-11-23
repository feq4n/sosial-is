import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Info, Link2Off, Pencil, RotateCcw, Search, Trash2, Upload, Users, XCircle } from 'lucide-react';
import { Badge, Button, Card, CheckField, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, PageHeader, SelectField, TextField } from '@/components/ui';
import { ColloquiumEntryEditor } from '@/components/admin/ColloquiumEntryEditor';
import { ResponsiveTable, type Column } from '@/components/admin/ResponsiveTable';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { timetable } from '@/data/timetable';
import { isConfigured } from '@/lib/supabase';
import { readXlsx, writeXlsx, XlsxError } from '@/lib/xlsx';
import { dayLabel, importColloquium, type ColloquiumImportResult, type ColloquiumStatus, type GroupSummary, type Issue, type IssueLevel } from '@/lib/colloquium';
import { entriesToSheetRows, exportFileName, slotSummary, STATUS_LABEL, TEMPLATE_ROWS } from '@/lib/colloquiumAdmin';
import {
  activateColloquiumSession, deleteColloquiumEntry, deleteColloquiumSession, ENTRY_LIMIT, fetchAllColloquiumEntries, listColloquiumRoster, listColloquiumSessions,
  publishColloquium, ROSTER_LIMIT, searchColloquiumEntries, unlinkColloquiumStudent, type AdminEntry, type ColloquiumSession, type RosterStudent,
} from '@/services/colloquium';
import { friendlyError } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';

const LEVELS: { level: IssueLevel; label: string; tone: 'danger' | 'accent' | 'neutral'; icon: typeof XCircle }[] = [
  { level: 'error', label: 'Xəta', tone: 'danger', icon: XCircle },
  { level: 'warning', label: 'Xəbərdarlıq', tone: 'accent', icon: AlertTriangle },
  { level: 'note', label: 'Qeyd', tone: 'neutral', icon: Info },
];
const SHOW_LIMIT = 50;
const STATUS_TEXT = { scheduled: '', teacher: 'Müəllim keçirir', pending: 'Tarix yoxdur' } as const;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function downloadBytes(name: string, bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: XLSX_MIME }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const isXlsx = (f: File) => /\.xlsx$/i.test(f.name);

const timeCell = (r: { startTime?: string; endTime?: string }) => (r.startTime && r.endTime ? `${r.startTime}–${r.endTime}` : '—');

const groupCols: Column<GroupSummary>[] = [
  { key: 'group', header: 'Qrup', primary: true, cell: (g) => g.group },
  { key: 'students', header: 'Tələbə', cell: (g) => g.students },
  { key: 'subjects', header: 'Fənn', cell: (g) => g.subjects },
  { key: 'dates', header: 'Tarixlər', cell: (g) => (g.dates.length ? g.dates.map((d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`).join(', ') : '—') },
];

function IssueList({ issues, level }: { issues: Issue[]; level: IssueLevel }) {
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

/** Aktiv sessiyada axtarış: tələbə adı, qrup, tarix, status. Hər sətir redaktə və silinə bilər. */
function EntrySearch({ session, rev, onChanged }: { session: ColloquiumSession; rev: number; onChanged: () => void }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState<ColloquiumStatus | ''>('');
  const [applied, setApplied] = useState({ query: '', group: '', date: '', status: '' as ColloquiumStatus | '' });
  const [edit, setEdit] = useState<AdminEntry | null>(null);
  const [del, setDel] = useState<AdminEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const res = useAsync(() => searchColloquiumEntries({ sessionId: session.id, ...applied }), [session.id, applied.query, applied.group, applied.date, applied.status, rev]);
  const submit = (e: React.FormEvent) => { e.preventDefault(); setApplied({ query: query.trim(), group, date, status }); };
  const reset = () => { setQuery(''); setGroup(''); setDate(''); setStatus(''); setApplied({ query: '', group: '', date: '', status: '' }); };
  const dirty = !!(applied.query || applied.group || applied.date || applied.status);

  async function doDelete() {
    if (!del) return;
    setBusy(true);
    try { await deleteColloquiumEntry(del.id); toast.success('Sətir silindi.'); onChanged(); }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); setDel(null); }
  }

  const cols: Column<AdminEntry>[] = [
    { key: 'name', header: 'Tələbə', primary: true, cell: (r) => r.studentName },
    { key: 'group', header: 'Qrup', cell: (r) => r.groupCode },
    { key: 'subject', header: 'Fənn', cell: (r) => r.subject },
    { key: 'date', header: 'Tarix', className: 'whitespace-nowrap', cell: (r) => (r.examDate ? dayLabel(r.examDate) : <span className="text-muted">{STATUS_TEXT[r.status]}</span>) },
    { key: 'time', header: 'Saat', className: 'whitespace-nowrap', cell: timeCell, skipInCard: (r) => !(r.startTime && r.endTime) },
    { key: 'note', header: 'Qeyd', cell: (r) => r.format ?? '—', skipInCard: (r) => !r.format },
  ];

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-lg font-bold">Aktiv cədvəldə axtarış və redaktə</h2>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_10rem_11rem_auto] lg:items-end">
        <TextField label="Tələbə" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Soyad və ya ad" />
        <SelectField label="Qrup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Hamısı</option>
          {session.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <TextField label="Tarix" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value as ColloquiumStatus | '')}>
          <option value="">Hamısı</option>
          {(Object.keys(STATUS_LABEL) as ColloquiumStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </SelectField>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
          <Button type="submit" className="flex-1 lg:flex-none"><Search className="size-4" aria-hidden />Axtar</Button>
          {dirty && <Button variant="secondary" onClick={reset}>Təmizlə</Button>}
        </div>
      </form>
      <div className="mt-4" aria-live="polite">
        {res.loading ? <ListSkeleton rows={2} /> : res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : !res.data?.rows.length ? (
          <EmptyState title="Heç nə tapılmadı" />
        ) : (
          <>
            <p className="mb-2 text-xs text-muted">{res.data.truncated ? `İlk ${ENTRY_LIMIT} sətir` : `${res.data.rows.length} sətir`}</p>
            <ResponsiveTable rows={res.data.rows} columns={cols} rowKey={(r) => r.id} caption="Kollokvium sətirləri" actionsLabel="Əməliyyat"
              actions={(r) => (
                <>
                  <Button size="sm" variant="secondary" onClick={() => setEdit(r)} aria-label={`${r.studentName}: ${r.subject} sətrini redaktə et`}><Pencil className="size-4" aria-hidden /><span className="md:hidden">Redaktə</span></Button>
                  <Button size="sm" variant="secondary" onClick={() => setDel(r)} aria-label={`${r.studentName}: ${r.subject} sətrini sil`}><Trash2 className="size-4" aria-hidden /><span className="md:hidden">Sil</span></Button>
                </>
              )} />
            {res.data.truncated && <p className="mt-2 text-xs text-muted">İlk {ENTRY_LIMIT} sətir göstərilir. Axtarışı daraldın (ad, qrup, tarix və ya status).</p>}
          </>
        )}
      </div>
      <ColloquiumEntryEditor entry={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged(); }} />
      <ConfirmDialog open={!!del} title="Sətir silinsin?" confirmLabel="Sil" loading={busy} onClose={() => setDel(null)} onConfirm={() => void doDelete()}
        text={del ? `«${del.studentName}» tələbəsinin «${del.subject}» (${del.groupCode}, ${slotSummary(del)}) sətri silinəcək. Tələbənin başqa sətri qalmasa, o, siyahıdan da çıxacaq.` : ''} />
    </Card>
  );
}

/**
 * Tələbə siyahısı: faylda olan hər tələbə (ad + ata adı + qrup) bir dəfə yazılıb.
 * Eyni qrupda eyni soyad+ad olan tələbələr «eyni ad» nişanı ilə göstərilir (onları yalnız ata adı fərqləndirir).
 * «Hesab» sütunu həmin tələbə ilə əlaqələnmiş sayt hesablarının sayıdır; səhv seçim sıfırlana bilər.
 */
function RosterCard({ session, rev, onChanged }: { session: ColloquiumSession; rev: number; onChanged: () => void }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [only, setOnly] = useState<'' | 'same' | 'unlinked'>('');
  const [applied, setApplied] = useState({ query: '', group: '', only: '' as '' | 'same' | 'unlinked' });
  const [unlink, setUnlink] = useState<RosterStudent | null>(null);
  const [busy, setBusy] = useState(false);
  const res = useAsync(() => listColloquiumRoster({ sessionId: session.id, ...applied }), [session.id, applied.query, applied.group, applied.only, rev]);
  const submit = (e: React.FormEvent) => { e.preventDefault(); setApplied({ query: query.trim(), group, only }); };

  async function doUnlink() {
    if (!unlink) return;
    setBusy(true);
    try {
      const n = await unlinkColloquiumStudent(unlink.groupKey, unlink.studentKey);
      toast.success(n ? `${n} hesabın əlaqəsi sıfırlandı. Sahibi özünü yenidən seçəcək.` : 'Bu tələbəyə bağlı hesab tapılmadı.');
      onChanged();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); setUnlink(null); }
  }

  const cols: Column<RosterStudent>[] = [
    { key: 'name', header: 'Tələbə (ata adı ilə)', primary: true, cell: (r) => <>{r.name}{r.sameName > 1 && <Badge tone="accent" className="ml-2">eyni ad ×{r.sameName}</Badge>}</> },
    { key: 'group', header: 'Qrup', cell: (r) => r.group },
    { key: 'shift', header: 'Növbə', cell: (r) => r.shift ?? '—', skipInCard: (r) => !r.shift },
    { key: 'subjects', header: 'Fənn', className: 'whitespace-nowrap', cell: (r) => `${r.entries} · tarixli ${r.scheduled}` },
    { key: 'accounts', header: 'Hesab', cell: (r) => (r.accounts > 0 ? <Badge tone="success">{r.accounts > 1 ? `${r.accounts} hesab` : 'bağlıdır'}</Badge> : <span className="text-muted">—</span>) },
  ];

  const stats = res.data?.stats;
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="size-5 text-brand" aria-hidden />Tələbə siyahısı</h2>
      <p className="mt-1 text-sm text-muted">Cədvəldəki hər tələbə öz ata adı ilə ayrıca saxlanılır. Tələbə kabinetdə ya avtomatik (profil adı və qrupu qrupda təkdirsə), ya da özü seçərək tapılır.</p>
      {stats && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone="brand">{stats.total} tələbə</Badge>
          <Badge tone="success">{stats.linked} tələbənin hesabı bağlıdır</Badge>
          <Badge tone={stats.sameName ? 'accent' : 'neutral'}>{stats.sameName} eyni ad-soyadlı</Badge>
        </div>
      )}
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_auto] lg:items-end">
        <TextField label="Tələbə" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Soyad və ya ad" />
        <SelectField label="Qrup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Hamısı</option>
          {session.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <SelectField label="Süzgəc" value={only} onChange={(e) => setOnly(e.target.value as '' | 'same' | 'unlinked')}>
          <option value="">Hamısı</option>
          <option value="same">Eyni ad-soyadlılar</option>
          <option value="unlinked">Hesabı bağlanmayanlar</option>
        </SelectField>
        <Button type="submit" className="sm:col-span-2 lg:col-span-1"><Search className="size-4" aria-hidden />Göstər</Button>
      </form>
      <div className="mt-4" aria-live="polite">
        {res.loading ? <ListSkeleton rows={2} /> : res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : !res.data?.rows.length ? (
          <EmptyState title="Heç nə tapılmadı" />
        ) : (
          <>
            <ResponsiveTable rows={res.data.rows} columns={cols} rowKey={(r) => r.id} caption="Tələbə siyahısı" actionsLabel="Əməliyyat"
              actions={(r) => r.accounts > 0 ? (
                <Button size="sm" variant="secondary" onClick={() => setUnlink(r)} aria-label={`${r.name} əlaqəsini sıfırla`}><Link2Off className="size-4" aria-hidden /><span className="md:hidden">Əlaqəni sıfırla</span></Button>
              ) : null} />
            {res.data.truncated && <p className="mt-2 text-xs text-muted">İlk {ROSTER_LIMIT} tələbə göstərilir. Qrup və ya ad üzrə daraldın.</p>}
          </>
        )}
      </div>
      <ConfirmDialog open={!!unlink} title="Əlaqə sıfırlansın?" confirmLabel="Sıfırla" loading={busy} onClose={() => setUnlink(null)} onConfirm={() => void doUnlink()}
        text={`«${unlink?.name ?? ''}» tələbəsinə bağlı hesab(lar) növbəti dəfə kollokvium səhifəsini açanda özünü yenidən seçməli olacaq. Səhv hesab bağlayıbsa istifadə edin.`} />
    </Card>
  );
}

/** Aktiv cədvəlin xülasəsi: say lövhələri + Excel ixracı (idxal formatında: düzəldilib yenidən yüklənə bilər). */
function ActiveSummary({ active, loading }: { active?: ColloquiumSession; loading: boolean }) {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  async function exportXlsx() {
    if (!active) return;
    setExporting(true);
    try {
      const entries = await fetchAllColloquiumEntries(active.id);
      downloadBytes(exportFileName(active.title), await writeXlsx([{ name: 'Kollokvium', rows: entriesToSheetRows(entries), widths: [5, 42, 34, 14, 18, 14, 18], header: true }]));
      toast.success(`${entries.length} sətir Excel faylına yazıldı.`);
    } catch (e) { toast.error(friendlyError(e)); } finally { setExporting(false); }
  }

  const tiles = active ? [
    { label: 'Sətir', value: active.entryCount },
    { label: 'Tələbə', value: active.studentCount },
    { label: 'Qrup', value: active.groupCount },
    { label: 'Tarix aralığı', value: active.firstDate && active.lastDate ? `${dayLabel(active.firstDate)} – ${dayLabel(active.lastDate)}` : '—', wide: true },
  ] : [];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Aktiv cədvəl</h2>
          {active && <p className="mt-0.5 break-words text-sm text-muted"><strong className="text-ink">{active.title}</strong> · dərc: {formatDateTime(active.createdAt)}</p>}
        </div>
        {active && <Button size="sm" variant="secondary" loading={exporting} onClick={() => void exportXlsx()}><Download className="size-4" aria-hidden />Excel kimi yüklə</Button>}
      </div>
      {loading ? <ListSkeleton rows={1} /> : active ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className={`rounded-xl bg-surface-2 px-3 py-2.5 ${t.wide ? 'col-span-3 sm:col-span-1' : ''}`}>
              <dt className="text-xs font-semibold uppercase text-muted">{t.label}</dt>
              <dd className={`mt-0.5 font-extrabold ${t.wide ? 'text-sm leading-snug' : 'text-xl'}`}>{t.value}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="mt-1 text-sm text-muted">Hələ dərc olunmuş kollokvium cədvəli yoxdur. Tələbələr «Kollokvium» səhifəsində «hələ dərc olunmayıb» görür.</p>}
    </Card>
  );
}

/** /admin/colloquium — kollokvium cədvəli: Excel yüklə → sistem yoxlayır → dərc et. Dərs cədvəlindən ayrıdır. */
export function AdminColloquium() {
  useSeo('Kollokvium (admin)', undefined, { noindex: true });
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const sessions = useAsync(() => (isConfigured ? listColloquiumSessions() : Promise.resolve([] as ColloquiumSession[])), []);

  const [title, setTitle] = useState('I kollokvium');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ColloquiumImportResult | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [ack, setAck] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Sətir redaktəsi/silmə/əlaqə sıfırlama sonrası siyahıların və xülasənin yenilənməsi üçün */
  const [rev, setRev] = useState(0);
  const changed = () => { setRev((n) => n + 1); sessions.refresh(); };

  const counts = useMemo(() => {
    const c = { error: 0, warning: 0, note: 0 };
    for (const i of result?.issues ?? []) c[i.level] += 1;
    return c;
  }, [result]);
  const active = sessions.data?.find((s) => s.isActive);
  const blocked = !result || result.rows.length === 0 || counts.error > 0 || (counts.warning > 0 && !ack) || !title.trim() || !isConfigured;

  async function downloadTemplate() {
    try { downloadBytes('kollokvium-sablon.xlsx', await writeXlsx([{ name: 'Kollokvium', rows: TEMPLATE_ROWS, widths: [5, 42, 34, 14, 28, 14, 18], header: true }])); }
    catch (e) { toast.error(friendlyError(e)); }
  }
  async function check(f: File) {
    setChecking(true); setFatal(null); setResult(null); setAck(false);
    try {
      const wb = await readXlsx(await f.arrayBuffer());
      setResult(importColloquium(wb, { knownGroups: timetable.groups.map((g) => g.code) }));
    } catch (e) {
      setFatal(e instanceof XlsxError ? e.message : 'Fayl oxuna bilmədi. Excel (.xlsx) faylı seçdiyinizə əmin olun.');
    } finally { setChecking(false); }
  }
  const onFile = (f: File | null) => { setFile(f); if (!f) { setResult(null); setFatal(null); return; } void check(f); };

  async function publish() {
    if (!result) return;
    setPublishing(true);
    try {
      await publishColloquium(title, (file?.name ?? '').slice(0, 200), note, result.rows);
      setConfirm(false); setResult(null); setFile(null); setNote(''); setAck(false);
      if (fileRef.current) fileRef.current.value = '';
      sessions.refresh();
      toast.success('Kollokvium cədvəli dərc edildi. Tələbələr öz vaxtlarını görür.');
    } catch (e) { toast.error(friendlyError(e)); setConfirm(false); } finally { setPublishing(false); }
  }
  async function restore() {
    if (!restoreId) return;
    setPublishing(true);
    try { await activateColloquiumSession(restoreId); sessions.refresh(); toast.success('Seçilən sessiya bərpa edildi.'); }
    catch (e) { toast.error(friendlyError(e)); } finally { setPublishing(false); setRestoreId(null); }
  }
  async function remove() {
    if (!deleteId) return;
    setPublishing(true);
    try { await deleteColloquiumSession(deleteId); sessions.refresh(); toast.success('Sessiya silindi.'); }
    catch (e) { toast.error(friendlyError(e)); } finally { setPublishing(false); setDeleteId(null); }
  }

  return (
    <>
      <PageHeader title="Kollokvium" text="Kollokvium cədvəlini Excel (.xlsx) ilə yükləyin. Cədvəldəki hər tələbə öz ata adı ilə ayrıca yazılır və yalnız öz fənn, tarix və saatını görür (eyni ad-soyadlı tələbələr də qarışmır). Bu bölmə dərs cədvəlindən ayrıdır və onu dəyişmir." />
      {!isConfigured && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">Supabase qoşulmayıb: fayl yoxlana bilər, amma dərc etmək mümkün deyil.</p>}

      <div className="grid gap-6">
        <ActiveSummary active={active} loading={sessions.loading} />

        <Card className="p-4 sm:p-5">
          <h2 className="text-lg font-bold">Yeni cədvəl yüklə</h2>
          <p className="mt-1 text-sm text-muted">Sütunlar: Tələbənin soyadı, adı, atasının adı · Fənnin adı · Qrup · Tarix · Saat · Qeyd. Bir neçə vərəq (məs. I və II növbə) birlikdə oxunur. Yeni cədvəl dərc olunanda əvvəlkini əvəz edir (köhnəsi tarixçədə qalır).</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Ad" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} hint="Məs.: I kollokvium (payız 2026)" />
            <TextField label="Tələbələrə qeyd (könüllü)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} hint="Cədvəlin yuxarısında göstərilir." />
          </div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault(); setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (!f) return;
              if (!isXlsx(f)) { setFatal('Yalnız Excel (.xlsx) faylı yükləyin.'); return; }
              onFile(f);
            }}
            className={`mt-4 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition ${dragging ? 'border-brand bg-brand-soft' : 'border-line bg-surface-2/50'}`}>
            <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" id="ck-file" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
            <FileSpreadsheet className="mx-auto size-8 text-brand" aria-hidden />
            {file
              ? <p className="mt-2 break-all text-sm font-semibold">{file.name}</p>
              : <p className="mt-2 text-sm text-muted"><span className="hidden sm:inline">Faylı bura sürüşdürün və ya </span>Excel (.xlsx) faylı seçin</p>}
            <div className="mt-3 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
              <Button onClick={() => fileRef.current?.click()} loading={checking}><Upload className="size-4" aria-hidden />{file ? 'Başqa fayl seç' : 'Excel faylı seç'}</Button>
              <Button variant="secondary" onClick={() => void downloadTemplate()}><Download className="size-4" aria-hidden />Boş şablonu yüklə</Button>
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">Fayl yalnız brauzerdə oxunur; “Dərc et” düyməsinə basanadək heç nə saxlanmır.</p>

          {fatal && <div role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">{fatal}</div>}

          {result && (
            <div className="mt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={counts.error ? 'danger' : 'success'}>{counts.error ? `${counts.error} xəta` : 'Xəta yoxdur'}</Badge>
                <Badge tone={counts.warning ? 'accent' : 'neutral'}>{counts.warning} xəbərdarlıq</Badge>
                <Badge>{counts.note} qeyd</Badge>
                {result.rows.length > 0 && <Badge tone="brand">{result.stats.rows} sətir · {result.stats.students} tələbə · {result.stats.groups} qrup</Badge>}
              </div>
              {result.rows.length > 0 && (
                <p className="mt-3 text-sm text-muted">
                  Vərəqlər: {result.stats.sheets.join(', ')} · tarixli: {result.stats.scheduled} · müəllim keçirir: {result.stats.teacher} · tarix təyin olunmayıb: {result.stats.pending}{result.stats.sameName ? ` · eyni ad-soyadlı qrup: ${result.stats.sameName}` : ''}
                  {result.stats.firstDate && result.stats.lastDate ? ` · ${dayLabel(result.stats.firstDate)} – ${dayLabel(result.stats.lastDate)}` : ''}
                </p>
              )}
              {counts.error > 0 && <p className="mt-3 text-sm font-semibold text-danger">Xətalar düzəldilənədək cədvəl dərc edilə bilməz.</p>}
              {counts.error === 0 && counts.warning === 0 && result.rows.length > 0 && <p className="mt-3 text-sm font-semibold text-success">Problem tapılmadı. Dərc edə bilərsiniz.</p>}
              {LEVELS.map((l) => <IssueList key={l.level} issues={result.issues} level={l.level} />)}

              {result.perGroup.length > 0 && (
                <details className="mt-5">
                  <summary className="cursor-pointer text-sm font-bold">Qrup üzrə icmal ({result.perGroup.length})</summary>
                  <div className="mt-2"><ResponsiveTable rows={result.perGroup} columns={groupCols} rowKey={(g) => g.group} caption="Qrup üzrə icmal" /></div>
                </details>
              )}

              <div className="mt-6 grid gap-3 border-t border-line pt-5">
                {counts.warning > 0 && <CheckField label={`${counts.warning} xəbərdarlığa baxdım, davam etmək istəyirəm`} checked={ack} onChange={(e) => setAck(e.target.checked)} />}
                <div><Button onClick={() => setConfirm(true)} disabled={blocked} className="w-full sm:w-auto">Cədvəli dərc et</Button></div>
              </div>
            </div>
          )}
        </Card>

        {active && <RosterCard session={active} rev={rev} onChanged={changed} />}

        {active && <EntrySearch session={active} rev={rev} onChanged={changed} />}

        <Card className="p-4 sm:p-5">
          <h2 className="text-lg font-bold">Əvvəlki sessiyalar</h2>
          {sessions.loading ? <ListSkeleton rows={2} /> : sessions.error ? <ErrorState message={sessions.error} onRetry={sessions.reload} /> : !sessions.data?.length ? (
            <EmptyState title="Hələ sessiya yoxdur" />
          ) : (
            <ul className="mt-3 grid gap-2">
              {sessions.data.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-[14rem]">
                    <p className="font-semibold">{s.title} {s.isActive && <Badge tone="success" className="ml-1"><CheckCircle2 className="size-3" aria-hidden />Aktiv</Badge>}</p>
                    <p className="text-xs text-muted">{formatDateTime(s.createdAt)} · {s.entryCount} sətir · {s.studentCount} tələbə · {s.groupCount} qrup{s.sourceName ? ` · ${s.sourceName}` : ''}{s.note ? ` · ${s.note}` : ''}</p>
                  </div>
                  {!s.isActive && <Button size="sm" variant="secondary" onClick={() => setRestoreId(s.id)}><RotateCcw className="size-4" aria-hidden />Bərpa et</Button>}
                  {!s.isActive && <Button size="sm" variant="secondary" onClick={() => setDeleteId(s.id)} aria-label={`${s.title} sessiyasını sil`}><Trash2 className="size-4" aria-hidden /></Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog open={confirm} title="Kollokvium cədvəli dərc edilsin?" confirmLabel="Dərc et" loading={publishing} onClose={() => setConfirm(false)} onConfirm={() => void publish()}
        text={`Tələbələr dərhal yeni cədvəli (${result?.stats.rows ?? 0} sətir, ${result?.stats.students ?? 0} tələbə, ${result?.stats.groups ?? 0} qrup) görəcək.${active ? ` Hazırkı aktiv cədvəl («${active.title}») əvəz olunur, amma tarixçədə qalır.` : ''}`} />
      <ConfirmDialog open={!!restoreId} title="Sessiya bərpa edilsin?" confirmLabel="Bərpa et" loading={publishing} onClose={() => setRestoreId(null)} onConfirm={() => void restore()}
        text="Seçilən köhnə sessiya aktiv olacaq və tələbələr dərhal onu görəcək." />
      <ConfirmDialog open={!!deleteId} title="Sessiya silinsin?" confirmLabel="Sil" loading={publishing} onClose={() => setDeleteId(null)} onConfirm={() => void remove()}
        text="Bu sessiyanın bütün sətirləri həmişəlik silinəcək." />
    </>
  );
}

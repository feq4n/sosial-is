import { GuestLink } from '@/components/admin/GuestLink';
import { useState } from 'react';
import { Download, Pencil, Search, Trash2 } from 'lucide-react';
import { Badge, Button, Card, CheckField, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, Modal, PageHeader, SelectField, TextField } from '@/components/ui';
import { ResponsiveTable, type Column } from '@/components/admin/ResponsiveTable';
import { downloadBytes, IssueList, LEVELS, SessionHistory, XlsxDrop } from '@/components/admin/scheduleImport';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { timetable } from '@/data/timetable';
import { isConfigured } from '@/lib/supabase';
import { readXlsx, writeXlsx, XlsxError } from '@/lib/xlsx';
import { EXAM_HEADER, examFileName, examSheetRows, importExams, type ExamImportResult } from '@/lib/exams';
import { dayLabel } from '@/lib/schedule';
import {
  activateExamSession, deleteExamEntry, deleteExamSession, fetchAllExamEntries, linkExamStudent, listExamSessions, listExamStudents,
  publishExams, searchExamEntries, unlinkExamStudent, updateExamEntry, type ExamEntry, type ExamSession, type ExamStudent,
} from '@/services/exams';
import { friendlyError } from '@/utils/errors';

const WIDTHS = [5, 42, 40, 14, 14, 24, 28];
type Ask = { title: string; text: string; label: string; run: () => Promise<unknown>; done: string };

function Editor({ entry, onClose, onSaved }: { entry: ExamEntry; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ date: entry.examDate ?? '', start: entry.startTime ?? '', end: entry.endTime ?? '', format: entry.format ?? '', place: entry.place ?? '' });
  const [all, setAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const bad = !!f.start !== !!f.end || (!!f.start && (!f.date || f.start >= f.end));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  async function save() {
    setSaving(true);
    try {
      const n = await updateExamEntry(entry.id, { date: f.date || null, start: f.start || null, end: f.end || null, format: f.format.trim() || null, place: f.place.trim() || null }, all);
      toast.success(`${n} sətir yeniləndi.`);
      onSaved();
    } catch (e) { toast.error(friendlyError(e)); setSaving(false); }
  }
  return (
    <div className="grid gap-4">
      <p className="break-words text-sm"><strong>{entry.studentName}</strong> · {entry.groupCode} · {entry.subject}</p>
      <TextField label="Tarix" type="date" value={f.date} onChange={set('date')} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Başlanğıc" type="time" value={f.start} onChange={set('start')} />
        <TextField label="Son" type="time" value={f.end} onChange={set('end')} />
      </div>
      <TextField label="İmtahan forması" value={f.format} onChange={set('format')} maxLength={120} />
      <TextField label="Yer (zal, otaq)" value={f.place} onChange={set('place')} maxLength={120} />
      <CheckField label="Eyni qrup, fənn və vaxtda olan hamıya tətbiq et" checked={all} onChange={(e) => setAll(e.target.checked)} />
      {bad && <p role="alert" className="text-sm font-semibold text-danger">Tarix və saat aralığını düzgün yazın.</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>Ləğv et</Button>
        <Button onClick={() => void save()} loading={saving} disabled={bad}>Yadda saxla</Button>
      </div>
    </div>
  );
}

function Students({ session, rev, ask }: { session: ExamSession; rev: number; ask: (a: Ask) => void }) {
  const [form, setForm] = useState({ query: '', group: '', only: '' });
  const [applied, setApplied] = useState(form);
  const [link, setLink] = useState<ExamStudent | null>(null);
  const [email, setEmail] = useState('');
  const res = useAsync(() => listExamStudents({ sessionId: session.id, ...applied }), [session.id, applied, rev]);
  const cols: Column<ExamStudent>[] = [
    { key: 'name', header: 'Tələbə', primary: true, cell: (r) => <>{r.name}{r.sameName > 1 && <Badge tone="accent" className="ml-2">eyni ad ×{r.sameName}</Badge>}</> },
    { key: 'group', header: 'Qrup', cell: (r) => r.group },
    { key: 'entries', header: 'İmtahan', cell: (r) => r.entries },
    { key: 'link', header: 'Əl ilə bağlanan hesab', cell: (r) => r.linkedEmail ?? '—', skipInCard: (r) => !r.linkedEmail },
  ];
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-lg font-bold">Tələbələr</h2>
      <p className="mt-1 text-sm text-muted">Rəsmi siyahı ilə təsdiqlənmiş hesablar avtomatik tapılır. Eyni ad-soyadlı və ya təsdiqlənməmiş tələbənin hesabını e-poçtla bağlayın.</p>
      <form onSubmit={(e) => { e.preventDefault(); setApplied({ ...form }); }} className="mt-3 grid gap-3 sm:grid-cols-4 sm:items-end">
        <TextField label="Tələbə" value={form.query} onChange={(e) => setForm({ ...form, query: e.target.value })} />
        <SelectField label="Qrup" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>
          <option value="">Hamısı</option>
          {session.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <SelectField label="Süzgəc" value={form.only} onChange={(e) => setForm({ ...form, only: e.target.value })}>
          <option value="">Hamısı</option>
          <option value="same">Eyni ad-soyadlılar</option>
          <option value="linked">Əl ilə bağlananlar</option>
        </SelectField>
        <Button type="submit"><Search className="size-4" aria-hidden />Göstər</Button>
      </form>
      <div className="mt-4">
        {res.loading ? <ListSkeleton rows={2} /> : res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : !res.data?.rows.length ? <EmptyState title="Heç nə tapılmadı" /> : (
          <>
            <ResponsiveTable rows={res.data.rows} columns={cols} rowKey={(r) => r.id} caption="İmtahan tələbələri" actionsLabel="Əməliyyat"
              actions={(r) => r.linkedEmail
                ? <Button size="sm" variant="secondary" onClick={() => ask({ title: 'Əlaqə silinsin?', text: `«${r.name}»: ${r.linkedEmail}`, label: 'Sil', run: () => unlinkExamStudent(r), done: 'Əlaqə silindi.' })}>Əlaqəni sil</Button>
                : <Button size="sm" variant="secondary" onClick={() => { setEmail(''); setLink(r); }}>Hesab bağla</Button>} />
            {res.data.truncated && <p className="mt-2 text-xs text-muted">İlk 100 tələbə göstərilir. Axtarışı daraldın.</p>}
          </>
        )}
      </div>
      <Modal open={!!link} onClose={() => setLink(null)} title="Hesab bağla">
        {link && (
          <form className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            const target = link;
            setLink(null);
            ask({ title: 'Hesab bağlansın?', text: `${email.trim()} hesabı «${target.name}» (${target.group}) imtahanlarını görəcək.`, label: 'Bağla', run: () => linkExamStudent(target, email), done: 'Hesab bağlandı.' });
          }}>
            <p className="break-words text-sm"><strong>{link.name}</strong> · {link.group}</p>
            <TextField label="Hesabın e-poçtu" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit">Davam et</Button>
          </form>
        )}
      </Modal>
    </Card>
  );
}

function Entries({ session, rev, ask, onChanged }: { session: ExamSession; rev: number; ask: (a: Ask) => void; onChanged: () => void }) {
  const [form, setForm] = useState({ query: '', group: '', date: '' });
  const [applied, setApplied] = useState(form);
  const [edit, setEdit] = useState<ExamEntry | null>(null);
  const res = useAsync(() => searchExamEntries({ sessionId: session.id, ...applied }), [session.id, applied, rev]);
  const cols: Column<ExamEntry>[] = [
    { key: 'name', header: 'Tələbə', primary: true, cell: (r) => r.studentName },
    { key: 'group', header: 'Qrup', cell: (r) => r.groupCode },
    { key: 'subject', header: 'Fənn', cell: (r) => r.subject },
    { key: 'date', header: 'Tarix', cell: (r) => (r.examDate ? dayLabel(r.examDate) : '—') },
    { key: 'time', header: 'Saat', cell: (r) => (r.startTime ? `${r.startTime}–${r.endTime}` : '—') },
    { key: 'format', header: 'Forma', cell: (r) => [r.format, r.place].filter(Boolean).join(' · ') || '—' },
  ];
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-lg font-bold">Sətirlərdə axtarış və redaktə</h2>
      <form onSubmit={(e) => { e.preventDefault(); setApplied({ ...form }); }} className="mt-3 grid gap-3 sm:grid-cols-4 sm:items-end">
        <TextField label="Tələbə" value={form.query} onChange={(e) => setForm({ ...form, query: e.target.value })} />
        <SelectField label="Qrup" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>
          <option value="">Hamısı</option>
          {session.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <TextField label="Tarix" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        <Button type="submit"><Search className="size-4" aria-hidden />Axtar</Button>
      </form>
      <div className="mt-4">
        {res.loading ? <ListSkeleton rows={2} /> : res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : !res.data?.rows.length ? <EmptyState title="Heç nə tapılmadı" /> : (
          <>
            <ResponsiveTable rows={res.data.rows} columns={cols} rowKey={(r) => r.id} caption="İmtahan sətirləri" actionsLabel="Əməliyyat"
              actions={(r) => (
                <>
                  <Button size="sm" variant="secondary" onClick={() => setEdit(r)} aria-label={`${r.studentName}: ${r.subject} sətrini redaktə et`}><Pencil className="size-4" aria-hidden /></Button>
                  <Button size="sm" variant="secondary" aria-label={`${r.studentName}: ${r.subject} sətrini sil`} onClick={() => ask({ title: 'Sətir silinsin?', text: `«${r.studentName}»: ${r.subject}`, label: 'Sil', run: () => deleteExamEntry(r.id), done: 'Sətir silindi.' })}><Trash2 className="size-4" aria-hidden /></Button>
                </>
              )} />
            {res.data.truncated && <p className="mt-2 text-xs text-muted">İlk 100 sətir göstərilir. Axtarışı daraldın.</p>}
          </>
        )}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Sətri redaktə et">
        {edit && <Editor key={edit.id} entry={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged(); }} />}
      </Modal>
    </Card>
  );
}

export function AdminExams() {
  useSeo('İmtahan cədvəli (admin)', undefined, { noindex: true });
  const toast = useToast();
  const sessions = useAsync(() => (isConfigured ? listExamSessions() : Promise.resolve([] as ExamSession[])), []);
  const [title, setTitle] = useState('Qış imtahan sessiyası');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [onlyOurs, setOnlyOurs] = useState(true);
  const [result, setResult] = useState<ExamImportResult | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [ack, setAck] = useState(false);
  const [pending, setPending] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState(0);
  const active = sessions.data?.find((s) => s.isActive);
  const warnings = result?.issues.filter((i) => i.level === 'warning').length ?? 0;
  const errors = result?.issues.filter((i) => i.level === 'error').length ?? 0;
  const changed = () => { setRev((n) => n + 1); sessions.refresh(); };

  async function check(f: File, ours: boolean) {
    setChecking(true); setFatal(null); setResult(null); setAck(false);
    try {
      setResult(importExams(await readXlsx(await f.arrayBuffer()), { groups: ours ? timetable.groups.map((g) => g.code) : undefined }));
    } catch (e) {
      setFatal(e instanceof XlsxError ? e.message : 'Fayl oxuna bilmədi. Excel (.xlsx) faylı seçin.');
    } finally { setChecking(false); }
  }
  const onFile = (f: File | null) => { if (!f) return; setFile(f); void check(f, onlyOurs); };

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try { await pending.run(); toast.success(pending.done); changed(); }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); setPending(null); }
  }
  async function save(name: string, rows: Parameters<typeof writeXlsx>[0][number]['rows']) {
    downloadBytes(name, await writeXlsx([{ name: 'İmtahan', rows, widths: WIDTHS, header: true }]));
  }
  async function exportXlsx() {
    if (!active) return;
    setBusy(true);
    try { await save(examFileName(active.title), examSheetRows(await fetchAllExamEntries(active.id))); }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="İmtahan cədvəli" text="Excel faylını yükləyin, yoxlayın və dərc edin. Kollokviumdan ayrıdır." />
      <GuestLink section="exams" />
      {!isConfigured && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">Supabase qoşulmayıb: fayl yoxlana bilər, amma dərc etmək mümkün deyil.</p>}
      <div className="grid gap-6">
        {active && (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="min-w-0">
              <h2 className="text-lg font-bold">{active.title}</h2>
              <p className="text-sm text-muted">{active.entryCount} sətir · {active.studentCount} tələbə · {active.groupCount} qrup{active.firstDate && active.lastDate ? ` · ${dayLabel(active.firstDate)} – ${dayLabel(active.lastDate)}` : ''}</p>
            </div>
            <Button size="sm" variant="secondary" loading={busy} onClick={() => void exportXlsx()}><Download className="size-4" aria-hidden />Excel kimi yüklə</Button>
          </Card>
        )}
        <Card className="p-4 sm:p-5">
          <h2 className="text-lg font-bold">Yeni cədvəl yüklə</h2>
          <p className="mt-1 text-sm text-muted">Sütunlar: № · Tələbənin soyadı, adı, atasının adı · Fənnin adı · Qrup · Tarix · Saat · Qeyd.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Ad" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
            <TextField label="Tələbələrə qeyd (könüllü)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </div>
          <div className="mt-3">
            <CheckField label="Yalnız şöbənin qrupları (dərs cədvəlindəki)" checked={onlyOurs} onChange={(e) => { setOnlyOurs(e.target.checked); if (file) void check(file, e.target.checked); }} />
          </div>
          <XlsxDrop id="exam-file" file={file} checking={checking} onFile={onFile} onReject={setFatal}
            onTemplate={() => void save('imtahan-sablon.xlsx', [EXAM_HEADER, [1, 'Nümunə Tələbə Ata', 'Sosial işə giriş', 'Sİ25/01SB', '29.12.2026', '09:00–11:00 zal', 'Test']]).catch((e) => toast.error(friendlyError(e)))} />
          <p className="mt-2 text-xs text-muted">Fayl yalnız brauzerdə oxunur; dərc edənədək heç nə saxlanmır.</p>
          {fatal && <div role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">{fatal}</div>}
          {result && (
            <div className="mt-5">
              <Badge tone="brand">{result.stats.rows} sətir · {result.stats.students} tələbə · {result.stats.groups} qrup</Badge>
              <p className="mt-2 text-sm text-muted">Vərəqlər: {result.stats.sheets.join(', ')}</p>
              {LEVELS.map((l) => <IssueList key={l.level} issues={result.issues} level={l.level} />)}
              <div className="mt-5 grid gap-3 border-t border-line pt-4">
                {warnings > 0 && <CheckField label={`${warnings} xəbərdarlığa baxdım, davam etmək istəyirəm`} checked={ack} onChange={(e) => setAck(e.target.checked)} />}
                <div>
                  <Button className="w-full sm:w-auto" disabled={errors > 0 || (warnings > 0 && !ack) || !title.trim() || !isConfigured}
                    onClick={() => setPending({
                      title: 'İmtahan cədvəli dərc edilsin?', label: 'Dərc et', done: 'İmtahan cədvəli dərc edildi.',
                      text: `${result.stats.rows} sətir, ${result.stats.students} tələbə, ${result.stats.groups} qrup.${active ? ` «${active.title}» əvəz olunur, tarixçədə qalır.` : ''}`,
                      run: async () => { await publishExams(title, (file?.name ?? '').slice(0, 200), note, result.rows); setResult(null); setFile(null); setNote(''); },
                    })}>Cədvəli dərc et</Button>
                </div>
              </div>
            </div>
          )}
        </Card>
        {active && <Students session={active} rev={rev} ask={setPending} />}
        {active && <Entries session={active} rev={rev} ask={setPending} onChanged={changed} />}
        <Card className="p-4 sm:p-5">
          <h2 className="text-lg font-bold">Əvvəlki sessiyalar</h2>
          <SessionHistory sessions={sessions}
            onRestore={(id) => setPending({ title: 'Sessiya bərpa edilsin?', text: 'Tələbələr dərhal bu sessiyanı görəcək.', label: 'Bərpa et', done: 'Sessiya bərpa edildi.', run: () => activateExamSession(id) })}
            onDelete={(id) => setPending({ title: 'Sessiya silinsin?', text: 'Bütün sətirləri həmişəlik silinəcək.', label: 'Sil', done: 'Sessiya silindi.', run: () => deleteExamSession(id) })} />
        </Card>
      </div>
      <ConfirmDialog open={!!pending} title={pending?.title ?? ''} text={pending?.text ?? ''} confirmLabel={pending?.label ?? ''} loading={busy} onClose={() => setPending(null)} onConfirm={() => void confirm()} />
    </>
  );
}

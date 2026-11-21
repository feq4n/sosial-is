import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Info, RotateCcw, Upload, XCircle } from 'lucide-react';
import { Badge, Button, Card, CheckField, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, PageHeader, SelectField, TextField } from '@/components/ui';
import { TimetableGrid } from '@/components/TimetableGrid';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { timetable, type TimetableData } from '@/data/timetable';
import { isConfigured } from '@/lib/supabase';
import { readXlsx, XlsxError } from '@/lib/xlsx';
import { importTimetable, type ImportResult, type Issue, type IssueLevel } from '@/lib/timetableImport';
import { buildTimetableXlsx } from '@/lib/timetableExcel';
import { getSpecialties } from '@/services/specialties';
import { activateTimetableVersion, getTimetableVersionData, listTimetableVersions, publishTimetable, useTimetable, type PublishResult } from '@/services/timetable';
import { friendlyError } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function downloadBytes(name: string, bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: XLSX_MIME }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileName = (d: TimetableData) => `ders-cedveli-${d.meta.academicYear.replace('/', '-')}-${d.meta.semester}.xlsx`.toLocaleLowerCase('az');

/** Tədris ili: sentyabr-dən etibarən yeni il (məs. 2026-cı ilin noyabrı → 2026/2027). */
const guessYear = () => { const d = new Date(); const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; return `${y}/${y + 1}`; };

const LEVELS: { level: IssueLevel; label: string; tone: 'danger' | 'accent' | 'neutral'; icon: typeof XCircle }[] = [
  { level: 'error', label: 'Xəta', tone: 'danger', icon: XCircle },
  { level: 'warning', label: 'Xəbərdarlıq', tone: 'accent', icon: AlertTriangle },
  { level: 'note', label: 'Qeyd', tone: 'neutral', icon: Info },
];
const SHOW_LIMIT = 60;
const FIELD_KEY: Record<string, 'subject' | 'kind' | 'teacher' | 'room' | 'start' | 'end'> = { fənn: 'subject', növ: 'kind', müəllim: 'teacher', otaq: 'room', başlama: 'start', bitmə: 'end' };

function IssueList({ issues, level }: { issues: Issue[]; level: IssueLevel }) {
  const [all, setAll] = useState(false);
  const meta = LEVELS.find((l) => l.level === level)!;
  const items = issues.filter((i) => i.level === level);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, SHOW_LIMIT);
  const Icon = meta.icon;
  const body = (
    <ul className="mt-2 grid gap-2">
      {shown.map((i, idx) => (
        <li key={idx} className="flex items-start gap-2.5 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
          <Icon className={`mt-0.5 size-4 shrink-0 ${level === 'error' ? 'text-danger' : level === 'warning' ? 'text-accent' : 'text-muted'}`} aria-hidden />
          <div>
            <p>{i.message}</p>
            {i.where && <p className="mt-0.5 text-xs text-muted">{i.where}</p>}
          </div>
        </li>
      ))}
      {items.length > shown.length && <li><Button size="sm" variant="secondary" onClick={() => setAll(true)}>Hamısını göstər (+{items.length - shown.length})</Button></li>}
    </ul>
  );
  // Qeydlər defolt bağlıdır: əsas diqqət xəta və xəbərdarlıqlara.
  return level === 'note'
    ? <details className="mt-4"><summary className="cursor-pointer text-sm font-bold">Qeydlər ({items.length})</summary>{body}</details>
    : <section className="mt-4"><h3 className="flex items-center gap-2 text-sm font-bold"><Badge tone={meta.tone}>{meta.label}</Badge>{items.length}</h3>{body}</section>;
}

/** /admin/timetable — Excel ilə dərs cədvəlini yeniləmə: yüklə → sistem yoxlayır → problemlər göstərilir → dərc et. */
export function AdminTimetable() {
  useSeo('Dərs cədvəli (admin)', undefined, { noindex: true });
  useTimetable(); // dərc sonrası cari cədvəl kartı yenilənsin
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const versions = useAsync(() => (isConfigured ? listTimetableVersions() : Promise.resolve([])), []);

  const [year, setYear] = useState(timetable.meta.academicYear || guessYear());
  const [semester, setSemester] = useState(timetable.meta.semester || 'payız');
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [previewGroup, setPreviewGroup] = useState('');
  const [ack, setAck] = useState(false);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [done, setDone] = useState<PublishResult | null>(null);
  const [restoreId, setRestoreId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { error: 0, warning: 0, note: 0 };
    for (const i of result?.issues ?? []) c[i.level] += 1;
    return c;
  }, [result]);

  async function check(f: File, y = year, s = semester) {
    setChecking(true); setFatal(null); setResult(null); setAck(false); setDone(null);
    try {
      const wb = await readXlsx(await f.arrayBuffer());
      const res = importTimetable(wb, {
        academicYear: y, semester: s, source: f.name.slice(0, 200),
        knownSpecialties: getSpecialties().map((x) => x.code), previous: timetable,
      });
      setResult(res);
      setPreviewGroup(res.data?.groups[0]?.code ?? '');
    } catch (e) {
      setFatal(e instanceof XlsxError ? e.message : 'Fayl oxuna bilmədi. Excel (.xlsx) faylı seçdiyinizə əmin olun.');
    } finally { setChecking(false); }
  }

  const onFile = (f: File | null) => {
    setFile(f);
    if (!f) { setResult(null); setFatal(null); return; }
    void check(f);
  };

  async function exportCurrent() {
    try { downloadBytes(fileName(timetable), await buildTimetableXlsx(timetable)); } catch (e) { toast.error(friendlyError(e)); }
  }
  async function exportVersion(id: string) {
    try {
      const data = await getTimetableVersionData(id);
      if (!data) { toast.error('Versiya tapılmadı.'); return; }
      downloadBytes(fileName(data), await buildTimetableXlsx(data));
    } catch (e) { toast.error(friendlyError(e)); }
  }

  const blocked = !result?.data || counts.error > 0 || (counts.warning > 0 && !ack) || !isConfigured;

  async function publish() {
    if (!result?.data) return;
    setPublishing(true);
    try {
      const res = await publishTimetable(result.data, note);
      setDone(res); setConfirm(false); setResult(null); setFile(null); setNote('');
      if (fileRef.current) fileRef.current.value = '';
      versions.refresh();
      toast.success('Cədvəl dərc edildi. Sayt yeni cədvəli göstərir.');
    } catch (e) { toast.error(friendlyError(e)); setConfirm(false); } finally { setPublishing(false); }
  }

  async function restore() {
    if (!restoreId) return;
    setPublishing(true);
    try {
      setDone(await activateTimetableVersion(restoreId));
      versions.refresh();
      toast.success('Seçilən versiya bərpa edildi.');
    } catch (e) { toast.error(friendlyError(e)); } finally { setPublishing(false); setRestoreId(null); }
  }

  const diff = result?.diff;
  const previewLessons = useMemo(() => result?.data?.lessons.filter((l) => l.group === previewGroup) ?? [], [result, previewGroup]);

  return (
    <>
      <PageHeader title="Dərs cədvəli" text="Cədvəli Excel (.xlsx) faylı ilə yeniləyin. Sistem faylı yoxlayır, tapdığı problemləri siyahı ilə bildirir; xəta yoxdursa cədvəli saytda dərc edə bilərsiniz." />
      {!isConfigured && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">Supabase qoşulmayıb: fayl yoxlana bilər, amma dərc etmək mümkün deyil.</p>}

      <div className="grid gap-6">
        <Card className="p-5">
          <h2 className="text-lg font-bold">Cari cədvəl</h2>
          <p className="mt-1 text-sm text-muted">
            {timetable.meta.academicYear}, {timetable.meta.semester} · {timetable.groups.length} qrup · {timetable.lessons.length} dərs · mənbə: {timetable.meta.source || '—'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportCurrent}><Download className="size-4" aria-hidden />Cari cədvəli Excel kimi yüklə</Button>
          </div>
          <p className="mt-2 text-xs text-muted">Yüklənən fayl «Hamısı» vərəqindədir (hər sətir bir dərs). Onu Excel-də redaktə edib aşağıdan geri yükləyə bilərsiniz; «Təlimat» vərəqində qaydalar var. Şöbənin köhnə geniş cədvəli («ÜMUMİ» vərəqi) də qəbul edilir.</p>
        </Card>

        {done && (
          <Card className="border-success/40 bg-success-soft p-5">
            <p className="flex items-center gap-2 font-bold text-success"><CheckCircle2 className="size-5" aria-hidden />Cədvəl aktivdir</p>
            {done.deactivatedGroups.length > 0 && (
              <p className="mt-2 text-sm">Yeni cədvəldə olmayan qruplar qeydiyyatda deaktiv edildi: {done.deactivatedGroups.join(', ')}.
                {done.affectedProfiles > 0 && ` Bu qruplarda ${done.affectedProfiles} tələbə profili var; profillər silinmir, amma tələbələr qrupu yenidən seçməlidir.`}</p>
            )}
          </Card>
        )}

        <Card className="p-5">
          <h2 className="text-lg font-bold">Yeni cədvəl yüklə</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <TextField label="Tədris ili" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2026/2027" hint="Format: 2026/2027" />
            <SelectField label="Semestr" value={semester} onChange={(e) => setSemester(e.target.value)}>
              <option value="payız">payız</option>
              <option value="yaz">yaz</option>
            </SelectField>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" id="tt-file"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
            <Button onClick={() => fileRef.current?.click()} loading={checking}><Upload className="size-4" aria-hidden />Excel faylı seç</Button>
            {file && <span className="inline-flex items-center gap-1.5 text-sm"><FileSpreadsheet className="size-4 text-brand" aria-hidden />{file.name}</span>}
            {file && !checking && <Button variant="secondary" size="sm" onClick={() => void check(file)}>Yenidən yoxla</Button>}
          </div>
          <p className="mt-2 text-xs text-muted">Tədris ili və semestri dəyişsəniz, «Yenidən yoxla» düyməsinə basın. Fayl yalnız brauzerdə oxunur; “Dərc et” düyməsinə basanadək heç nə saxlanmır.</p>

          {fatal && <div role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">{fatal}</div>}

          {result && (
            <div className="mt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={counts.error ? 'danger' : 'success'}>{counts.error ? `${counts.error} xəta` : 'Xəta yoxdur'}</Badge>
                <Badge tone={counts.warning ? 'accent' : 'neutral'}>{counts.warning} xəbərdarlıq</Badge>
                <Badge>{counts.note} qeyd</Badge>
                {result.format && <Badge tone="brand">Format: «{result.sheetName}»</Badge>}
                {result.data && <Badge>{result.data.groups.length} qrup · {result.data.lessons.length} dərs</Badge>}
              </div>
              {counts.error > 0 && <p className="mt-3 text-sm font-semibold text-danger">Xətalar düzəldilənədək cədvəl dərc edilə bilməz. Faylı Excel-də düzəldib yenidən seçin.</p>}
              {counts.error === 0 && counts.warning === 0 && <p className="mt-3 text-sm font-semibold text-success">Problem tapılmadı. Aşağıda müqayisəyə baxıb dərc edə bilərsiniz.</p>}
              {LEVELS.map((l) => <IssueList key={l.level} issues={result.issues} level={l.level} />)}
            </div>
          )}
        </Card>

        {result?.data && (
          <Card className="p-5">
            <h2 className="text-lg font-bold">Cari cədvəllə müqayisə</h2>
            {diff && (
              <>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Badge tone="success">+{diff.added} əlavə</Badge>
                  <Badge tone="danger">−{diff.removed} silinir</Badge>
                  <Badge tone="accent">{diff.changed} dəyişir</Badge>
                  <Badge>{diff.unchanged} eyni</Badge>
                </div>
                {diff.changes.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-bold">Dəyişən dərslər ({diff.changes.length})</summary>
                    <ul className="mt-2 grid gap-1.5 text-sm">
                      {diff.changes.slice(0, 100).map((c, i) => (
                        <li key={i} className="rounded-lg bg-surface-2 px-3 py-2">
                          <span className="font-semibold">{c.group}</span> · gün {c.day}, dərs {c.lesson}: {c.fields.map((f) => {
                            const k = FIELD_KEY[f];
                            return `${f}: ${String(c.before[k] ?? '—')} → ${String(c.after[k] ?? '—')}`;
                          }).join('; ')}
                        </li>
                      ))}
                    </ul>
                    {diff.changes.length > 100 && <p className="mt-1 text-xs text-muted">İlk 100 dəyişiklik göstərilir.</p>}
                  </details>
                )}
              </>
            )}
            {!diff && <p className="mt-2 text-sm text-muted">Müqayisə üçün cari cədvəl yoxdur.</p>}

            <h3 className="mt-5 text-sm font-bold">Önizləmə</h3>
            <div className="mt-2 max-w-xs">
              <SelectField label="Qrup" value={previewGroup} onChange={(e) => setPreviewGroup(e.target.value)}>
                {result.data.groups.map((g) => <option key={g.code} value={g.code}>{g.code}</option>)}
              </SelectField>
            </div>
            <div className="mt-3"><TimetableGrid lessons={previewLessons} idPrefix="tt-preview" /></div>

            <div className="mt-6 grid gap-3 border-t border-line pt-5">
              {counts.warning > 0 && <CheckField label={`${counts.warning} xəbərdarlığa baxdım, davam etmək istəyirəm`} checked={ack} onChange={(e) => setAck(e.target.checked)} />}
              <TextField label="Qeyd (könüllü)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} hint="Tarixçədə görünür, məs. “II növbə qrupları dəyişdi”." />
              <div><Button onClick={() => setConfirm(true)} disabled={blocked}>Cədvəli dərc et</Button></div>
            </div>
          </Card>
        )}

        <Card className="p-5">
          <h2 className="text-lg font-bold">Əvvəlki versiyalar</h2>
          {versions.loading ? <ListSkeleton rows={2} /> : versions.error ? <ErrorState message={versions.error} onRetry={versions.reload} /> : !versions.data?.length ? (
            <EmptyState title="Hələ dərc olunmuş versiya yoxdur" text="Sayt hazırda saytın içindəki ilkin cədvəli göstərir. İlk Excel cədvəli dərc olunandan sonra tarixçə burada görünəcək." />
          ) : (
            <ul className="mt-3 grid gap-2">
              {versions.data.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{v.academicYear}, {v.semester} {v.isActive && <Badge tone="success" className="ml-1">Aktiv</Badge>}</p>
                    <p className="text-xs text-muted">{formatDateTime(v.createdAt)} · {v.groupCount} qrup · {v.lessonCount} dərs{v.sourceName ? ` · ${v.sourceName}` : ''}{v.note ? ` · ${v.note}` : ''}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => void exportVersion(v.id)}><Download className="size-4" aria-hidden />Excel</Button>
                  {!v.isActive && <Button size="sm" variant="secondary" onClick={() => setRestoreId(v.id)}><RotateCcw className="size-4" aria-hidden />Bərpa et</Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog open={confirm} title="Cədvəl dərc edilsin?" confirmLabel="Dərc et" loading={publishing} onClose={() => setConfirm(false)} onConfirm={() => void publish()}
        text={`Sayt dərhal yeni cədvəli (${result?.data?.groups.length ?? 0} qrup, ${result?.data?.lessons.length ?? 0} dərs) göstərəcək. Köhnə versiya tarixçədə qalır və istənilən vaxt bərpa edilə bilər.${diff?.removedGroups.length ? ` Diqqət: ${diff.removedGroups.length} qrup (${diff.removedGroups.join(', ')}) yeni cədvəldə yoxdur və qeydiyyatda deaktiv ediləcək.` : ''}`} />
      <ConfirmDialog open={!!restoreId} title="Versiya bərpa edilsin?" confirmLabel="Bərpa et" loading={publishing} onClose={() => setRestoreId(null)} onConfirm={() => void restore()}
        text="Seçilən köhnə versiya aktiv olacaq və sayt dərhal onu göstərəcək; qruplar da həmin versiyaya uyğun yenilənəcək." />
    </>
  );
}

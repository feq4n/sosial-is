import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { useToast } from '@/components/Toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, Modal, PageHeader, SelectField, TextField } from '@/components/ui';
import { clearRosterAttempts, listRoster, listRosterAttempts, releaseRosterEntry, rosterStats, updateRosterEntry, type RosterRow } from '@/services/roster';
import { friendlyError } from '@/utils/errors';
import { formatDateTime, matchesQuery } from '@/utils/format';

type Tab = 'list' | 'stats' | 'attempts';
type Status = '' | 'registered' | 'free' | 'unlisted';

const PAGE_SIZE = 20;

const statusOf = (r: RosterRow): Status => (r.claimedBy ? (r.listed ? 'registered' : 'unlisted') : 'free');

const errorText = (e: unknown) => {
  const code = typeof e === 'object' && e ? String((e as { code?: unknown }).code ?? '') : '';
  return code === '23505' ? 'Bu qrupda eyni ad-soyadlı qeyd artıq var.' : friendlyError(e);
};

function RosterList() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => listRoster(), []);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [status, setStatus] = useState<Status>('');
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<RosterRow | null>(null);
  const [form, setForm] = useState({ fullName: '', groupCode: '', email: '' });
  const [release, setRelease] = useState<RosterRow | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => [...new Set((data ?? []).map((r) => r.groupCode))].sort(), [data]);
  const rows = useMemo(() => (data ?? []).filter((r) => (!group || r.groupCode === group) && (!status || statusOf(r) === status) && matchesQuery(q, r.fullName, r.groupCode, r.email ?? '')), [data, q, group, status]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const cur = Math.min(page, pages);

  const openEdit = (r: RosterRow) => { setEdit(r); setForm({ fullName: r.fullName, groupCode: r.groupCode, email: r.email ?? '' }); };
  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try { await updateRosterEntry(edit.id, form); toast.success('Qeyd yeniləndi'); setEdit(null); reload(); }
    catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const doRelease = async () => {
    if (!release) return;
    setBusy(true);
    try { await releaseRosterEntry(release.id); toast.success('Qeyd azad edildi'); setRelease(null); reload(); }
    catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem_12rem]" role="search">
        <div className="relative"><TextField label="Axtarış" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="pl-10" /><Search className="pointer-events-none absolute bottom-3 left-3 size-5 text-muted" aria-hidden /></div>
        <SelectField label="Qrup" value={group} onChange={(e) => { setGroup(e.target.value); setPage(1); }}><option value="">Hamısı</option>{groups.map((g) => <option key={g} value={g}>{g}</option>)}</SelectField>
        <SelectField label="Vəziyyət" value={status} onChange={(e) => { setStatus(e.target.value as Status); setPage(1); }}>
          <option value="">Hamısı</option><option value="registered">Qeydiyyatdan keçib</option><option value="free">Keçməyib</option><option value="unlisted">Siyahıda yoxdur</option>
        </SelectField>
      </div>
      {loading ? <ListSkeleton /> : error ? <ErrorState message={error} onRetry={reload} /> : !rows.length ? <EmptyState title="Qeyd tapılmadı" /> : (
        <Card className="overflow-hidden">
          <div className="scroll-x"><table className="w-full min-w-[44rem] text-left text-sm">
            <caption className="sr-only">Tələbə siyahısı</caption>
            <thead className="bg-surface-2 text-muted"><tr><th scope="col" className="px-4 py-3">Ad</th><th scope="col" className="px-4 py-3">Qrup</th><th scope="col" className="px-4 py-3">E-poçt</th><th scope="col" className="px-4 py-3">Vəziyyət</th><th scope="col" className="px-4 py-3"><span className="sr-only">Əməliyyatlar</span></th></tr></thead>
            <tbody>{rows.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE).map((r) => {
              const st = statusOf(r);
              return (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-4 py-3 font-semibold">{r.fullName}</td>
                  <td className="px-4 py-3">{r.groupCode}</td>
                  <td className="px-4 py-3">{r.email ?? '—'}</td>
                  <td className="px-4 py-3">{st === 'registered' ? <Badge tone="brand">Qeydiyyatdan keçib</Badge> : st === 'unlisted' ? <Badge tone="accent">Siyahıda yoxdur</Badge> : <Badge>Keçməyib</Badge>}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Button size="sm" variant="secondary" onClick={() => openEdit(r)}>Düzəlt</Button>
                    {r.claimedBy && <Button size="sm" variant="ghost" className="ml-2 text-danger" onClick={() => setRelease(r)}>Azad et</Button>}
                  </td>
                </tr>);
            })}</tbody>
          </table></div>
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-muted"><span>{rows.length} qeyd</span>
            <div className="flex items-center gap-2"><Button size="sm" variant="secondary" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>Əvvəlki</Button><span>{cur} / {pages}</span><Button size="sm" variant="secondary" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Növbəti</Button></div></div>
        </Card>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Qeydi düzəlt">
        <div className="grid gap-4">
          <TextField label="Soyad Ad Ata adı" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <TextField label="Qrup" value={form.groupCode} onChange={(e) => setForm({ ...form, groupCode: e.target.value })} />
          <TextField label="Rəsmi e-poçt (boş ola bilər)" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          {edit?.claimedBy && <p className="text-sm text-muted">Tələbə qeydiyyatdan keçib: ad və qrup onun profilində də yenilənəcək.</p>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEdit(null)}>Ləğv et</Button><Button loading={busy} onClick={save}>Saxla</Button></div>
        </div>
      </Modal>
      <ConfirmDialog open={!!release} title="Qeyd azad edilsin?" confirmLabel="Azad et" loading={busy} onConfirm={doRelease} onClose={() => setRelease(null)}
        text={release ? `${release.fullName} qeydi hesabdan ayrılacaq və ad, qrup kilidi açılacaq. Hesab silinmir; başqa hesab bu qeydi götürə bilər, ona görə lazım olsa əvvəl səhv hesabı silin.` : ''} />
    </>
  );
}

function RosterStats() {
  const { data, loading, error, reload } = useAsync(() => rosterStats(), []);
  if (loading) return <ListSkeleton />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.length) return <EmptyState title="Siyahı boşdur" />;
  const total = data.reduce((a, g) => a + g.total, 0);
  const reg = data.reduce((a, g) => a + g.registered, 0);
  return (
    <Card className="overflow-hidden">
      <div className="scroll-x"><table className="w-full min-w-[32rem] text-left text-sm">
        <caption className="sr-only">Qrup üzrə qeydiyyat</caption>
        <thead className="bg-surface-2 text-muted"><tr><th scope="col" className="px-4 py-3">Qrup</th><th scope="col" className="px-4 py-3">Siyahıda</th><th scope="col" className="px-4 py-3">Qeydiyyatdan keçib</th><th scope="col" className="px-4 py-3">Keçməyib</th></tr></thead>
        <tbody>{data.map((g) => (
          <tr key={g.groupCode} className="border-t border-line"><td className="px-4 py-3 font-semibold">{g.groupCode}</td><td className="px-4 py-3">{g.total}</td><td className="px-4 py-3">{g.registered} ({Math.round((g.registered / Math.max(1, g.total)) * 100)}%)</td><td className="px-4 py-3">{g.total - g.registered}</td></tr>))}</tbody>
        <tfoot className="border-t border-line bg-surface-2 font-bold"><tr><td className="px-4 py-3">Cəmi</td><td className="px-4 py-3">{total}</td><td className="px-4 py-3">{reg}</td><td className="px-4 py-3">{total - reg}</td></tr></tfoot>
      </table></div>
    </Card>
  );
}

function RosterAttempts() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => listRosterAttempts(), []);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const clear = async () => {
    setBusy(true);
    try { await clearRosterAttempts(); toast.success('Jurnal təmizləndi'); setConfirm(false); reload(); }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };
  if (loading) return <ListSkeleton />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.length) return <EmptyState title="Rədd edilən cəhd yoxdur" text="Siyahıya uyğun gəlməyən qeydiyyat cəhdləri burada görünəcək." />;
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>Jurnalı təmizlə</Button></div>
      <Card className="overflow-hidden">
        <div className="scroll-x"><table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">Rədd edilən qeydiyyat cəhdləri</caption>
          <thead className="bg-surface-2 text-muted"><tr><th scope="col" className="px-4 py-3">Vaxt</th><th scope="col" className="px-4 py-3">Soyad Ad</th><th scope="col" className="px-4 py-3">Qrup</th><th scope="col" className="px-4 py-3">E-poçt</th></tr></thead>
          <tbody>{data.map((a) => (
            <tr key={a.id} className="border-t border-line"><td className="whitespace-nowrap px-4 py-3">{formatDateTime(a.createdAt)}</td><td className="px-4 py-3 font-semibold">{a.lastName} {a.firstName}</td><td className="px-4 py-3">{a.groupCode}</td><td className="px-4 py-3">{a.email}</td></tr>))}</tbody>
        </table></div>
      </Card>
      <ConfirmDialog open={confirm} title="Jurnal təmizlənsin?" text="Bütün rədd edilən cəhdlər silinəcək." confirmLabel="Təmizlə" loading={busy} onConfirm={clear} onClose={() => setConfirm(false)} />
    </>
  );
}

export function AdminRoster() {
  useSeo('Tələbə siyahısı (admin)', undefined, { noindex: true });
  const [tab, setTab] = useState<Tab>('list');
  const tabs: [Tab, string][] = [['list', 'Siyahı'], ['stats', 'Statistika'], ['attempts', 'Rədd edilən cəhdlər']];
  return (
    <>
      <PageHeader title="Tələbə siyahısı" text="Qeydiyyat üçün rəsmi siyahı, qeydiyyat vəziyyəti və rədd edilən cəhdlər." />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Bölmələr">
        {tabs.map(([k, label]) => <Button key={k} role="tab" aria-selected={tab === k} size="sm" variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>{label}</Button>)}
      </div>
      {tab === 'list' ? <RosterList /> : tab === 'stats' ? <RosterStats /> : <RosterAttempts />}
    </>
  );
}

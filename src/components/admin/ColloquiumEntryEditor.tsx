import { useRef, useState } from 'react';
import { Button, CheckField, Modal, SelectField, TextArea, TextField } from '@/components/ui';
import { useToast } from '@/components/Toast';
import type { ColloquiumStatus } from '@/lib/colloquium';
import { slotChanged, slotPayload, STATUS_LABEL, validateSlot, type SlotForm } from '@/lib/colloquiumAdmin';
import { updateColloquiumEntry, type AdminEntry } from '@/services/colloquium';
import { friendlyError } from '@/utils/errors';

const toForm = (e: AdminEntry): SlotForm => ({
  status: e.status, date: e.examDate ?? '', start: e.startTime ?? '', end: e.endTime ?? '', format: e.format ?? '', message: e.message ?? '',
});

function EditorBody({ entry, onClose, onSaved }: { entry: AdminEntry; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const initial = toForm(entry);
  const [form, setForm] = useState<SlotForm>(initial);
  const [applyGroup, setApplyGroup] = useState(false);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const errors = touched ? validateSlot(form) : {};
  const set = <K extends keyof SlotForm>(k: K, v: SlotForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const scheduled = form.status === 'scheduled';

  async function save() {
    setTouched(true);
    if (Object.keys(validateSlot(form)).length) return;
    setSaving(true);
    try {
      const n = await updateColloquiumEntry(entry.id, slotPayload(form), applyGroup);
      toast.success(n > 1 ? `${n} sətir yeniləndi.` : 'Sətir yeniləndi.');
      onSaved();
    } catch (e) { toast.error(friendlyError(e)); } finally { setSaving(false); }
  }

  return (
    <>
      <div className="mb-4 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
        <p className="break-words font-semibold">{entry.studentName}</p>
        <p className="break-words text-muted">{entry.groupCode} · {entry.subject}</p>
      </div>
      <div className="grid gap-4">
        <SelectField label="Status" value={form.status} onChange={(e) => set('status', e.target.value as ColloquiumStatus)}>
          {(Object.keys(STATUS_LABEL) as ColloquiumStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </SelectField>
        {scheduled && (
          <>
            <TextField label="Tarix" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} error={errors.date} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Başlanğıc" type="time" value={form.start} onChange={(e) => set('start', e.target.value)} error={errors.start} />
              <TextField label="Son" type="time" value={form.end} onChange={(e) => set('end', e.target.value)} error={errors.end} />
            </div>
            <p className="-mt-2 text-xs text-muted">Saat könüllüdür: boş qalsa tələbə «saat sonra elan olunacaq» görür.</p>
          </>
        )}
        <TextField label="Format (könüllü)" value={form.format} onChange={(e) => set('format', e.target.value)} maxLength={120} error={errors.format} hint="Məs.: Yazılı, Test, Şifahi" />
        {form.status === 'teacher' && (
          <TextArea label="Tələbəyə mesaj" rows={2} value={form.message} onChange={(e) => set('message', e.target.value)} maxLength={300} error={errors.message}
            hint="Boş qalsa: «Kollokvium müəllim tərəfindən keçiriləcək.»" />
        )}
        <CheckField label="Eyni qrup və fənn üzrə bütün tələbələrə tətbiq et" checked={applyGroup} onChange={(e) => setApplyGroup(e.target.checked)} />
        {applyGroup && <p role="note" className="-mt-2 rounded-xl border border-accent/40 bg-accent-soft px-3.5 py-2.5 text-xs">Dəyişiklik «{entry.groupCode}» qrupunda «{entry.subject}» fənni olan bütün tələbələrin sətrinə yazılacaq.</p>}
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
        <Button variant="secondary" onClick={onClose} className="w-full sm:w-auto">Ləğv et</Button>
        <Button onClick={() => void save()} loading={saving} disabled={!applyGroup && !slotChanged(initial, form)} className="w-full sm:w-auto">Yadda saxla</Button>
      </div>
    </>
  );
}

/** Admin: bir kollokvium sətrini (və ixtiyari olaraq eyni qrup + fənni) redaktə edir. */
export function ColloquiumEntryEditor({ entry, onClose, onSaved }: { entry: AdminEntry | null; onClose: () => void; onSaved: () => void }) {
  // Bağlanma animasiyası zamanı məzmun boş qalmasın deyə son sətir saxlanılır.
  const last = useRef<AdminEntry | null>(entry);
  if (entry) last.current = entry;
  const shown = entry ?? last.current;
  return (
    <Modal open={!!entry} onClose={onClose} title="Sətri redaktə et">
      {shown && <EditorBody key={shown.id} entry={shown} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

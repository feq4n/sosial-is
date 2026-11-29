import { SelectField } from '@/components/ui';
import { findGroup, groupsOfSpecialty, shiftLabel, specialtyFullLabel, specialties } from '@/data/timetable';
import { useSpecialties } from '@/services/specialties';

export interface Placement { specialty: string; group: string }
export interface PlacementErrors { specialty?: string; group?: string }

export interface PlacementRules { requireSpecialty: boolean; requireGroup: boolean }
/** Qrup ixtisasdan asılıdır: qrup məcburidirsə ixtisas da seçilməlidir. Standart: ikisi də məcburi. */
export const validatePlacement = (v: Placement, rules: PlacementRules = { requireSpecialty: true, requireGroup: true }): PlacementErrors => ({
  specialty: (rules.requireSpecialty || rules.requireGroup) && !v.specialty ? 'İxtisası seçin' : undefined,
  group: rules.requireGroup && v.specialty && !v.group ? 'Qrupu seçin' : undefined,
});

export const hasPlacementErrors = (e: PlacementErrors) => Boolean(e.specialty || e.group);

export function PlacementFields({ value, onChange, errors, disabled }: { value: Placement; onChange: (v: Placement) => void; errors?: PlacementErrors; disabled?: boolean }) {
  const inTimetable = new Set(specialties.map((s) => s.code));
  const list = useSpecialties().filter((s) => inTimetable.has(s.code));
  const options = value.specialty ? groupsOfSpecialty(value.specialty) : [];
  const g = findGroup(value.group);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="İxtisas" value={value.specialty} disabled={disabled} error={errors?.specialty} onChange={(e) => onChange({ specialty: e.target.value, group: '' })}>
          <option value="">İxtisası seçin</option>
          {list.map((s) => <option key={s.code} value={s.code}>{specialtyFullLabel(s.code)}</option>)}
        </SelectField>
        <SelectField label="Qrup" value={value.group} disabled={disabled || !value.specialty} error={errors?.group} onChange={(e) => onChange({ specialty: value.specialty, group: e.target.value })}>
          <option value="">{value.specialty ? 'Qrupu seçin' : 'Əvvəlcə ixtisası seçin'}</option>
          {options.map((x) => <option key={x.code} value={x.code}>{x.code}</option>)}
        </SelectField>
      </div>
      {value.specialty && <p className="break-words text-sm text-muted">Seçilmiş ixtisas: <strong className="text-ink">{specialtyFullLabel(value.specialty)}</strong></p>}
      {g && <p className="text-sm text-muted">Növbə: <strong className="text-ink">{shiftLabel(g.shift)}</strong></p>}
    </>
  );
}

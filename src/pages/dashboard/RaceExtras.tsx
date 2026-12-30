import { Button, Card, SelectField } from '@/components/ui';
import type { RaceExtra } from '@/services/race';

export function RaceSetup({ extra, watch, onSave }: { extra: RaceExtra; watch: boolean; onSave: (total: number, secs: number, watch: boolean) => void }) {
  return (
    <Card className="grid gap-3 p-4 sm:grid-cols-3">
      <SelectField label="Trek" value={extra.total} onChange={(e) => onSave(Number(e.target.value), extra.secs, watch)}>
        {[10, 20, 30].map((n) => <option key={n} value={n}>{n} sual</option>)}
      </SelectField>
      <SelectField label="Sual vaxtı" value={extra.secs} onChange={(e) => onSave(extra.total, Number(e.target.value), watch)}>
        {[10, 15, 20].map((n) => <option key={n} value={n}>{n} saniyə</option>)}
      </SelectField>
      <Button variant="secondary" className="self-end" aria-pressed={watch} onClick={() => onSave(extra.total, extra.secs, !watch)}>
        {watch ? '📽️ Müəllim rejimi açıqdır' : '📽️ Müəllim rejimi'}
      </Button>
    </Card>
  );
}

const POWERS = [['shield', '🛡️ Qalxan'], ['oil', '🛢️ Liderə yağ'], ['half', '✂️ 50/50']] as const;
export function RacePowers({ used, disabled, onUse, solo }: { solo: boolean; used: string[]; disabled: boolean; onUse: (kind: string) => void }) {
  return (
    <div className="my-3 grid grid-cols-3 gap-2">
      {POWERS.map(([kind, label]) => <Button key={kind} size="sm" variant="secondary" disabled={disabled || used.includes(kind) || (kind === 'oil' && solo)} onClick={() => onUse(kind)}>{label}</Button>)}
    </div>
  );
}

export function RaceReactions({ extra, names, onSend }: { extra: RaceExtra; names: { id: string; name: string }[]; onSend: (emoji: string) => void }) {
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex min-h-8 flex-wrap gap-2">
        {names.map((p) => {
          const x = extra.players[p.id];
          return x && (x.react || x.shield || x.slowed)
            ? <span key={p.id} className="duel-pop rounded-full bg-surface-2 px-3 py-1 text-sm text-ink">{p.name} {x.shield && '🛡️'}{x.slowed && '🛢️'} {x.react}</span> : null;
        })}
      </div>
      <div className="flex justify-center gap-2">
        {['😎', '🔥', '😭', '👏'].map((e) => <button key={e} type="button" className="size-11 rounded-full border border-line bg-surface text-xl active:scale-90" onClick={() => onSend(e)}>{e}</button>)}
      </div>
    </div>
  );
}

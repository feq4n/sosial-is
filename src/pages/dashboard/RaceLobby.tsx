import { cx } from '@/components/ui';
import type { RacePlayer } from '@/services/race';

// Sıra raceCar.ts içindəki CARS modelləri ilə eynidir.
const LOOKS = [['Mavi', '#3b82f6'], ['Qırmızı', '#ef4444'], ['Superkar', '#f97316'], ['GT', '#cbd5e1'], ['Qara', '#475569']] as const;
export const CAR_WHEEL = ['🏎️', '🏁', '⚡', '🏆', '🏎️', '🔥', '⏱️', '❓'];

/** Seçim bazada `avatar` sütununda saxlanır; seçilməyibsə sabit sıra ilə verilir. */
export function carOf(p: RacePlayer, all: RacePlayer[]) {
  if (/^[0-4]$/.test(p.avatar)) return Number(p.avatar);
  return Math.max(0, all.map((x) => x.id).sort().indexOf(p.id)) % LOOKS.length;
}

export function CarIcon({ car }: { car: number }) {
  return (
    <svg viewBox="0 0 64 28" className="mx-auto h-9 w-20" aria-hidden="true">
      <path d="M3 20v-6l11-3 9-7h17l10 8 11 2v6z" fill={LOOKS[car]![1]} />
      <path d="M22 11l5-4h11l6 5z" fill="#0f172a" opacity=".75" />
      {[16, 48].map((x) => <g key={x}><circle cx={x} cy="21" r="6" fill="#0f172a" /><circle cx={x} cy="21" r="2.5" fill="#e2e8f0" /></g>)}
    </svg>
  );
}

const NEED = [0, 0, 300, 1000, 2500];
export function CarPicker({ value, onPick, disabled, xp }: { xp: number; value: number; onPick: (i: number) => void; disabled: boolean }) {
  return (
    <section className="space-y-3">
      <h3 className="font-bold text-ink">Qaraj · {xp} XP</h3>
      <div className="flex snap-x gap-2 overflow-x-auto p-1" role="group" aria-label="Maşın seç">
        {LOOKS.map(([name], i) => (
          <button key={name} type="button" disabled={disabled || xp < NEED[i]!} aria-pressed={i === value} onClick={() => onPick(i)}
            className={cx('w-28 shrink-0 snap-start rounded-2xl border-2 p-3 text-sm font-bold text-ink transition-transform active:scale-95', i === value ? '-translate-y-0.5 border-brand bg-brand-soft' : 'border-line bg-surface')}>
            <CarIcon car={i} />{name}{xp < NEED[i]! && <span className="block text-xs text-muted">🔒 {NEED[i]} XP</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

export const NEONS = [['Maşın rəngi', ''], ['Bənövşəyi', '#d946ef'], ['Firuzəyi', '#22d3ee'], ['Qızılı', '#facc15']] as const;
const NEON_XP = [0, 150, 600, 1500];
export function NeonPicker({ xp, value, onPick }: { xp: number; value: number; onPick: (i: number) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Neon rəngi">
      {NEONS.map(([name, color], i) => (
        <button key={name} type="button" disabled={xp < NEON_XP[i]!} aria-pressed={i === value} onClick={() => onPick(i)}
          className={cx('min-h-11 rounded-full border-2 px-3 text-xs font-bold text-ink disabled:opacity-50', i === value ? 'border-brand bg-brand-soft' : 'border-line bg-surface')}
          style={color ? { boxShadow: `inset 0 -3px 0 ${color}` } : undefined}>
          {name}{xp < NEON_XP[i]! && ` 🔒 ${NEON_XP[i]}`}
        </button>
      ))}
    </div>
  );
}

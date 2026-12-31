import { Eye, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useTheme, type ThemePreference } from '@/context/ThemeContext';
import { setEyeMode, useEyeMode } from '@/lib/eyeMode';
import { cx } from '@/components/ui';
import { useFeatures } from '@/services/siteConfig';

const options: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Açıq', icon: Sun },
  { value: 'dark', label: 'Tünd', icon: Moon },
  { value: 'system', label: 'Sistem', icon: Monitor },
];

/** Light / Dark / System seçimi. Dar ekranda tək düymə (ardıcıl keçid), geniş ekranda üç düymə. Seçim brauzerdə saxlanılır. */
export function ThemeToggle({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme();
  const { themeToggle } = useFeatures();
  const idx = Math.max(0, options.findIndex((o) => o.value === preference));
  const current = options[idx];
  const next = options[(idx + 1) % options.length];
  const CurrentIcon = current.icon;
  const eye = useEyeMode();
  const eyeButton = (
    <button type="button" onClick={() => setEyeMode(!eye)} aria-pressed={eye} aria-label="Göz rahatlığı rejimi" title="Göz rahatlığı rejimi"
      className={cx('grid size-11 shrink-0 place-items-center rounded-xl border border-line transition active:scale-95', eye ? 'bg-brand-soft text-brand' : 'bg-surface text-muted hover:bg-surface-2')}>
      <Eye className="size-5" aria-hidden />
    </button>
  );
  if (!themeToggle) return eyeButton;
  return (
    <>
      {eyeButton}
      <button type="button" onClick={() => setPreference(next.value)} aria-label={`Tema: ${current.label}. Dəyişmək üçün basın: ${next.label}`} title={`Tema: ${current.label}`}
        className={cx('grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-brand transition hover:bg-surface-2 active:scale-95 sm:hidden', className)}>
        <CurrentIcon className="size-5" aria-hidden />
      </button>
      <div role="radiogroup" aria-label="Tema" className={cx('hidden h-11 items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5 sm:inline-flex', className)}>
        {options.map(({ value, label, icon: Icon }) => {
          const on = preference === value;
          return (
            <button key={value} type="button" role="radio" aria-checked={on} aria-label={label} title={label} onClick={() => setPreference(value)}
              className={cx('relative grid size-9 place-items-center rounded-[0.6rem] transition after:absolute after:-inset-1 after:content-[\'\']', on ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-surface-2 hover:text-ink')}>
              <Icon className="size-4.5" aria-hidden />
            </button>
          );
        })}
      </div>
    </>
  );
}

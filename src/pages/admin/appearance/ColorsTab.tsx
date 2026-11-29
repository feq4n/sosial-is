import { useEffect, useState } from 'react';
import { AlertTriangle, Check, RotateCcw, Wand2 } from 'lucide-react';
import { Button, CheckField } from '@/components/ui';
import { contrast, isHex, normalizeHex } from '@/lib/color';
import { CONTRAST_PAIRS, PRESETS, paletteFromBrand } from '@/lib/palette';
import { DEFAULT_DARK, DEFAULT_LIGHT, TOKENS, TOKEN_GROUPS, TOKEN_KEYS, type TokenKey } from '@/lib/siteConfig';
import { Panel, type TabProps } from './shared';

type Mode = 'light' | 'dark';

function ColorRow({ label, value, overridden, onChange, onReset }: { label: string; value: string; overridden: boolean; onChange: (v: string) => void; onReset: () => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div className="flex items-center gap-2.5">
      <input type="color" aria-label={`${label}: rəng seçimi`} value={normalizeHex(value)} onChange={(e) => onChange(normalizeHex(e.target.value))}
        className="size-10 shrink-0 cursor-pointer rounded-lg border border-field-line bg-field p-0.5" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{label}</p>
        <input aria-label={`${label}: hex kod`} value={text} spellCheck={false} maxLength={7}
          onChange={(e) => { setText(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(normalizeHex(e.target.value)); }}
          onBlur={() => { if (isHex(text)) onChange(normalizeHex(text)); setText(isHex(text) ? normalizeHex(text) : value); }}
          className={`mt-0.5 w-28 rounded-md border bg-field px-2 py-1 font-mono text-xs ${isHex(text) ? 'border-field-line' : 'border-danger'}`} />
      </div>
      {overridden && <button type="button" onClick={onReset} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink [@media(pointer:coarse)]:size-11" aria-label={`${label}: standarta qaytar`} title="Standarta qaytar"><RotateCcw className="size-4" aria-hidden /></button>}
    </div>
  );
}

/** Kiçik canlı nümunə: seçilmiş tema rejiminin rəngləri bu bloka inline tətbiq olunur (saytın qalanından asılı deyil). */
function Preview({ t }: { t: Record<TokenKey, string> }) {
  return (
    <div role="img" aria-label="Rəng nümunəsi" style={{ background: t.bg, color: t.ink, borderColor: t.line }} className="grid gap-3 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-3">
        <strong style={{ color: t.ink }}>Başlıq nümunəsi</strong>
        <span style={{ background: t['brand-soft'], color: t.brand }} className="rounded-full px-2.5 py-0.5 text-xs font-semibold">Nişan</span>
      </div>
      <div style={{ background: t.surface, borderColor: t.line }} className="rounded-lg border p-3 text-sm">
        <p>Kart daxilində əsas mətn.</p>
        <p style={{ color: t.muted }}>İkinci dərəcəli mətn və izahlar.</p>
        <p><span style={{ color: t.brand }} className="font-semibold underline">Keçid mətni</span></p>
        <input readOnly placeholder="Sahə nümunəsi" style={{ background: t.field, borderColor: t['field-line'], color: t.ink }} className="mt-2 w-full rounded-lg border px-3 py-1.5 text-sm" />
      </div>
      <div className="flex flex-wrap gap-2 text-sm font-semibold">
        <span style={{ background: t.brand, color: t['brand-ink'] }} className="rounded-lg px-3 py-1.5">Əsas düymə</span>
        <span style={{ background: t['surface-2'], color: t.ink }} className="rounded-lg px-3 py-1.5">İkinci</span>
        <span style={{ background: t.danger, color: t['danger-ink'] }} className="rounded-lg px-3 py-1.5">Sil</span>
      </div>
      <div className="grid gap-1.5 text-xs font-semibold">
        <span style={{ background: t['warn-soft'], color: t.warn, border: `1px solid ${t['warn-line']}` }} className="rounded-md px-2 py-1">Xəbərdarlıq: vacib elan</span>
        <span style={{ background: t['success-soft'], color: t.success }} className="rounded-md px-2 py-1">Uğurlu əməliyyat</span>
        <span style={{ background: t['danger-soft'], color: t.danger }} className="rounded-md px-2 py-1">Xəta mesajı</span>
        <span style={{ background: t['accent-soft'], color: t['accent-ink'] }} className="rounded-md px-2 py-1">Vurğu bloku</span>
      </div>
    </div>
  );
}

export function ColorsTab({ draft, update }: TabProps) {
  const [mode, setMode] = useState<Mode>('light');
  const defaults = mode === 'light' ? DEFAULT_LIGHT : DEFAULT_DARK;
  const overrides = draft.theme[mode];
  const eff = { ...defaults, ...overrides } as Record<TokenKey, string>;
  const [auto, setAuto] = useState(eff.brand);

  const setToken = (k: TokenKey, v: string) => update((d) => ({ ...d, theme: { ...d.theme, [mode]: { ...d.theme[mode], [k]: v } } }));
  const resetToken = (k: TokenKey) => update((d) => { const m = { ...d.theme[mode] }; delete m[k]; return { ...d, theme: { ...d.theme, [mode]: m } }; });
  const resetMode = () => update((d) => ({ ...d, theme: { ...d.theme, [mode]: {} } }));
  const applyPalette = (brand: string | null) => update((d) => {
    if (!brand) return { ...d, theme: { ...d.theme, light: {}, dark: {} } };
    const p = paletteFromBrand(brand);
    return { ...d, theme: { ...d.theme, light: { ...d.theme.light, ...p.light }, dark: { ...d.theme.dark, ...p.dark } } };
  });

  const checks = CONTRAST_PAIRS.map(([fg, bg, label]) => ({ label, ratio: contrast(eff[fg], eff[bg]) }));
  const overriddenCount = TOKEN_KEYS.filter((k) => overrides[k]).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="grid gap-6">
        <Panel title="Hazır rəng sxemləri" text="Bir kliklə həm açıq, həm tünd tema üçün uyğun palitra yaradılır. Sonra istənilən rəngi aşağıda ayrıca dəyişə bilərsiniz.">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => applyPalette(p.brand)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold transition hover:bg-surface-2">
                <span aria-hidden className="size-4 rounded-full border border-line" style={{ background: p.brand ?? DEFAULT_LIGHT.brand }} />{p.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
            <div className="grid gap-1.5">
              <label htmlFor="auto-brand" className="text-sm font-semibold">Öz əsas rənginiz</label>
              <div className="flex items-center gap-2">
                <input id="auto-brand" type="color" value={normalizeHex(auto)} onChange={(e) => setAuto(e.target.value)} className="size-11 cursor-pointer rounded-lg border border-field-line bg-field p-0.5" />
                <span className="font-mono text-sm text-muted">{normalizeHex(auto)}</span>
              </div>
            </div>
            <Button variant="secondary" onClick={() => applyPalette(auto)}><Wand2 className="size-4" aria-hidden />Palitranı yarat</Button>
          </div>
        </Panel>

        <Panel title="Rənglər" text="Dəyişdirdiyiniz rənglər “Yadda saxla” düyməsinə qədər yalnız sizə canlı göstərilir.">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="radiogroup" aria-label="Tema rejimi" className="inline-flex rounded-xl border border-line bg-surface p-0.5">
              {(['light', 'dark'] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                  className={`min-h-10 rounded-[0.6rem] px-4 text-sm font-semibold transition ${mode === m ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink'}`}>
                  {m === 'light' ? 'Açıq tema' : 'Tünd tema'}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={resetMode} disabled={!overriddenCount}><RotateCcw className="size-4" aria-hidden />Bu rejimi standarta qaytar{overriddenCount ? ` (${overriddenCount})` : ''}</Button>
          </div>
          <CheckField label="Rənglər və forma kabinet və admin panelinə də tətbiq olunsun" checked={draft.theme.applyToPanel}
            onChange={(e) => update((d) => ({ ...d, theme: { ...d.theme, applyToPanel: e.target.checked } }))} />
          {TOKEN_GROUPS.map((g) => (
            <fieldset key={g} className="grid gap-3 border-t border-line pt-4">
              <legend className="eyebrow float-left mb-1 w-full">{g}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {TOKENS.filter((x) => x.group === g).map((x) => (
                  <ColorRow key={`${mode}-${x.key}`} label={x.label} value={eff[x.key]} overridden={Boolean(overrides[x.key])}
                    onChange={(v) => setToken(x.key, v)} onReset={() => resetToken(x.key)} />
                ))}
              </div>
            </fieldset>
          ))}
        </Panel>
      </div>

      <div className="grid h-fit gap-6 lg:sticky lg:top-28">
        <Panel title={mode === 'light' ? 'Nümunə: açıq tema' : 'Nümunə: tünd tema'}>
          <Preview t={eff} />
        </Panel>
        <Panel title="Oxunaqlılıq yoxlaması" text="Mətn və fon arasında kontrast 4.5 və ya daha çox olmalıdır (WCAG AA).">
          <ul className="grid gap-2 text-sm">
            {checks.map((c) => {
              const ok = c.ratio >= 4.5;
              return (
                <li key={c.label} className="flex items-start gap-2">
                  {ok ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-label="Yaxşı" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-label="Zəif" />}
                  <span className="min-w-0 flex-1">{c.label}</span>
                  <span className={`tabular font-mono text-xs ${ok ? 'text-muted' : 'font-bold text-warn'}`}>{c.ratio.toFixed(1)}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}


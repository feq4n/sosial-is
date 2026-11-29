import { CheckField, SelectField } from '@/components/ui';
import { DEFAULT_CONTAINER, FONTS, MODE_OPTIONS, RADIUS_OPTIONS, SHADOW_OPTIONS, type ModeKey, type RadiusKey, type ShadowKey, type ThemeConfig } from '@/lib/siteConfig';
import { Panel, type TabProps } from './shared';

const fontOptions = Object.entries(FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>);

export function LookTab({ draft, update }: TabProps) {
  const t = draft.theme;
  const set = (patch: Partial<ThemeConfig>) => update((d) => ({ ...d, theme: { ...d.theme, ...patch } }));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Şriftlər" text="Şriftlər Google Fonts-dan yüklənir (Azərbaycan hərfləri dəstəklənir). Sistem şrifti ən sürətlidir.">
        <SelectField label="Əsas mətn şrifti" value={t.fontSans} onChange={(e) => set({ fontSans: e.target.value })}>
          <option value="">Standart (Manrope)</option>{fontOptions}
        </SelectField>
        <SelectField label="Başlıq şrifti" value={t.fontDisplay} onChange={(e) => set({ fontDisplay: e.target.value })}>
          <option value="">Standart (Bricolage Grotesque)</option>{fontOptions}
        </SelectField>
        <div className="grid gap-1.5">
          <label htmlFor="font-scale" className="text-sm font-semibold">Şrift ölçüsü: {t.fontScale}%</label>
          <input id="font-scale" type="range" min={85} max={130} step={5} value={t.fontScale} onChange={(e) => set({ fontScale: Number(e.target.value) })} className="accent-[var(--brand)]" />
          <p className="text-xs text-muted">Bütün mətn, düymə və boşluqlar mütənasib dəyişir. Standart 100%.</p>
        </div>
      </Panel>

      <Panel title="Forma və düzülüş">
        <SelectField label="Künclərin yumrulaşması" value={t.radius} onChange={(e) => set({ radius: e.target.value as RadiusKey })}>
          {RADIUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </SelectField>
        <SelectField label="Kölgələr" value={t.shadow} onChange={(e) => set({ shadow: e.target.value as ShadowKey })}>
          {SHADOW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </SelectField>
        <div className="grid gap-1.5">
          <label htmlFor="container-w" className="text-sm font-semibold">Geniş səhifələrin eni: {t.containerWidth}px</label>
          <input id="container-w" type="range" min={960} max={1920} step={40} value={t.containerWidth} onChange={(e) => set({ containerWidth: Number(e.target.value) })} className="accent-[var(--brand)]" />
          <p className="text-xs text-muted">Standart {DEFAULT_CONTAINER}px. Ana səhifə, footer və yuxarı panelin maksimal eni.</p>
        </div>
        <CheckField label="Hərəkət effektləri (animasiyalar) aktiv olsun" checked={t.animations} onChange={(e) => set({ animations: e.target.checked })} />
        <CheckField label="Ana səhifənin girişində nöqtəli naxış göstərilsin" checked={t.heroPattern} onChange={(e) => set({ heroPattern: e.target.checked })} />
      </Panel>

      <Panel title="Tema rejimi">
        <SelectField label="İlk ziyarətdə tema" value={t.defaultMode} onChange={(e) => set({ defaultMode: e.target.value as ModeKey })} hint="İstifadəçi özü açıq/tünd seçibsə onun seçimi qalır.">
          {MODE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </SelectField>
      </Panel>
    </div>
  );
}

import { TEXT_BY_KEY } from '@/config/texts';
import { CONFIG_KEYS, HOME_SECTION_LABELS, SOCIAL_PLATFORMS, TEMPLATE_BY_KEY, TOKENS, configToRows, type ConfigKey, type SiteConfig } from '@/lib/siteConfig';
import { formatDateTime } from '@/utils/format';

/** İki konfiqurasiya arasındakı bir fərq: “Elan zolağı: aktiv → söndürülüb”. */
export interface DiffItem { key: ConfigKey; label: string; from: string; to: string }

const TOKEN_LABEL = new Map<string, string>(TOKENS.map((t) => [t.key, t.label]));

const THEME_LABELS: Record<string, string> = {
  applyToPanel: 'Rənglər kabinet və panelə də tətbiq olunsun', fontSans: 'Əsas şrift', fontDisplay: 'Başlıq şrifti', fontScale: 'Şrift ölçüsü (%)',
  radius: 'Künc yuvarlaqlığı', shadow: 'Kölgə', containerWidth: 'Məzmun eni (px)', animations: 'Animasiyalar', heroPattern: 'Ana səhifə naxışı', defaultMode: 'Standart rejim',
};
const FEATURE_LABELS: Record<string, string> = {
  registration: 'Qeydiyyat', chatWidget: 'Söhbət çatı', themeToggle: 'Tema düyməsi', installPrompt: 'Quraşdırma təklifi', topStrip: 'Üst zolaq',
  stickyHeader: 'Sabit başlıq', footerInstitutionCard: 'Footer qurum kartı',
};
const BANNER_LABELS: Record<string, string> = { enabled: 'Elan zolağı', text: 'Elan zolağı: mətn', url: 'Elan zolağı: keçid', tone: 'Elan zolağı: rəng', startsAt: 'Elan zolağı: başlama vaxtı', endsAt: 'Elan zolağı: bitmə vaxtı' };
const MAINT_LABELS: Record<string, string> = { enabled: 'Texniki iş rejimi', title: 'Texniki iş: başlıq', message: 'Texniki iş: mətn' };
const BRANDING_LABELS: Record<string, string> = { logoUrl: 'Loqo', faviconUrl: 'Favicon', orgName: 'Qurumun adı', topStripText: 'Üst zolağın mətni', showSiteName: 'Sayt adı görünsün', logoShape: 'Loqo forması' };
const HOME_LABELS: Record<string, string> = {
  showInstitutionChip: 'Qurum nişanı', showTodayPanel: '“Bu gün” paneli', showStats: 'Statistika',
  'counts.announcements': 'Elan sayı', 'counts.materials': 'Material sayı', 'counts.events': 'Tədbir sayı',
  'hero.mode': 'Ana səhifə fonu: növ', 'hero.imageUrl': 'Ana səhifə fonu: şəkil', 'hero.from': 'Ana səhifə fonu: ilk rəng', 'hero.to': 'Ana səhifə fonu: son rəng', 'hero.angle': 'Ana səhifə fonu: bucaq', 'hero.overlay': 'Ana səhifə fonu: qaranlıq qat',
};
const AUTH_LABELS: Record<string, string> = { allowedDomains: 'İcazəli e-poçt domenləri', requireSpecialty: 'İxtisas məcburidir', requireGroup: 'Qrup məcburidir' };
const AI_LABELS: Record<string, string> = { name: 'AI adı', greeting: 'AI salamlama', samples: 'AI nümunə suallar', tone: 'AI tonu' };
const SEO_LABELS: Record<string, string> = { ogImageUrl: 'Paylaşım şəkli (og-image)' };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Dəyəri qısa, oxunaqlı mətnə çevirir (boş = “standart”, mənfi/müsbət = “söndürülüb/aktiv”). */
export function fmtValue(v: unknown): string {
  if (v === undefined || v === null || v === '') return 'standart';
  if (typeof v === 'boolean') return v ? 'aktiv' : 'söndürülüb';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    if (ISO_RE.test(v)) return formatDateTime(v) || v;
    return v.length > 80 ? `${v.slice(0, 77)}…` : v;
  }
  return JSON.stringify(v).slice(0, 80);
}

function leafLabel(key: ConfigKey, path: string[]): string {
  const rest = path.slice(1);
  const dotted = rest.join('.');
  switch (key) {
    case 'theme': {
      if (rest[0] === 'light' || rest[0] === 'dark') return `Rəng (${rest[0] === 'light' ? 'açıq' : 'tünd'} rejim): ${TOKEN_LABEL.get(rest[1]) ?? rest[1]}`;
      return THEME_LABELS[dotted] ?? dotted;
    }
    case 'texts': return `Mətn: ${TEXT_BY_KEY.get(rest[0])?.label ?? rest[0]}`;
    case 'templates': { const t = TEMPLATE_BY_KEY.get(rest[0]); return t ? `Bildiriş şablonu: ${t.group} / ${t.label}` : `Bildiriş şablonu: ${rest[0]}`; }
    case 'features':
      if (rest[0] === 'banner') return BANNER_LABELS[rest[1]] ?? dotted;
      if (rest[0] === 'maintenance') return MAINT_LABELS[rest[1]] ?? dotted;
      return FEATURE_LABELS[dotted] ?? dotted;
    case 'branding': return BRANDING_LABELS[dotted] ?? dotted;
    case 'home': return HOME_LABELS[dotted] ?? dotted;
    case 'auth': return AUTH_LABELS[dotted] ?? dotted;
    case 'ai': return AI_LABELS[dotted] ?? dotted;
    case 'seo': return rest[0] === 'pages' ? `SEO (${rest[1]}): ${rest[2]}` : SEO_LABELS[dotted] ?? dotted;
    case 'categories': return `Kateqoriya (${rest[0] === 'announcements' ? 'elan' : 'tədbir'}) ${rest[1]}: ${rest[2] === 'tone' ? 'rəng' : 'ad'}`;
    default: return dotted || CONFIG_KEY_LABELS_FALLBACK[key];
  }
}
const CONFIG_KEY_LABELS_FALLBACK: Record<ConfigKey, string> = {
  theme: 'Rənglər', texts: 'Mətnlər', nav: 'Menyu', home: 'Ana səhifə', features: 'Funksiyalar', branding: 'Brend', custom_css: 'Xüsusi CSS',
  seo: 'SEO', categories: 'Kateqoriyalar', schedule: 'Zəng cədvəli', auth: 'Qeydiyyat qaydaları', ai: 'Sosial İş AI', templates: 'Bildiriş şablonları',
};

/** Siyahı elementinin adı (menyu, sürətli keçid, sosial şəbəkə, ana səhifə bölməsi). */
function itemName(key: ConfigKey, item: Record<string, unknown>): string {
  const id = String(item.id ?? '');
  if (key === 'home' && id in HOME_SECTION_LABELS) return HOME_SECTION_LABELS[id as keyof typeof HOME_SECTION_LABELS];
  if (key === 'features' && typeof item.text === 'string') return item.text.slice(0, 40) || id;
  if (key === 'branding' && typeof item.platform === 'string') return SOCIAL_PLATFORMS[item.platform as keyof typeof SOCIAL_PLATFORMS] ?? item.platform;
  return String(item.label ?? item.title ?? id);
}
const listTitle = (key: ConfigKey, path: string[]): string => {
  const p = path.slice(1).join('.');
  if (key === 'nav') return 'Menyu';
  if (key === 'home') return p === 'sections' ? 'Ana səhifə bölməsi' : 'Sürətli keçid';
  if (key === 'branding') return 'Sosial şəbəkə';
  if (key === 'features') return 'Planlanmış zolaq';
  if (key === 'schedule') return 'Zəng';
  return p;
};
const FIELD_LABELS: Record<string, string> = { enabled: 'aktiv', tone: 'rəng', startsAt: 'başlama vaxtı', endsAt: 'bitmə vaxtı', label: 'ad', title: 'başlıq', text: 'mətn', to: 'keçid', visible: 'görünür', icon: 'ikon', url: 'keçid', platform: 'şəbəkə', start: 'başlama', end: 'bitmə' };

function walk(key: ConfigKey, a: unknown, b: unknown, path: string[], out: DiffItem[]): void {
  if (sameJson(a, b)) return;

  if (Array.isArray(a) || Array.isArray(b)) {
    const A = Array.isArray(a) ? a : [], B = Array.isArray(b) ? b : [];
    const byId = [...A, ...B].every((x) => isObj(x) && typeof x.id === 'string');
    if (byId && (A.length || B.length)) {
      const ma = new Map((A as Record<string, unknown>[]).map((x) => [x.id as string, x]));
      const mb = new Map((B as Record<string, unknown>[]).map((x) => [x.id as string, x]));
      const title = listTitle(key, path);
      for (const [id, x] of mb) if (!ma.has(id)) out.push({ key, label: `${title}: ${itemName(key, x)}`, from: '—', to: 'əlavə olundu' });
      for (const [id, x] of ma) if (!mb.has(id)) out.push({ key, label: `${title}: ${itemName(key, x)}`, from: 'var idi', to: 'silindi' });
      for (const [id, x] of mb) {
        const o = ma.get(id);
        if (!o) continue;
        for (const f of new Set([...Object.keys(o), ...Object.keys(x)])) {
          if (f === 'id' || sameJson(o[f], x[f])) continue;
          out.push({ key, label: `${title} “${itemName(key, x)}”: ${FIELD_LABELS[f] ?? f}`, from: fmtValue(o[f]), to: fmtValue(x[f]) });
        }
      }
      const common = (list: Record<string, unknown>[], other: Map<string, unknown>) => list.map((x) => x.id as string).filter((id) => other.has(id));
      if (!sameJson(common(A as Record<string, unknown>[], mb), common(B as Record<string, unknown>[], ma))) out.push({ key, label: `${title}: sıra`, from: 'əvvəlki', to: 'dəyişdi' });
      return;
    }
    // sadə siyahı (domenlər, nümunə suallar) və ya zəng cədvəli
    const sa = A.map((x) => (isObj(x) ? JSON.stringify(x) : String(x))), sb = B.map((x) => (isObj(x) ? JSON.stringify(x) : String(x)));
    const added = sb.filter((x) => !sa.includes(x)), removed = sa.filter((x) => !sb.includes(x));
    const label = leafLabel(key, path);
    if (key === 'schedule') { out.push({ key, label: 'Zəng cədvəli', from: `${A.length} dərs`, to: `${B.length} dərs (dəyişdirildi)` }); return; }
    if (added.length || removed.length) out.push({ key, label, from: removed.length ? `çıxarıldı: ${removed.join(', ')}` : '—', to: added.length ? `əlavə olundu: ${added.join(', ')}` : '—' });
    else out.push({ key, label: `${label}: sıra`, from: 'əvvəlki', to: 'dəyişdi' });
    return;
  }

  if (isObj(a) || isObj(b)) {
    const oa = isObj(a) ? a : {}, ob = isObj(b) ? b : {};
    for (const k of new Set([...Object.keys(oa), ...Object.keys(ob)])) walk(key, oa[k], ob[k], [...path, k], out);
    return;
  }
  out.push({ key, label: leafLabel(key, path), from: fmtValue(a), to: fmtValue(b) });
}

/** `before` → `after`: hansı tənzimləmələr dəyişib (bölmə sırası ilə). */
export function diffConfig(before: SiteConfig, after: SiteConfig): DiffItem[] {
  const ra = configToRows(before), rb = configToRows(after);
  const out: DiffItem[] = [];
  for (const key of CONFIG_KEYS) {
    if (sameJson(ra[key], rb[key])) continue;
    if (key === 'custom_css') { out.push({ key, label: 'Xüsusi CSS', from: `${before.css.length} simvol`, to: `${after.css.length} simvol` }); continue; }
    if (key === 'nav') { walk(key, (ra.nav as { items: unknown }).items, (rb.nav as { items: unknown }).items, [key], out); continue; }
    walk(key, ra[key], rb[key], [key], out);
  }
  return out;
}

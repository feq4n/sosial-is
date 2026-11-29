import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { Button, ConfirmDialog, ErrorBanner } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { DEFAULT_CONFIG, exportConfig, importConfig, type SiteConfig } from '@/lib/siteConfig';
import { saveBlob } from '@/utils/download';
import { Panel, selectCls, type TabProps } from './shared';

export function AdvancedTab({ draft, update, setDraftAll }: TabProps & { setDraftAll: (c: SiteConfig) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    try { setDraftAll(importConfig(await f.text())); toast.success('Fayl yükləndi. Yoxlayın və “Yadda saxla” düyməsinə basın.'); }
    catch { setErr('Fayl düzgün tənzimləmə faylı deyil.'); }
    if (ref.current) ref.current.value = '';
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <Panel title="Xüsusi CSS" text="Üst səviyyə istifadəçilər üçün: bütün saytın görünüşünü CSS ilə dəyişin. Səhv yazılan qayda sayta zərər vermir, sadəcə tətbiq olunmur. @import qadağandır.">
          <textarea aria-label="Xüsusi CSS" rows={12} spellCheck={false} maxLength={20000} value={draft.css} onChange={(e) => update((d) => ({ ...d, css: e.target.value }))}
            placeholder={'.eyebrow { letter-spacing: 0.2em; }\nh1 { text-transform: uppercase; }'} className={`${selectCls} resize-y font-mono text-sm`} />
          <p className="text-xs text-muted">{draft.css.length} / 20000 simvol</p>
        </Panel>
      </div>
      <Panel title="Ehtiyat nüsxə" text="Bütün tənzimləmələri fayl kimi yükləyin və ya başqa saytda/sonra geri yükləyin.">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void saveBlob('sayt-tenzimlemeleri.json', new Blob([exportConfig(draft)], { type: 'application/json' }))}><Download className="size-4" aria-hidden />Yüklə (JSON)</Button>
          <input ref={ref} type="file" accept="application/json,.json" className="sr-only" aria-label="Tənzimləmə faylı seç" onChange={(e) => void doImport(e.target.files?.[0])} />
          <Button variant="secondary" onClick={() => ref.current?.click()}><Upload className="size-4" aria-hidden />Fayldan yüklə</Button>
        </div>
        {err && <ErrorBanner>{err}</ErrorBanner>}
      </Panel>
      <Panel title="Hər şeyi sıfırla" text="Rəng, şrift, mətn, menyu, ana səhifə, funksiya və brend tənzimləmələri standarta qayıdır (saxlamaq üçün düyməyə basmalısınız). Saxladıqdan sonra “Tarixçə” bölməsindən köhnə vəziyyətə bir kliklə qayıda bilərsiniz.">
        <div><Button variant="danger" onClick={() => setConfirm(true)}><RotateCcw className="size-4" aria-hidden />Standarta qaytar</Button></div>
      </Panel>
      <ConfirmDialog open={confirm} title="Hər şey standarta qayıtsın?" text="Qaralamadakı bütün tənzimləmələr silinəcək. Yadda saxlamasanız, saytda heç nə dəyişmir." confirmLabel="Standarta qaytar"
        onClose={() => setConfirm(false)} onConfirm={() => { setDraftAll(DEFAULT_CONFIG); setConfirm(false); }} />
    </div>
  );
}

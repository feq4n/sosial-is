type FsEl = HTMLElement & { webkitRequestFullscreen?: () => unknown };
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => unknown };
export const fsElement = () => document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement;
// Brauzer icazə verməsə (məsələn, iPhone Safari) test adi rejimdə davam edir
export function fsSet(on: boolean) {
  if (on === !!fsElement()) return;
  const el = document.documentElement as FsEl, doc = document as FsDoc;
  try {
    const run = on ? el.requestFullscreen ?? el.webkitRequestFullscreen : doc.exitFullscreen ?? doc.webkitExitFullscreen;
    void Promise.resolve(run?.call(on ? el : doc)).catch(() => {});
  } catch { /* dəstəklənmir */ }
}

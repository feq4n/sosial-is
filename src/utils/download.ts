type StandaloneNavigator = Navigator & { standalone?: boolean };

export async function saveBlob(name: string, blob: Blob) {
  const nav = navigator as StandaloneNavigator;
  if (nav.standalone === true && typeof File !== 'undefined' && typeof nav.canShare === 'function') {
    const file = new File([blob], name, { type: blob.type });
    if (nav.canShare({ files: [file] })) {
      try { await nav.share({ files: [file] }); return; } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return; }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

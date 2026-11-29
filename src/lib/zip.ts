/**
 * Minimal ZIP oxuyucu/yazıcı (.xlsx üçün). jszip (~30 KB gzip) əvəzinə brauzerin öz DecompressionStream-i ilə.
 *   * Oxu: saxlanmış (0) və deflate (8) üsulları; ZIP64 və şifrəli arxivlər dəstəklənmir.
 *   * Yaz: sıxmadan (store); .xlsx faylları kiçikdir, Excel bunu problemsiz açır.
 */
export class ZipError extends Error {}

const SIG_EOCD = 0x06054b50, SIG_CEN = 0x02014b50, SIG_LOC = 0x04034b50;
const enc = new TextEncoder();
const dec = new TextDecoder();

interface Entry { method: number; compSize: number; size: number; offset: number }
export interface ZipReader {
  has(path: string): boolean;
  /** Açılmış (elan edilmiş) ölçü; yoxdursa null. Zip bombasından qorunmaq üçün açmazdan əvvəl yoxlanır. */
  size(path: string): number | null;
  bytes(path: string): Promise<Uint8Array | null>;
  text(path: string): Promise<string | null>;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new ZipError('Brauzer bu fayl formatını açmağı dəstəkləmir.');
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter();
  void w.write(data as BufferSource).then(() => w.close()).catch(() => undefined);
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

export function readZip(buf: Uint8Array): ZipReader {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (v.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
  if (eocd < 0) throw new ZipError('zip-invalid');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw new ZipError('zip64-unsupported');
  const entries = new Map<string, Entry>();
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || v.getUint32(p, true) !== SIG_CEN) throw new ZipError('zip-invalid');
    const flags = v.getUint16(p + 8, true);
    if (flags & 1) throw new ZipError('zip-encrypted');
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, { method: v.getUint16(p + 10, true), compSize: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), offset: v.getUint32(p + 42, true) });
    p += 46 + nameLen + extraLen + commentLen;
  }
  const bytes = async (path: string) => {
    const e = entries.get(path);
    if (!e) return null;
    if (e.offset + 30 > buf.length || v.getUint32(e.offset, true) !== SIG_LOC) throw new ZipError('zip-invalid');
    const start = e.offset + 30 + v.getUint16(e.offset + 26, true) + v.getUint16(e.offset + 28, true);
    const raw = buf.subarray(start, start + e.compSize);
    if (e.method === 0) return raw;
    if (e.method === 8) return inflateRaw(raw);
    throw new ZipError('zip-method-unsupported');
  };
  return { has: (p) => entries.has(p), size: (p) => entries.get(p)?.size ?? null, bytes, text: async (p) => { const b = await bytes(p); return b ? dec.decode(b) : null; } };
}

let table: Uint32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Fayl adı → mətn; sıxmadan ZIP qaytarır. */
export function writeZip(files: Record<string, string>): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameB = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const loc = new Uint8Array(30 + nameB.length);
    const lv = new DataView(loc.buffer);
    lv.setUint32(0, SIG_LOC, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); // UTF-8 ad
    lv.setUint16(10, 0, true); lv.setUint16(12, 0x21, true); // 1980-01-01
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, nameB.length, true);
    loc.set(nameB, 30);
    const cen = new Uint8Array(46 + nameB.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, SIG_CEN, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(14, 0x21, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameB.length, true); cv.setUint32(42, offset, true);
    cen.set(nameB, 46);
    parts.push(loc, data); central.push(cen);
    offset += loc.length + data.length;
  }
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, SIG_EOCD, true); ev.setUint16(8, central.length, true); ev.setUint16(10, central.length, true); ev.setUint32(12, cenSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cenSize + 22);
  let o = 0;
  for (const a of [...parts, ...central, end]) { out.set(a, o); o += a.length; }
  return out;
}

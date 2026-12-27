/** Qonaq test linki üçün manifest: quraşdırılan tətbiq birbaşa həmin linki açır. */
export function GET(request: Request): Response {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return new Response('Not found', { status: 404 });
  const icon = (size: number, maskable = false) => ({ src: `/icon-${maskable ? 'maskable-' : ''}${size}.png`, sizes: `${size}x${size}`, type: 'image/png', ...(maskable ? { purpose: 'maskable' } : {}) });
  const path = `/t/${token}`;
  return new Response(JSON.stringify({
    related_applications: [{ platform: 'webapp', url: new URL(`/api/manifest?t=${token}`, request.url).href }],
    id: path, name: 'Sosial İş Testlər', short_name: 'Testlər', start_url: path, scope: '/t/', display: 'standalone',
    background_color: '#ffffff', theme_color: '#087A50', lang: 'az',
    icons: [icon(192), icon(512), icon(192, true), icon(512, true)],
  }), { headers: { 'content-type': 'application/manifest+json' } });
}

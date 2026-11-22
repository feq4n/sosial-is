export function fileDate(file: string, root?: string): string | null;
export function latest(dates: (string | null | undefined)[]): string | null;
export function readRouteSources(file: string): Record<string, string>;
export function buildSitemap(opts: {
  siteUrl: string;
  routes: string[];
  routeMeta: Record<string, { changefreq: string; priority: string }>;
  lastmodFor: (route: string) => string;
  announcements?: { id: string; created_at?: string }[];
}): string;
export function fetchRows(path: string, env?: Record<string, string | undefined>, fetchImpl?: typeof fetch): Promise<Record<string, unknown>[] | null>;

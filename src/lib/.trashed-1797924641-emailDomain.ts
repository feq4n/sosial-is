export function parseAllowedDomains(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

export function isEmailDomainAllowed(email: string, domains: string[]): boolean {
  if (domains.length === 0) return true;
  const at = email.trim().toLowerCase().lastIndexOf('@');
  if (at < 0) return false;
  return domains.includes(email.trim().toLowerCase().slice(at + 1));
}

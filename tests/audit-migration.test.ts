import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const sql = readFileSync('supabase/migrations/20261130000001_audit_log_and_previews.sql', 'utf8');
const section = (from: string, to?: string) => sql.slice(sql.indexOf(from), to ? sql.indexOf(to) : undefined);

describe('miqrasiya 20261130000001: jurnal və önizləmə', () => {
  it('jurnal: yalnız admin oxuyur; müştəri yaza/dəyişə/silə bilməz', () => {
    const log = section('create table public.admin_audit_log', '-- 2) Önizləmə');
    expect(log).toMatch(/revoke all on public\.admin_audit_log from anon, authenticated/);
    expect(log).toMatch(/grant select on public\.admin_audit_log to authenticated/);
    expect(log).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*admin_audit_log/i);
    expect(log).not.toMatch(/create policy \w+ on public\.admin_audit_log\s+for (insert|update|delete)/);
    expect(log).toMatch(/for select to authenticated using \(public\.is_admin\(\)\)/);
  });

  it('bütün tətik funksiyaları SECURITY DEFINER, boş search_path və ictimaiyyətdən alınmış icra icazəsi ilə', () => {
    for (const fn of ['audit_row_change', 'audit_role_change', 'admin_audit_log_prune', 'site_config_previews_prune']) {
      const m = new RegExp(`create or replace function public\\.${fn}\\(\\)[\\s\\S]*?\\$\\$;`).exec(sql);
      expect(m, fn).toBeTruthy();
      expect(m![0], fn).toMatch(/security definer/);
      expect(m![0], fn).toMatch(/set search_path = ''/);
      expect(sql, fn).toMatch(new RegExp(`revoke all on function public\\.${fn}\\(\\) from public, anon, authenticated`));
    }
  });

  it('jurnalın müəllif sütununda FK yoxdur: jurnal yazısı məzmun əməliyyatını bloklamır', () => {
    expect(section('create table public.admin_audit_log', 'create index')).not.toMatch(/actor_id[^,]*references/);
  });

  it('giriş etməmiş kontekst (service_role, skriptlər) jurnala düşmür', () => {
    expect(sql.match(/if auth\.uid\(\) is null then return null; end if;/g)).toHaveLength(2);
  });

  it('məzmun cədvəlləri və rol dəyişikliyi tətiklə izlənir', () => {
    for (const t of ['announcements', 'materials', 'events', 'forms', 'specialties', 'team_members', 'custom_pages']) {
      expect(sql).toMatch(new RegExp(`after insert or update or delete on public\\.${t}\\b`));
    }
    expect(sql).toMatch(/after update of role on public\.profiles[\s\S]*when \(old\.role is distinct from new\.role\)/);
  });

  it('önizləmə: yalnız admin yaradır/silir, ziyarətçi yalnız id ilə funksiya vasitəsilə oxuyur', () => {
    expect(sql).toMatch(/grant insert \(snapshot\) on public\.site_config_previews to authenticated/);
    expect(sql).toMatch(/create policy site_config_previews_select[\s\S]*using \(public\.is_admin\(\)\)/);
    expect(sql).toMatch(/create policy site_config_previews_insert[\s\S]*with check \(public\.is_admin\(\)\)/);
    expect(sql).not.toMatch(/grant[^;]*select[^;]*site_config_previews to anon/);
    expect(sql).toMatch(/where id = p_id and expires_at > now\(\)/);
    expect(sql).toMatch(/grant execute on function public\.get_site_preview\(uuid\) to anon, authenticated/);
    expect(sql).toMatch(/revoke all on function public\.get_site_preview\(uuid\) from public/);
  });
});

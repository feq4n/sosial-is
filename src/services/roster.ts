import { supabase } from '@/lib/supabase';
import { need, unwrap } from './db';

export interface RosterRow {
  id: number;
  fullName: string;
  groupCode: string;
  email: string | null;
  listed: boolean;
  claimedBy: string | null;
  claimedAt: string | null;
}

export interface RosterGroupStat { groupCode: string; total: number; registered: number }

export interface RosterAttempt { id: number; createdAt: string; firstName: string; lastName: string; groupCode: string; email: string }

export interface RosterEdit { fullName: string; groupCode: string; email: string }

const PAGE = 1000;

export async function listRoster(): Promise<RosterRow[]> {
  need();
  const out: RosterRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = unwrap(await supabase.from('student_roster').select('id, full_name, group_code, email, listed, claimed_by, claimed_at')
      .order('group_code', { ascending: true }).order('full_name', { ascending: true }).range(from, from + PAGE - 1)) as Record<string, unknown>[];
    out.push(...rows.map((r) => ({
      id: Number(r.id), fullName: String(r.full_name), groupCode: String(r.group_code),
      email: r.email ? String(r.email) : null, listed: r.listed !== false,
      claimedBy: r.claimed_by ? String(r.claimed_by) : null, claimedAt: r.claimed_at ? String(r.claimed_at) : null,
    })));
    if (rows.length < PAGE) break;
  }
  return out;
}

export async function rosterStats(): Promise<RosterGroupStat[]> {
  need();
  const rows = unwrap(await supabase.rpc('admin_roster_stats')) as { group_code: string; total: number | string; registered: number | string }[];
  return rows.map((r) => ({ groupCode: r.group_code, total: Number(r.total), registered: Number(r.registered) }));
}

export async function releaseRosterEntry(id: number) {
  need();
  unwrap(await supabase.rpc('admin_roster_release', { p_id: id }));
}

export async function updateRosterEntry(id: number, v: RosterEdit) {
  need();
  unwrap(await supabase.rpc('admin_roster_update', { p_id: id, p_full_name: v.fullName, p_group_code: v.groupCode, p_email: v.email }));
}

export async function listRosterAttempts(): Promise<RosterAttempt[]> {
  need();
  const rows = unwrap(await supabase.from('student_roster_attempts').select('*').order('created_at', { ascending: false }).limit(200)) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id), createdAt: String(r.created_at), firstName: String(r.first_name), lastName: String(r.last_name),
    groupCode: String(r.group_code), email: String(r.email),
  }));
}

export async function clearRosterAttempts() {
  need();
  unwrap(await supabase.from('student_roster_attempts').delete().gt('id', 0));
}

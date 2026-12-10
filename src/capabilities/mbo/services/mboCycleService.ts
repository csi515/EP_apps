import { getCoreClient } from '@/lib/supabase';
import {
  DEFAULT_MBO_CYCLE,
  normalizeCycleSettings,
  type MboCycleSettings,
} from '../domain/mboCycle';

type CycleRow = {
  organization_id: string;
  goal_lock_enabled: boolean;
  goal_lock_month: number;
  goal_lock_day: number;
  review_start_month: number;
  review_start_day: number;
  review_end_month: number;
  review_end_day: number;
  goal_lock_forced_year?: number | null;
};

function rowToSettings(row: CycleRow | null): MboCycleSettings {
  if (!row) return { ...DEFAULT_MBO_CYCLE };
  return normalizeCycleSettings({
    goalLockEnabled: row.goal_lock_enabled,
    goalLockMonth: row.goal_lock_month,
    goalLockDay: row.goal_lock_day,
    reviewStartMonth: row.review_start_month,
    reviewStartDay: row.review_start_day,
    reviewEndMonth: row.review_end_month,
    reviewEndDay: row.review_end_day,
    goalLockForcedYear: row.goal_lock_forced_year ?? null,
  });
}

export async function getMboCycleSettings(organizationId: string): Promise<MboCycleSettings> {
  const client = getCoreClient();
  const { data, error } = await (client as any)
    .from('mbo_cycle_settings')
    .select('*')
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) throw error;
  return rowToSettings(data as CycleRow | null);
}

export async function upsertMboCycleSettings(
  organizationId: string,
  settings: MboCycleSettings,
  updatedBy?: string
): Promise<MboCycleSettings> {
  const client = getCoreClient();
  const payload = {
    organization_id: organizationId,
    goal_lock_enabled: settings.goalLockEnabled,
    goal_lock_month: settings.goalLockMonth,
    goal_lock_day: settings.goalLockDay,
    review_start_month: settings.reviewStartMonth,
    review_start_day: settings.reviewStartDay,
    review_end_month: settings.reviewEndMonth,
    review_end_day: settings.reviewEndDay,
    goal_lock_forced_year: settings.goalLockForcedYear ?? null,
    updated_at: new Date().toISOString(),
    updated_by: updatedBy ?? null,
  };
  const { data, error } = await (client as any)
    .from('mbo_cycle_settings')
    .upsert(payload, { onConflict: 'organization_id' })
    .select('*')
    .single();
  if (error) throw error;
  return rowToSettings(data as CycleRow);
}

/** 서버 판정(056 `core.mbo_viewer_context`) — 화면 게이트와 서비스 사전 검사가 같은 SQL 함수를 쓴다. */
export type MboViewerContext = {
  goalsLocked: boolean;
  isAdmin: boolean;
  isOrgHead: boolean;
  hasGoalsWrite: boolean;
  canCreateGoalNow: boolean;
  today: string | null;
};

export function parseMboViewerContext(raw: unknown): MboViewerContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.goals_locked !== 'boolean') return null;
  return {
    goalsLocked: row.goals_locked,
    isAdmin: row.is_admin === true,
    isOrgHead: row.is_org_head === true,
    hasGoalsWrite: row.has_goals_write === true,
    canCreateGoalNow: row.can_create_goal_now === true,
    today: typeof row.today === 'string' ? row.today : null,
  };
}

export async function getMboViewerContext(organizationId: string): Promise<MboViewerContext | null> {
  const client = getCoreClient();
  const { data, error } = await (client as any).rpc('mbo_viewer_context', { p_org: organizationId });
  if (error) throw new Error(error.message);
  return parseMboViewerContext(data);
}

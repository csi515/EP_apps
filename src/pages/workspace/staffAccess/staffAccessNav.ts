import type { PublishedCompanyAppId } from '@/pages/workspace/publishedCompanyApps';
import { listAssignablePublishedApps } from '@/pages/workspace/publishedCompanyApps';

/** @deprecated 레거시 ?mode=admin|mine */
export type StaffAccessViewMode = 'admin' | 'mine';

/** 앱·담당 통합 탭 모드 */
export type OrgAdminAccessGrantMode = 'apps' | 'duties';

export type StaffAccessNavState = {
  appId: PublishedCompanyAppId | null;
  memberId: string | null;
  intent: 'grant' | null;
  /** 레거시 ?mode=admin|mine */
  mode: StaffAccessViewMode | null;
  /** 통합 탭: apps | duties (?mode= 또는 경로에서) */
  grantMode: OrgAdminAccessGrantMode;
  dutyKey: string | null;
};

const ASSIGNABLE_IDS = new Set(listAssignablePublishedApps().map((a) => a.id));

export const ORG_ADMIN_BASE = '/workspace/org-admin';
export const ORG_ADMIN_MY = '/workspace/org-admin/my';
export const ORG_ADMIN_MEMBERS = '/workspace/org-admin/members';
export const ORG_ADMIN_ORGANIZATION = '/workspace/org-admin/organization';
export const ORG_ADMIN_ROLES = '/workspace/org-admin/roles';
export const ORG_ADMIN_ACCESS = '/workspace/org-admin/access';

/** @deprecated → ORG_ADMIN_ACCESS */
export const ORG_ADMIN_APP_ACCESS = ORG_ADMIN_ACCESS;
export const ORG_ADMIN_APP_ASSIGN = ORG_ADMIN_ACCESS;
export const ORG_ADMIN_APP_DUTIES = ORG_ADMIN_ACCESS;

/** @deprecated */
export const STAFF_ACCESS_BASE = ORG_ADMIN_MY;
export const STAFF_ACCESS_ASSIGN = ORG_ADMIN_ACCESS;
export const STAFF_ACCESS_DUTIES = ORG_ADMIN_ACCESS;

export function parseStaffAccessSearch(search: string): StaffAccessNavState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawApp = params.get('app');
  const appId =
    rawApp && ASSIGNABLE_IDS.has(rawApp as PublishedCompanyAppId)
      ? (rawApp as PublishedCompanyAppId)
      : null;
  const memberId = params.get('member')?.trim() || null;
  const intent = params.get('intent') === 'grant' ? 'grant' : null;
  const modeRaw = params.get('mode');
  const mode: StaffAccessViewMode | null =
    modeRaw === 'admin' || modeRaw === 'mine' ? modeRaw : null;
  const grantMode: OrgAdminAccessGrantMode =
    modeRaw === 'duties' || params.get('duty') ? 'duties' : 'apps';
  const dutyKey = params.get('duty')?.trim() || null;
  return { appId, memberId, intent, mode, grantMode, dutyKey };
}

export function buildStaffAccessPath(
  state: Partial<StaffAccessNavState> & {
    assign?: boolean;
    duties?: boolean;
    grantMode?: OrgAdminAccessGrantMode;
  }
): string {
  const grantMode: OrgAdminAccessGrantMode =
    state.grantMode ??
    (state.duties === true || state.dutyKey ? 'duties' : 'apps');
  const params = new URLSearchParams();
  params.set('mode', grantMode);
  if (grantMode === 'apps' && state.appId) params.set('app', state.appId);
  if (grantMode === 'duties' && state.dutyKey) params.set('duty', state.dutyKey);
  if (state.memberId) params.set('member', state.memberId);
  if (state.intent === 'grant') params.set('intent', 'grant');
  const q = params.toString();
  return q ? `${ORG_ADMIN_ACCESS}?${q}` : `${ORG_ADMIN_ACCESS}?mode=apps`;
}

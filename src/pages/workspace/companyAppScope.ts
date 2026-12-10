/**
 * 사내 앱 운영 범위(시범 운영 스코프) — 단일 소스.
 *
 * - 기본값은 시범 운영 3개 앱(MBO · 조직 관리 · 노경 건의함)이다.
 * - 빌드 시 환경변수 `VITE_ENABLED_COMPANY_APPS`로 코드 수정 없이 덮어쓴다.
 *     (미설정/빈 값)           → 기본값(PILOT_ENABLED_COMPANY_APPS)
 *     `all` 또는 `*`           → 카탈로그의 모든 앱
 *     `mbo,org_admin,training` → 나열한 앱만 (쉼표·공백 구분)
 * - 범위 밖 앱은 런처·배정 UI·라우트 게이트·셸 탭에서 모두 비활성이다. 코드는 삭제하지 않는다.
 * - `org_admin`은 항상 포함한다(조직 관리가 막히면 앱 배정·복구가 불가능해지는 잠금 방지).
 *
 * 플랫폼 기능(앱 카탈로그 밖의 화면)도 같은 방식으로 다룬다 — `VITE_ENABLED_PLATFORM_FEATURES`.
 *     (미설정/빈 값)               → 기본값(PILOT_ENABLED_PLATFORM_FEATURES = 없음: 전자결재·재고 닫힘)
 *     `none`                      → 없음
 *     `all` 또는 `*`               → 전자결재·재고 모두
 *     `e_approval`, `inventory`    → 나열한 기능만
 *
 * 이 모듈은 순수 TS(React·import.meta 비의존)이며 카탈로그 id는 타입으로만 참조한다.
 * 환경변수 읽기는 publishedCompanyApps.ts 한 곳에서만 한다.
 */
import type { PublishedCompanyAppId } from './publishedCompanyApps';

export const COMPANY_APP_SCOPE_ENV_KEY = 'VITE_ENABLED_COMPANY_APPS';

/** 시범 운영 기본 범위 */
export const PILOT_ENABLED_COMPANY_APPS: readonly PublishedCompanyAppId[] = [
  'mbo',
  'org_admin',
  'grievances',
];

/** 항상 켜 두는 앱 — 조직 관리(잠금 방지) */
export const ALWAYS_ENABLED_COMPANY_APPS: readonly PublishedCompanyAppId[] = ['org_admin'];

export type CompanyAppScopeSource = 'default' | 'env' | 'all';

export type CompanyAppScope = {
  enabled: ReadonlySet<PublishedCompanyAppId>;
  source: CompanyAppScopeSource;
  /** env에 있었지만 카탈로그에 없는 값(무시됨) */
  unknown: readonly string[];
};

function withAlwaysEnabled(ids: Iterable<PublishedCompanyAppId>): Set<PublishedCompanyAppId> {
  const set = new Set<PublishedCompanyAppId>(ids);
  for (const id of ALWAYS_ENABLED_COMPANY_APPS) set.add(id);
  return set;
}

/**
 * env 원문 → 활성 앱 집합.
 * 잘못된 값만 있으면(유효 id 0개) 기본값으로 되돌린다 — 오타로 전 앱이 열리거나 닫히지 않도록.
 */
export function resolveCompanyAppScope(
  raw: string | null | undefined,
  knownIds: readonly PublishedCompanyAppId[],
): CompanyAppScope {
  const text = (raw ?? '').trim();
  if (!text) {
    return { enabled: withAlwaysEnabled(PILOT_ENABLED_COMPANY_APPS), source: 'default', unknown: [] };
  }
  if (/^(all|\*)$/i.test(text)) {
    return { enabled: withAlwaysEnabled(knownIds), source: 'all', unknown: [] };
  }
  const known = new Set<string>(knownIds);
  const picked: PublishedCompanyAppId[] = [];
  const unknown: string[] = [];
  for (const token of text.split(/[\s,]+/)) {
    const id = token.trim();
    if (!id) continue;
    if (known.has(id)) picked.push(id as PublishedCompanyAppId);
    else unknown.push(id);
  }
  if (picked.length === 0) {
    return {
      enabled: withAlwaysEnabled(PILOT_ENABLED_COMPANY_APPS),
      source: 'default',
      unknown,
    };
  }
  return { enabled: withAlwaysEnabled(picked), source: 'env', unknown };
}

// ─────────────────────────────────────────────────────────────
// 플랫폼 기능(앱 카탈로그 밖) 운영 범위
// ─────────────────────────────────────────────────────────────

export const PLATFORM_FEATURE_SCOPE_ENV_KEY = 'VITE_ENABLED_PLATFORM_FEATURES';

export type PlatformFeatureId = 'e_approval' | 'inventory';

export const ALL_PLATFORM_FEATURE_IDS: readonly PlatformFeatureId[] = ['e_approval', 'inventory'];

/** 시범 운영 기본: 전자결재·재고 모두 닫힘 */
export const PILOT_ENABLED_PLATFORM_FEATURES: readonly PlatformFeatureId[] = [];

export type PlatformFeatureScope = {
  enabled: ReadonlySet<PlatformFeatureId>;
  source: CompanyAppScopeSource | 'none';
  unknown: readonly string[];
};

/** env 원문 → 활성 플랫폼 기능 집합. 앱 범위와 같은 규칙(오타만 있으면 기본값). */
export function resolvePlatformFeatureScope(
  raw: string | null | undefined,
): PlatformFeatureScope {
  const text = (raw ?? '').trim();
  if (!text) {
    return { enabled: new Set(PILOT_ENABLED_PLATFORM_FEATURES), source: 'default', unknown: [] };
  }
  if (/^none$/i.test(text)) {
    return { enabled: new Set(), source: 'none', unknown: [] };
  }
  if (/^(all|\*)$/i.test(text)) {
    return { enabled: new Set(ALL_PLATFORM_FEATURE_IDS), source: 'all', unknown: [] };
  }
  const known = new Set<string>(ALL_PLATFORM_FEATURE_IDS);
  const picked: PlatformFeatureId[] = [];
  const unknown: string[] = [];
  for (const token of text.split(/[\s,]+/)) {
    const id = token.trim();
    if (!id) continue;
    if (known.has(id)) picked.push(id as PlatformFeatureId);
    else unknown.push(id);
  }
  if (picked.length === 0) {
    return { enabled: new Set(PILOT_ENABLED_PLATFORM_FEATURES), source: 'default', unknown };
  }
  return { enabled: new Set(picked), source: 'env', unknown };
}

/** 플랫폼 기능 id → 화면 이름 */
export const PLATFORM_FEATURE_LABEL: Record<PlatformFeatureId, string> = {
  e_approval: '전자결재',
  inventory: '재고',
};

/**
 * 앱 카탈로그에 속하지 않는 경로 구간 → 플랫폼 기능.
 * `/workspace/approvals`, `/approvals`, `/approval-workflow` → 전자결재, `/workspace/inventory`, `/inventory` → 재고.
 */
const PLATFORM_ROUTE_SEGMENT_FEATURE: Readonly<Record<string, PlatformFeatureId>> = {
  approvals: 'e_approval',
  'approval-workflow': 'e_approval',
  inventory: 'inventory',
};

/** 경로가 어떤 플랫폼 기능에 속하는지 (앱 카탈로그 경로는 다루지 않음) */
export function resolvePlatformFeatureForPath(pathname: string): PlatformFeatureId | null {
  const parts = pathname.split('?')[0].split('#')[0].split('/').filter(Boolean);
  if (parts.length === 0) return null;
  const segment = parts[0] === 'workspace' ? parts[1] : parts[0];
  if (!segment) return null;
  return PLATFORM_ROUTE_SEGMENT_FEATURE[segment] ?? null;
}

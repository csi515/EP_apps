/**
 * test:business-invariants 선언 카탈로그.
 * 실행은 scripts/run-business-invariant-tests.mjs.
 *
 *   npm run test:business-invariants
 *   npm run test:business-invariants -- --list
 *   npm run test:business-invariants -- --group finance
 *   npm run test:business-invariants:catalog
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const packageJsonPath = join(root, 'package.json');

/** @typedef {'scheduling'|'booking'|'industry'|'organization'|'persistence'|'attendance'|'finance'|'commerce'|'authorization'|'resources'|'platform'|'architecture'|'capability'|'other'} BusinessInvariantGroup */
/** @typedef {'unit'|'contract'|'invariant'|'static'|'integration'} BusinessInvariantKind */
/** @typedef {'always'|'suite'|'manual'} BusinessInvariantCi */

export const BUSINESS_INVARIANT_GROUPS = [
  'scheduling',
  'booking',
  'industry',
  'organization',
  'persistence',
  'attendance',
  'finance',
  'commerce',
  'authorization',
  'resources',
  'platform',
  'architecture',
  'capability',
  'other',
];

export const BUSINESS_INVARIANT_KINDS = ['unit', 'contract', 'invariant', 'static', 'integration'];
export const BUSINESS_INVARIANT_CIS = ['always', 'suite', 'manual'];

export const BUSINESS_INVARIANT_RUNNER = 'node scripts/run-business-invariant-tests.mjs';

/**
 * 현재 test:business-invariants && 체인과 1:1.
 * test:finance / test:commerce-unit 하위 스크립트를 여기 다시 펼치지 않는다.
 *
 * @type {Array<{
 *   script: string,
 *   group: BusinessInvariantGroup,
 *   kind: BusinessInvariantKind,
 *   ci: BusinessInvariantCi,
 *   order: number,
 *   note?: string
 * }>}
 */
export const BUSINESS_INVARIANT_TESTS = [
  { script: 'test:session-pass-booking-rules', group: 'scheduling', kind: 'unit', ci: 'suite', order: 1 },
  { script: 'test:booking-pass-atomic', group: 'booking', kind: 'unit', ci: 'suite', order: 2 },
  { script: 'test:org-context-resolve', group: 'organization', kind: 'unit', ci: 'suite', order: 3 },
  { script: 'test:org-selection', group: 'organization', kind: 'unit', ci: 'suite', order: 4 },
  { script: 'test:persist-policy', group: 'persistence', kind: 'unit', ci: 'always', order: 5 },
  { script: 'test:storage-context', group: 'persistence', kind: 'unit', ci: 'always', order: 65 },
  { script: 'test:persist-schedules', group: 'persistence', kind: 'unit', ci: 'always', order: 6 },
  { script: 'test:pending-mutations', group: 'persistence', kind: 'unit', ci: 'always', order: 7 },
  { script: 'test:permissions-invariant', group: 'authorization', kind: 'invariant', ci: 'always', order: 14 },
  { script: 'test:org-access-invariant', group: 'organization', kind: 'invariant', ci: 'always', order: 15 },
  { script: 'test:capacity', group: 'scheduling', kind: 'unit', ci: 'suite', order: 16 },
  { script: 'test:waitlist', group: 'booking', kind: 'unit', ci: 'suite', order: 17 },
  { script: 'test:operations', group: 'platform', kind: 'unit', ci: 'suite', order: 18 },
  { script: 'test:location', group: 'platform', kind: 'unit', ci: 'suite', order: 19 },
  { script: 'test:authorization', group: 'authorization', kind: 'unit', ci: 'always', order: 20 },
  { script: 'test:location-aware', group: 'platform', kind: 'unit', ci: 'suite', order: 21 },
  { script: 'test:audit', group: 'platform', kind: 'unit', ci: 'suite', order: 22 },
  { script: 'test:outbox', group: 'platform', kind: 'unit', ci: 'suite', order: 23 },
  { script: 'test:metadata-promotion', group: 'platform', kind: 'unit', ci: 'suite', order: 24 },
  { script: 'test:platform-subscription', group: 'platform', kind: 'unit', ci: 'suite', order: 25 },
  { script: 'test:request-context', group: 'platform', kind: 'unit', ci: 'suite', order: 26 },
  { script: 'test:command-executor', group: 'platform', kind: 'unit', ci: 'suite', order: 27 },
  { script: 'test:persistence-policy', group: 'persistence', kind: 'unit', ci: 'suite', order: 28 },
  { script: 'test:reservation-machine', group: 'scheduling', kind: 'unit', ci: 'suite', order: 29 },
  { script: 'test:research-project-engine', group: 'capability', kind: 'unit', ci: 'suite', order: 30 },
  { script: 'test:research-project-settings', group: 'capability', kind: 'unit', ci: 'suite', order: 301 },
  { script: 'test:research-project-approval', group: 'capability', kind: 'unit', ci: 'suite', order: 302 },
  { script: 'test:permission-catalog', group: 'authorization', kind: 'unit', ci: 'always', order: 31 },
  { script: 'test:volunteer-activity-engine', group: 'capability', kind: 'unit', ci: 'always', order: 32 },
  { script: 'test:meal-survey-engine', group: 'capability', kind: 'unit', ci: 'always', order: 33 },
  { script: 'test:permission-visibility', group: 'authorization', kind: 'unit', ci: 'always', order: 34 },
  { script: 'test:office-supply-request-engine', group: 'capability', kind: 'unit', ci: 'always', order: 35 },
  { script: 'test:office-supply-request-settings', group: 'capability', kind: 'unit', ci: 'always', order: 351 },
  { script: 'test:sync-no-diff-delete', group: 'persistence', kind: 'unit', ci: 'always', order: 36 },
  { script: 'test:sync-persist-helpers', group: 'persistence', kind: 'unit', ci: 'always', order: 37 },
  { script: 'test:booking-logic', group: 'booking', kind: 'unit', ci: 'always', order: 38 },
  { script: 'test:role-matrix', group: 'authorization', kind: 'invariant', ci: 'always', order: 39 },
  { script: 'test:tenant-query', group: 'platform', kind: 'unit', ci: 'always', order: 40 },
  { script: 'test:industry-resolver', group: 'industry', kind: 'unit', ci: 'always', order: 41 },
  { script: 'test:sop-step-document', group: 'capability', kind: 'unit', ci: 'always', order: 42 },
  { script: 'test:sop-approval-engine', group: 'capability', kind: 'unit', ci: 'always', order: 649 },
  { script: 'test:sop-numbering-audit', group: 'capability', kind: 'unit', ci: 'always', order: 650 },
  { script: 'test:sop-department-filter', group: 'capability', kind: 'unit', ci: 'always', order: 651 },
  { script: 'test:sop-risk-ui-copy', group: 'capability', kind: 'unit', ci: 'always', order: 652 },
  { script: 'test:sop-create-draft-session', group: 'capability', kind: 'unit', ci: 'always', order: 653 },
  { script: 'test:facility-incident', group: 'capability', kind: 'unit', ci: 'always', order: 640 },
  {
    script: 'test:task-pipeline-resource',
    group: 'capability',
    kind: 'contract',
    ci: 'always',
    order: 654,
    note: 'task_orders Refine resource aligns with DB and Kanban',
  },
  {
    script: 'test:inventory-local-demo',
    group: 'persistence',
    kind: 'contract',
    ci: 'suite',
    order: 655,
    note: 'inventory demo catalog gated behind explicit env',
  },
  {
    script: 'test:resource-reservation-transitions',
    group: 'resources',
    kind: 'unit',
    ci: 'always',
    order: 666,
    note: 'room/resource reserve approve reject cancel fail-closed',
  },
  {
    script: 'test:shuttle-roster-engine',
    group: 'capability',
    kind: 'unit',
    ci: 'always',
    order: 667,
    note: 'shuttle roster register capacity and headcount edge cases',
  },
  { script: 'test:approval-engine', group: 'capability', kind: 'unit', ci: 'always', order: 668 },
  { script: 'test:approval-line', group: 'capability', kind: 'unit', ci: 'always', order: 43 },
  { script: 'test:mbo-engine', group: 'capability', kind: 'unit', ci: 'always', order: 44 },
  { script: 'test:mbo-plan-approval', group: 'capability', kind: 'unit', ci: 'always', order: 45 },
  { script: 'test:mbo-monthly-checkin', group: 'capability', kind: 'unit', ci: 'always', order: 46 },
  { script: 'test:mbo-plan-actual-matrix', group: 'capability', kind: 'unit', ci: 'always', order: 644 },
  { script: 'test:training-ack', group: 'capability', kind: 'unit', ci: 'always', order: 648 },
  { script: 'test:org-tree-member-picker', group: 'platform', kind: 'unit', ci: 'always', order: 678 },
  { script: 'test:ep-role-seed', group: 'organization', kind: 'unit', ci: 'always', order: 47 },
  { script: 'test:org-bootstrap-edge', group: 'organization', kind: 'unit', ci: 'always', order: 48 },
  { script: 'test:org-blocked-edge', group: 'organization', kind: 'unit', ci: 'always', order: 49 },
  { script: 'test:app-portal-mode-edge', group: 'organization', kind: 'unit', ci: 'always', order: 50 },
  { script: 'test:role-labels-edge', group: 'organization', kind: 'unit', ci: 'always', order: 51 },
  { script: 'test:ep-shell-surface', group: 'organization', kind: 'contract', ci: 'always', order: 52 },
  { script: 'test:login-desktop-surface', group: 'platform', kind: 'contract', ci: 'always', order: 54 },
  { script: 'test:plant-ops-surface-edge', group: 'organization', kind: 'unit', ci: 'always', order: 55 },
  { script: 'test:login-bootstrap', group: 'authorization', kind: 'contract', ci: 'always', order: 56 },
  { script: 'test:login-to-delegation', group: 'authorization', kind: 'unit', ci: 'always', order: 57 },
  { script: 'test:company-app-features-edge', group: 'capability', kind: 'unit', ci: 'always', order: 58 },
  { script: 'test:org-position', group: 'organization', kind: 'unit', ci: 'always', order: 581 },
  { script: 'test:published-company-apps', group: 'capability', kind: 'contract', ci: 'always', order: 59 },
  { script: 'test:company-app-scope', group: 'capability', kind: 'contract', ci: 'always', order: 591 },
  { script: 'test:work-page-frame', group: 'platform', kind: 'contract', ci: 'always', order: 60 },
  { script: 'test:ui-controls', group: 'platform', kind: 'contract', ci: 'always', order: 6800 },
  { script: 'test:mbo-team-board', group: 'capability', kind: 'unit', ci: 'always', order: 61 },
  { script: 'test:mbo-gantt', group: 'capability', kind: 'unit', ci: 'always', order: 62 },
  { script: 'test:mbo-gantt-hierarchy', group: 'capability', kind: 'unit', ci: 'always', order: 645 },
  { script: 'test:mbo-gantt-scale', group: 'capability', kind: 'unit', ci: 'always', order: 646 },
  { script: 'test:org-roster-engine', group: 'organization', kind: 'unit', ci: 'always', order: 647 },
  { script: 'test:mbo-frappe-gantt-tasks', group: 'capability', kind: 'unit', ci: 'always', order: 643 },
  { script: 'test:mbo-manager-dashboard', group: 'capability', kind: 'unit', ci: 'always', order: 63 },
  { script: 'test:mbo-two-tier-lock', group: 'capability', kind: 'unit', ci: 'always', order: 64 },
  { script: 'test:mbo-goal-hierarchy', group: 'capability', kind: 'unit', ci: 'always', order: 641 },
  { script: 'test:mbo-org-aligned', group: 'capability', kind: 'unit', ci: 'always', order: 642 },
  { script: 'test:mbo-visibility', group: 'capability', kind: 'unit', ci: 'always', order: 670 },
  { script: 'test:mbo-portfolio-visibility', group: 'capability', kind: 'unit', ci: 'always', order: 6701 },
  { script: 'test:mbo-cycle', group: 'capability', kind: 'unit', ci: 'always', order: 671 },
  { script: 'test:mbo-goal-permissions', group: 'capability', kind: 'unit', ci: 'always', order: 6712 },
  { script: 'test:mbo-cycle-display', group: 'capability', kind: 'unit', ci: 'always', order: 6711 },
  { script: 'test:mbo-gantt-visible-range', group: 'capability', kind: 'unit', ci: 'always', order: 672 },
  { script: 'test:mbo-frappe-gantt-view-modes', group: 'capability', kind: 'unit', ci: 'always', order: 673 },
  { script: 'test:mbo-project-portfolio', group: 'capability', kind: 'unit', ci: 'always', order: 674 },
  { script: 'test:mbo-project-category', group: 'capability', kind: 'unit', ci: 'always', order: 675 },
  { script: 'test:mbo-objective-service', group: 'capability', kind: 'unit', ci: 'always', order: 676 },
  { script: 'test:mbo-project-progress-rollup', group: 'capability', kind: 'unit', ci: 'always', order: 6761 },
  { script: 'test:mbo-progress-sync', group: 'capability', kind: 'unit', ci: 'always', order: 6762 },
  { script: 'test:ops-capability-readiness', group: 'architecture', kind: 'unit', ci: 'always', order: 677 },
  { script: 'test:cross-cache-bridge', group: 'persistence', kind: 'unit', ci: 'always', order: 679 },
  {
    script: 'test:grievance-engine',
    group: 'capability',
    kind: 'unit',
    ci: 'always',
    order: 656,
    note: 'whistleblower grievance PIN, sanitize, status transitions',
  },
  {
    script: 'test:required-ops-lifecycle',
    group: 'capability',
    kind: 'invariant',
    ci: 'always',
    order: 657,
    note: 'W1 approval/inventory/supply/grievance domain lifecycle smoke',
  },
  {
    script: 'test:supply-restock',
    group: 'capability',
    kind: 'invariant',
    ci: 'always',
    order: 658,
    note: 'safety stock restock, PR qty gate, procurement status transitions',
  },
  {
    script: 'test:core-capability-boundary',
    group: 'architecture',
    kind: 'contract',
    ci: 'always',
    order: 659,
    note: 'R0/R2 Core→@/capabilities KNOWN DEBT allowlist gate',
  },
  {
    script: 'test:dual-persistence-inventory',
    group: 'persistence',
    kind: 'contract',
    ci: 'always',
    order: 660,
    note: 'capabilities localStorage / demo·offline env path inventory',
  },
  {
    script: 'test:refine-resource-alignment',
    group: 'capability',
    kind: 'contract',
    ci: 'always',
    order: 661,
    note: 'resources.ts names vs TENANT_SCOPED_RESOURCES or exempt map',
  },
  {
    script: 'test:research-project-gate-persistence',
    group: 'capability',
    kind: 'contract',
    ci: 'always',
    order: 662,
    note: 'research gate RLS RPC 034; no atomic gate RPC — domain fail-closed',
  },
  {
    script: 'test:facility-incident-capa',
    group: 'capability',
    kind: 'unit',
    ci: 'always',
    order: 663,
    note: 'CAPA metadata maintenance_checklist + open incident transitions',
  },
  {
    script: 'test:maintenance-capa-incident-linkage',
    group: 'capability',
    kind: 'unit',
    ci: 'always',
    order: 664,
    note: 'maintenance CAPA draft → facility_incident_reports payload',
  },
  {
    script: 'test:equipment-maintenance-linkage',
    group: 'capability',
    kind: 'unit',
    ci: 'always',
    order: 665,
    note: 'equipment breakdown draft → maintenance ticket / task_orders payload',
  },
  {
    script: 'test:safety-consent-templates',
    group: 'capability',
    kind: 'contract',
    ci: 'always',
    order: 669,
    note: 'default consent templates seed; W3 server CRUD pending',
  },
  {
    script: 'test:terminology',
    group: 'platform',
    kind: 'unit',
    ci: 'always',
    order: 6801,
    note: 'terminology dictionaries: single-preset generic fallback, no academy-term leakage',
  },
  {
    script: 'test:industry-capability-map',
    group: 'capability',
    kind: 'contract',
    ci: 'always',
    order: 6802,
    note: 'personal_plant_ops runtime capability composition snapshot',
  },
  {
    script: 'test:availability',
    group: 'scheduling',
    kind: 'unit',
    ci: 'always',
    order: 6803,
    note: 'availability windows/overrides + capability wiring',
  },
  {
    script: 'test:access-control',
    group: 'authorization',
    kind: 'unit',
    ci: 'always',
    order: 6804,
    note: 'refine access control provider; ownership transfer denied for every role',
  },
  {
    script: 'test:preset-assembler',
    group: 'capability',
    kind: 'unit',
    ci: 'always',
    order: 6805,
    note: 'preset assembler: personal_plant_ops + alias/ad-hoc bundle assembly',
  },
  {
    script: 'test:ads-cloudflare',
    group: 'platform',
    kind: 'contract',
    ci: 'always',
    order: 6806,
    note: 'Cloudflare SPA routing + AdSlotPlaceholder only on public landing',
  },
  {
    script: 'test:public-landing-adult-first',
    group: 'platform',
    kind: 'unit',
    ci: 'always',
    order: 6807,
    note: 'publicLandingAdultFirst decided by plugin flag, not industry id',
  },
];

/** 메타/그룹 러너 — inventory 후보가 아님 */
export const INVENTORY_META_SCRIPTS = new Set([
  'test:business-invariants',
  'test:business-invariants:list',
  'test:business-invariants:catalog',
  'test:finance:list',
  'test:commerce-unit',
  'test:ep-surface-suite',
  'test:login-delegation-suite',
  'check:all',
]);

/**
 * business-invariants에 넣지 않는 스크립트.
 * finance 자식은 test:finance가 이미 실행한다.
 */
export const INVENTORY_OUT_OF_SCOPE = {
  'test:e2e': 'Playwright E2E',
  'test:e2e:maturity-smoke': 'Playwright SOP draft UI smoke — env/manual',
  'test:e2e:grievance-smoke': 'Playwright grievance (제보) suite smoke — env/manual',
  'test:modal-focus': 'UI focus',
  'test:user-facing-error': 'shared UI error copy',
  'test:parent-home-copy': 'parent home industry copy',
  'test:roster-piano-copy': 'roster form industry copy',
  'test:enrollment-form-copy': 'roster enrollment form industry copy',
  'test:roster-list-flags': 'roster list industry flags',
  'test:parent-more-menu': 'parent more menu industry copy',
  'test:foreground-coordinator': 'mobile/app lifecycle',
  'test:mobile-lifecycle': 'mobile lifecycle (removed — desktop-only)',
  'test:domain-smoke': 'domain SoT smoke — env/manual',
  'test:sop-risk-lifecycle-pg': 'sop risk draft→approve→revise→repledge PG smoke — env/manual',
  'test:required-ops-lifecycle-pg': 'W1 approval/inventory/supply/grievance PG smoke — env/manual',
  'test:mbo-p0-rls-pg': 'MBO P0 RLS/trigger/RPC write+lock PG check (056) — CI domain-sot-smoke step',
  'test:local-auth-passwords': 'local auth password hashing unit — suite/manual',
  'test:local-auth-roles': 'local auth roles verify — env/manual',
  'test:grievances-p0-pg': 'grievances P0 submit-only vs manager / RLS confidentiality PG check (058) — CI domain-sot-smoke step',
  'test:admin-only-role-pg': 'admin-only administrator role / owner as staff / last-admin lockout PG check (059) — CI domain-sot-smoke step',
  'test:local-auth-permissions': 'local auth permission profiles — env/manual',
  'test:org-admin-p0-pg': 'org_admin P0 member admin privilege guard PG check (057) — CI domain-sot-smoke step',
  'test:local-auth-staging': 'local auth staging verify — env/manual',
  'test:login-form': 'login form desktop surface unit (also covered by login-desktop-surface)',
  'test:student-form-validation': 'form UI validation',
  'test:nav-utils': 'nav helper unit',
  'test:authorization-api': 'UI authorization adapter unit; authorization engine is covered by test:authorization',
  'test:storage-refresh': 'hook unit',
  'test:local-date': 'shared date util',
  'test:migration-syntax': 'lint/check:migration-syntax와 중복',
  'test:invoice-dedupe': 'test:finance 자식',
  'test:invoice-textbook-link': 'test:finance 자식',
  'test:invoice-model': 'test:finance 자식',
  'test:latest-tuition-payment': 'test:finance 자식',
  'test:invoice-payment-service': 'test:finance 자식',
  'test:monthly-tuition-status': 'test:finance 자식',
  'test:monthly-tuition-eligibility': 'test:finance 자식',
  'test:monthly-tuition-ensure': 'test:finance 자식',
  'test:record-combined-payment': 'test:finance 자식',
  'test:combined-payment-selection': 'test:finance 자식',
  'test:finance-payment-mirror': 'test:finance 자식',
  'test:tuition-payment-atomic': 'test:finance 자식',
  'test:combined-payment-atomic': 'test:finance 자식',
  'test:textbook-payment-atomic': 'test:finance 자식',
  'test:commerce-barrel': 'test:commerce-unit 전용. BI에는 개별 commerce atomic만',
  'test:commerce-revenue': 'test:commerce-unit 전용',
  'test:commerce-store-capability': 'test:commerce-unit 전용',
  'test:retail-revenue': 'test:commerce-unit 전용',
  'test:commerce-db-it': 'live DB integration',
  'test:textbook-sale-db-it': 'live DB integration',
  'test:booking-pass-atomic-db': 'live DB integration',
  'test:session-pass-org-integrity-db': 'live DB integration',
  'test:rls-audit': '별도 security CI',
  'test:rls-membership-escalation': '별도 security CI',
  'test:auth-hijack-audit': '별도 security CI',
  'test:timetable-placement': 'piano UI',
  'test:today-lesson-teacher': 'piano UI',
  'test:consultation-today': 'piano UI',
  'test:piano-expected-attendance': 'piano UI',
  'test:lesson-homework-sync': 'piano UI',
  'test:manual-attendance-class': 'academy UI',
  'test:skin-retail-migrate': 'skin industry migrate',
  'test:textbook-core-sale-link': 'piano commerce 연결',
  'test:textbook-sale-legacy': 'piano textbook',
  'test:textbook-sale-compensate': 'piano textbook',
  'test:textbook-sale-db-write': 'piano textbook',
  'test:textbook-catalog-persist': 'piano textbook',
  'test:bath-visit': 'bath industry',
  'test:bath-room': 'bath industry',
  'test:bath-service': 'bath industry',
  'test:bath-booking': 'bath industry',
  'test:pilates-booking-validate': 'pilates UI',
  'test:retail-staff-sale-perm': 'retail staff CI',
  'test:daycare-ops': 'daycare sync',
  'test:expense-categories': 'industry expense category plugin unit',
  'test:pin-checkin-side-effect': 'pin check-in side effect plugin flag unit',
  'test:customer-attendance-makeup-flag': 'customer attendance makeup list plugin flag unit',
  'test:student-detail-pass-save': 'student detail attendance pass save plugin flag unit',
  'test:customer-practice-room-tab': 'customer portal practice room tab plugin flag unit',
  'test:customer-points-flag': 'customer portal points plugin flag unit',
  'test:adult-practice-guide-flag': 'adult student practice guide plugin flag unit',
  'test:staff-practice-guide': 'staff practice-rooms guide plugin flag unit',
  'test:attendance-summary-metric': 'attendance summary metric plugin unit',
  'test:payroll-expense-category': 'payroll expense category plugin unit',
  'test:finance-hub-nav': 'finance hub nav plugin unit',
  'test:linked-income-plugin': 'finance summary linked income plugin flag unit',
  'test:attendance-industry-copy': 'attendance industry copy plugin unit',
  'test:student-exit-label': 'student detail exit label plugin flag unit',
  'test:capability-packs-finance-isolation': 'capability pack grouping & finance isolation invariant',
  'test:atomic-booking': 'atomic schedule slot booking DB/RPC contract',
  'test:attendance-offline': 'attendance offline IndexedDB queue unit',
  'test:audit-export': 'audit export interceptor unit',
  'test:booking-logic': 'booking available time slot calculation unit',
  'test:jwt-revocation': 'JWT revocation token_version RLS contract',
  'test:login-form': 'desktop LoginForm surface unit',
  'test:auth-storage': 'auth storage adapter & rememberMe session partitioning unit',
  'test:policy-engine': 'workplace policy pure domain engine & compliance unit',
  'test:operation-bundles': 'operation tool sets catalog & DAG transitive resolution unit',
  'test:switchboard-store': 'settings store & toolset toggle unit',
  'test:domain-event-bus': 'core in-app domain event bus unit & fault-boundary test',
  'test:capability-listener': 'capability decoupled event listeners integration test',
  'test:schema-form': 'dynamic schema form builder and all capability setup schema compatibility unit',
  'test:business-health': 'industry-specific business health diagnostic engine & action tips unit',
  'test:role-matrix': 'zero-config role template matrix & financial isolation invariant',
  'test:handover-engine': 'handover and feedbacks domain engine unit',
  'test:pass-holding': 'pass holding & family pool sharing domain engine unit',
  'test:trial-funnel': 'trial lead funnel and conversion domain engine unit',
  'test:learning-journal': 'learning journal and parent feed domain engine unit',
  'test:level-assessment': 'level assessment and mobile certificate generator domain engine unit',
  'test:space-turnaround': 'space turnaround buffer and cleaning checklist domain engine unit',
  'test:supply-restock': 'supply restock safety margin and purchase order domain engine unit',
  'test:makeup-lesson': 'absence makeup token issuance and open slot matching engine unit',
  'test:intake-assessment': 'intake assessment questionnaire and risk flag analyzer engine unit',
  'test:daily-care-report': 'daily care log and W3C SVG card generator engine unit',
  'test:substitute-dispatch': 'substitute teacher request and bid approval domain engine unit',
  'test:entry-pass-ticket': 'mobile entry pass ticket issuance and duplicate scan guard domain engine unit',
  'test:event-contest': 'event contest registration cue sheet and SVG award domain engine unit',
  'test:facility-incident': 'facility incident report and insurance claim domain engine unit',
  'test:facility-incident-capa': 'facility incident CAPA linkage metadata and open-status transitions',
  'test:maintenance-capa-incident-linkage': 'maintenance checklist CAPA to facility_incident_reports mapping unit',
  'test:equipment-maintenance-linkage': 'equipment breakdown to maintenance checklist ticket and task_orders mapping unit',
  'test:research-project-gate-persistence': 'research gate RLS contract; no atomic gate status RPC',
  'test:safety-consent-templates': 'safety consent default template seed contract',
  'test:nps-survey': 'mobile NPS survey collector and feedback analytics domain engine unit',
  'test:achievement-quest': 'achievement quest badge gamification and SVG award domain engine unit',
  'test:parking-validator': 'parking validator free parking registration and calculation domain engine unit',
  'test:emergency-alert': 'emergency alert broadcast and mobile ack tracking domain engine unit',
  'test:digital-guestbook': 'digital guestbook visitor registration and marketing consent domain engine unit',
  'test:human-capital-kpi': 'ISO 30414 human capital reporting KPI and metrics calculation domain engine unit',
  'test:mbo-engine': 'mbo objectives hierarchy approval workflow and evaluation domain engine unit',
  'test:mbo-plan-approval': 'mbo plan require_plan_approval gate and approval_workflow content unit',
  'test:mbo-monthly-checkin': 'mbo monthly period_ym checkin presence and missing list unit',
  'test:mbo-plan-actual-matrix': 'mbo plan vs actual month cell ensure and dual-row matrix unit',
  'test:training-ack': 'training ack assignment and acknowledge timestamp rules unit',
  'test:org-tree-member-picker': 'org tree member picker indeterminate and descendant selection unit',
  'test:mbo-team-board': 'mbo person-grouped objective board flatten hierarchy unit',
  'test:mbo-goal-hierarchy': 'mbo strict company→department→individual cascade unit',
  'test:mbo-org-aligned': 'mbo org-aligned objective tree and alignment context unit',
  'test:mbo-gantt': 'mbo project gantt bar percent and date range unit',
  'test:mbo-gantt-hierarchy': 'mbo hierarchy gantt objective/project row assembly unit',
  'test:mbo-gantt-scale': 'mbo gantt month/quarter/year scale buckets unit',
  'test:org-roster-engine': 'organization roster filter sort placement unit',
  'test:org-position': 'org position title master mapping scope placement vs ACL rank and seed idempotency unit',
  'test:mbo-frappe-gantt-tasks': 'mbo hierarchy rows to frappe-gantt task mapping unit',
  'test:mbo-manager-dashboard': 'mbo manager dashboard KPI and team member chips unit',
  'test:mbo-two-tier-lock': 'mbo two-tier lock strict goal vs flexible execution unit',
  'test:ep-role-seed': 'EP zero-setup preset permission tokens to RolePermissionMap unit',
  'test:work-page-frame': 'WorkPageFrame hub/form width tokens and sample page contract',
  'test:published-company-apps': 'launcher published apps route/capability/error-surface contracts',
  'test:company-app-scope': 'pilot app scope: env parser, launcher tile/route/shell-tab gates, env re-enable',
  'test:approval-engine': 'approval workflow sequential multi-step approval state machine unit',
  'test:grievance-engine': 'whistleblower grievance PIN, blind token, anonymous sanitize and status machine unit',
  'test:approval-line': 'approval workflow chosen reviewer/approver line unit',
  'test:quality-inspection': 'quality inspection tolerance judgment and statistical process capability unit',
  'test:change-management': '4M engineering change order readiness evaluation and risk assessment unit',
  'test:webhook-gateway': 'external lead and MES webhook HMAC-SHA256 signature verification and ingestion unit',
  'test:safe-transfer': 'customer identity safe transfer RPC contract',
  'test:stamp-resizer': 'canvas stamp resizer util unit',
  'test:tenant-query': 'tenant query keys factory unit',
  'test:vite-preload': 'Vite preload error recovery handler unit',
  'test:session-pass-mappers': 'session pass & core.passes adapter mapper unit',
  'test:book-schedule-slot': 'atomic schedule slot booking client & local mirror unit',
  'test:roles-permissions': 'tenant roles and permission matrix validation unit',
  'test:logger': 'Central logger and sensitive data masking unit',
  'test:network-status': 'PWA online and offline state observer unit',
  'test:auth-signup': 'auth signup input validation and legal agreement invariants unit',
  'test:login-bootstrap': 'login bootstrap RPC fault isolation and soft-fail resilience unit',
  'test:org-onboarding': 'organization multi-fallback and new user onboarding state machine unit',
  'test:auth-onboarding-suite': 'composite suite for auth, bootstrap resilience, and org onboarding',
  'test:session-pass-org-integrity': 'EP_apps fork — target file removed',
  'test:booking-pass-atomic-contract': 'EP_apps fork — target file removed',
  'test:attendance-class-key': 'EP_apps fork — target file removed',
  'test:attendance-features': 'EP_apps fork — target file removed',
  'test:pin-check-in': 'EP_apps fork — target file removed',
  'test:pin-notify-copy': 'EP_apps fork — target file removed',
  'test:finance': 'EP_apps fork — target file removed',
  'test:multi-role-helpers': 'EP_apps fork — target file removed',
  'test:rls-membership-policy': 'EP_apps fork — target file removed',
  'test:architecture': 'EP_apps fork — target file removed',
  'check:db-types': 'EP_apps fork — target file removed',
  'test:preset-runtime-parity': 'EP_apps fork — target file removed',
  'test:driver-commute-empty-stops': 'EP_apps fork — target file removed',
  'test:industry-id-comparisons': 'EP_apps fork — target file removed',
  'test:desktop-sop-risk-matrix': 'EP_apps fork — target file removed',
  'test:sop-approval-engine': 'sop risk 3-step approval state machine unit',
  'test:sop-numbering-audit': 'sop document numbering and risk score unit',
  'test:sop-department-filter': 'sop department filter and counts unit',
  'test:sop-risk-ui-copy': 'sop risk RPC error Korean mapping unit',
  'test:sop-create-draft-session': 'sop draft create uses local getSession contract',
  'test:parent-booking-cancel': 'EP_apps fork — suite target broken or missing deps',
  'test:booking-write-path': 'EP_apps fork — suite target broken or missing deps',
  'test:industry-sync-registry': 'EP_apps fork — suite target broken or missing deps',
  'test:industry-catalog': 'EP_apps fork — suite target broken or missing deps',
  'test:industry-normalize': 'EP_apps fork — suite target broken or missing deps',
  'test:industry-manifest': 'EP_apps fork — suite target broken or missing deps',
  'test:industry-contract': 'EP_apps fork — suite target broken or missing deps',
  'test:capability-navigation': 'EP_apps fork — suite target broken or missing deps',
  'test:attendance-pass-atomic': 'EP_apps fork — suite target broken or missing deps',
  'test:absence-notify': 'EP_apps fork — suite target broken or missing deps',
  'test:makeup-schedule-atomic': 'EP_apps fork — suite target broken or missing deps',
  'test:sale-return-points': 'EP_apps fork — suite target broken or missing deps',
  'test:sale-redeem-consistency': 'EP_apps fork — suite target broken or missing deps',
  'test:resource-reservation': 'EP_apps fork — suite target broken or missing deps',
  'test:domain-roles': 'EP_apps fork — suite target broken or missing deps',
  'test:idempotency': 'EP_apps fork — suite target broken or missing deps',
  'test:capability-contract': 'EP_apps fork — suite target broken or missing deps',
  'test:capability-public-api': 'EP_apps fork — suite target broken or missing deps',
  'test:app-routing': 'EP_apps fork — suite target broken or missing deps',
  'test:plugin-flag-defaults': 'EP_apps fork — suite target broken or missing deps',
  'test:industry-id-migration': 'EP_apps fork — suite target broken or missing deps',
};

/**
 * BI 후보이지만 이번 목록에 없는 스크립트.
 * 자동 편입하지 않는다. 새 스크립트는 catalog / out-of-scope / 여기 중 하나에 분류해야 한다.
 */
export const INVENTORY_CANDIDATES = {
  'test:types-ownership': 'P19 type ownership. architecture 후보',
  'test:booking-query': 'booking unit 후보',
  'test:reschedule-booking': 'booking capability rescheduleBooking domain unit 후보',
  'test:attendance-pipeline': 'attendance capability unified attendance pipeline unit 후보',
  'test:payroll-calc-metrics': 'finance teacher payroll performance metrics calculation unit 후보',
  'test:roster-schema': 'roster capability industry roster schema configuration unit 후보',
  'test:data-provider': 'authorization(dataProvider tenant pinning and guard) 후보',
  'test:resource': 'resources capability. reservation과 별개',
  'test:customer-session': 'platform/session 후보',
  'test:hydrate-modules': 'persistence 후보',
  'test:clear-business-caches': 'persistence 후보',
  'test:create-organization-phone': 'organization 후보',
  'test:deeplink': 'platform. ci-cd에 있음',
  'test:bulk-import': 'students import. ci-cd에 있음',
  'test:rls-member-scope-harden': 'authorization. ci-cd에 있음',
  'test:parent-link-hotfix': 'authorization(parent/staff link). ci-cd static security에 있음',
  'test:staff-invite-token': 'authorization(staff invite token). ci-cd static security에 있음',
  'test:guardian-link-hardening': 'authorization(guardian link token/rate limit). ci-cd static security에 있음',
  'test:guardian-redeem-new-parent': 'authorization(guardian redeem new parent / re-point). ci-cd static security에 있음',
  'test:legacy-public-lockdown': 'authorization(legacy public tables drop / anon exposure). ci-cd static security에 있음',
  'test:legacy-booking-cleanup': 'authorization(legacy booking-app public objects drop / anon exposure). ci-cd static security에 있음',
  'test:grant-authenticated-payroll-join-requests': 'authorization(core payroll/join request table grants + hydrate table grant coverage). ci-cd static security에 있음',
  'test:security-boundary-harden': 'authorization(rls and rpc boundary hardening). ci-cd static security에 있음',
  'test:account-linking-security': 'authorization(account linking & token rpc security hardening). ci-cd static security에 있음',
  'test:tenant-isolation': 'authorization(tenant data isolation & rls regression hardening). ci-cd static security에 있음',
  'test:student-crud': 'students(refine student crud data provider contract). ci-cd static integration에 있음',
  'test:logout-protection': 'auth(conditional logout protection with offline pending mutation guard). ci-cd static integration에 있음',
  'test:settings-storage': 'persistence/settings(multi-vertical settings deep merge). candidate',
};

export function loadPackageScripts() {
  const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  return pkg.scripts ?? {};
}

export function catalogScriptsInOrder(rows = BUSINESS_INVARIANT_TESTS) {
  return [...rows].sort((a, b) => a.order - b.order).map((row) => row.script);
}

/**
 * @param {{ group?: string, kind?: string, ci?: string }} [filters]
 */
export function selectBusinessInvariantTests(filters = {}) {
  const group = filters.group || '';
  const kind = filters.kind || '';
  const ci = filters.ci || '';
  return [...BUSINESS_INVARIANT_TESTS]
    .sort((a, b) => a.order - b.order)
    .filter((row) => {
      if (group && row.group !== group) return false;
      if (kind && row.kind !== kind) return false;
      if (ci && row.ci !== ci) return false;
      if (!ci && row.ci === 'manual') return false;
      return true;
    });
}

export function validateBusinessInvariantCatalog(scripts = loadPackageScripts()) {
  const errors = [];
  const seen = new Set();
  const orders = new Set();

  for (const row of BUSINESS_INVARIANT_TESTS) {
    if (seen.has(row.script)) errors.push(`duplicate script: ${row.script}`);
    seen.add(row.script);
    if (!BUSINESS_INVARIANT_GROUPS.includes(row.group)) {
      errors.push(`invalid group for ${row.script}: ${row.group}`);
    }
    if (!BUSINESS_INVARIANT_KINDS.includes(row.kind)) {
      errors.push(`invalid kind for ${row.script}: ${row.kind}`);
    }
    if (!BUSINESS_INVARIANT_CIS.includes(row.ci)) {
      errors.push(`invalid ci for ${row.script}: ${row.ci}`);
    }
    if (!Number.isInteger(row.order) || row.order < 1) {
      errors.push(`invalid order for ${row.script}: ${row.order}`);
    }
    if (orders.has(row.order)) errors.push(`duplicate order: ${row.order} (${row.script})`);
    orders.add(row.order);
    if (!scripts[row.script]) errors.push(`missing package script: ${row.script}`);
  }

  const runner = String(scripts['test:business-invariants'] || '').trim();
  if (runner !== BUSINESS_INVARIANT_RUNNER) {
    errors.push(`test:business-invariants must be "${BUSINESS_INVARIANT_RUNNER}", got: ${runner || '(missing)'}`);
  }

  return errors;
}

export function collectCatalogIntegrityErrors(scripts = loadPackageScripts()) {
  return [
    ...validateBusinessInvariantCatalog(scripts),
    ...missingCatalogTargets(scripts).map((row) => `missing target: ${row}`),
    ...inventoryGaps(scripts).map((name) => `unclassified test script: ${name}`),
  ];
}

function scriptTargetPath(command) {
  if (typeof command !== 'string') return null;
  const tsx = command.match(/\btsx\s+(\S+\.(?:test\.)?(?:ts|tsx|mjs|js))/);
  if (tsx) return tsx[1];
  const node = command.match(/\bnode(?:\s+\S+)*\s+(scripts\/\S+\.(?:mjs|js|ts))/);
  if (node) return node[1];
  return null;
}

export function missingCatalogTargets(scripts = loadPackageScripts()) {
  const missing = [];
  for (const row of BUSINESS_INVARIANT_TESTS) {
    const command = scripts[row.script];
    const target = scriptTargetPath(command);
    if (!target) continue;
    if (!existsSync(join(root, target))) missing.push(`${row.script} → ${target}`);
  }
  return missing;
}

export function inventoryGaps(scripts = loadPackageScripts()) {
  const catalog = new Set(BUSINESS_INVARIANT_TESTS.map((row) => row.script));
  const unclassified = [];
  for (const name of Object.keys(scripts).sort()) {
    if (!name.startsWith('test:') && name !== 'check:db-types') continue;
    if (catalog.has(name)) continue;
    if (INVENTORY_META_SCRIPTS.has(name)) continue;
    if (INVENTORY_OUT_OF_SCOPE[name]) continue;
    if (INVENTORY_CANDIDATES[name]) continue;
    unclassified.push(name);
  }
  return unclassified;
}

export function inventoryCandidates() {
  return Object.entries(INVENTORY_CANDIDATES).map(([script, note]) => ({ script, note }));
}

export function printBusinessInvariantCatalog() {
  const rows = [...BUSINESS_INVARIANT_TESTS].sort((a, b) => a.order - b.order);
  console.log(`Business invariant catalog (${rows.length} scripts, catalog order)\n`);
  let current = '';
  for (const row of rows) {
    if (row.group !== current) {
      current = row.group;
      console.log(`[${row.group}]`);
    }
    const note = row.note ? ` — ${row.note}` : '';
    console.log(
      `  ${String(row.order).padStart(2, ' ')} ${row.script.padEnd(38)} ${row.kind.padEnd(10)} ci=${row.ci}${note}`
    );
  }
  const candidates = inventoryCandidates();
  if (candidates.length > 0) {
    console.log('\nInventory candidates (not in suite, not auto-included)');
    for (const row of candidates) {
      console.log(`  ${row.script.padEnd(38)} ${row.note}`);
    }
  }
}


/**
 * 게시 앱 계약 공통 검사.
 * 각 publishedApps/*.contract.test.ts 에서 앱 1종씩 호출한다.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDUSTRY_PRESETS } from '@/app/presets/presetRegistry';
import { resolveEnabledCaps, tileAllowed } from '../CompanyAppLauncherDashboard';
import {
  USER_FACING_ERROR_MESSAGES,
  sanitizeErrorToastMessage,
  userFacingErrorMessage,
} from '@/shared/errors/userFacingError';
import { isCompanyAppEnabled, type PublishedCompanyApp } from '../publishedCompanyApps';
import { canAccessCompanyApp } from '../companyAppAccess';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

function read(rel: string): string {
  const path = join(root, rel);
  assert.ok(existsSync(path), `missing file: ${rel}`);
  return readFileSync(path, 'utf8');
}

/** 연구소는 런처 타일이 없다(/rnd URL로만 진입) — 나머지 앱은 카탈로그 전체를 타일로 선언한다. */
export const LAUNCHER_TILELESS_APP_IDS: ReadonlySet<string> = new Set(['research']);

export function assertPublishedAppContract(app: PublishedCompanyApp): void {
  const plant = INDUSTRY_PRESETS.personal_plant_ops;
  assert.ok(plant, 'personal_plant_ops preset required');

  const enabled = resolveEnabledCaps('personal_plant_ops', [], [], []);
  for (const cap of app.capabilities) {
    assert.ok(
      enabled.includes(cap) || app.capabilities.some((c) => enabled.includes(c)),
      `${app.id}: capability ${cap} should be enabled (or sibling cap)`
    );
  }
  const launcher = read('src/pages/workspace/CompanyAppLauncherDashboard.tsx');
  // 타일은 카탈로그 전체를 선언하고, 노출 여부는 시범 운영 범위(companyAppScope)가 판정한다.
  if (LAUNCHER_TILELESS_APP_IDS.has(app.id)) {
    assert.doesNotMatch(launcher, new RegExp(`id:\\s*'${app.id}'`), `${app.id}: has no launcher tile`);
  } else {
    assert.equal(
      tileAllowed({ requiredAnyCapability: app.capabilities } as never, enabled),
      true,
      `${app.id}: launcher tile must be allowed for default plant caps`
    );
    assert.match(
      launcher,
      new RegExp(`id:\\s*'${app.id}'`),
      `${app.id}: must be declared in CompanyAppLauncherDashboard`
    );
    assert.match(
      launcher,
      new RegExp(`to:\\s*'${app.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`),
      `${app.id}: launcher path must be ${app.path}`
    );
  }
  // 관리자(admin) 기준으로 진입 가능 여부는 정확히 운영 범위 여부와 같다(범위 밖이면 관리자도 불가).
  // 059: 관리자 = admin 만 — owner 는 직원과 같으므로 이 기준에 쓰지 않는다.
  assert.equal(
    canAccessCompanyApp(app.id, { role: 'admin' }),
    isCompanyAppEnabled(app.id),
    `${app.id}: admin access must equal pilot-scope membership`
  );
  // 라우트 게이트: 이 앱 id로 CompanyAppAccessGate가 App.tsx 어딘가에 걸려 있어야 한다.
  const appSrc = read('src/App.tsx');
  assert.match(
    appSrc,
    new RegExp(`CompanyAppAccessGate appId="${app.id}"`),
    `${app.id}: App.tsx must wrap its route in CompanyAppAccessGate`
  );

  const appTsx = read('src/App.tsx');
  assert.match(
    appTsx,
    new RegExp(`path="${app.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`),
    `${app.id}: App.tsx must declare route ${app.path}`
  );

  assert.ok(existsSync(join(root, app.pageRel)), `${app.id}: missing page ${app.pageRel}`);
  for (const rel of app.errorSurfaceRels) {
    assert.ok(existsSync(join(root, rel)), `${app.id}: missing error surface ${rel}`);
  }

  // 앱 표면에서 네트워크 실패가 영문 그대로 뜨지 않도록 공통 계층이 살균한다.
  assert.equal(
    sanitizeErrorToastMessage('Failed to fetch'),
    USER_FACING_ERROR_MESSAGES.network,
    `${app.id}: Failed to fetch must be sanitized`
  );
  assert.equal(
    sanitizeErrorToastMessage('TypeError: Failed to fetch'),
    USER_FACING_ERROR_MESSAGES.network,
    `${app.id}: TypeError: Failed to fetch must be sanitized`
  );
  assert.equal(
    userFacingErrorMessage(new TypeError('Failed to fetch')),
    USER_FACING_ERROR_MESSAGES.network,
    `${app.id}: TypeError object must map to network copy`
  );
  assert.doesNotMatch(
    sanitizeErrorToastMessage('조회에 실패했습니다.'),
    /Failed to fetch|TypeError/i,
    `${app.id}: Korean fallback must stay Korean`
  );

  const notification = read('src/providers/notificationProvider.ts');
  assert.match(
    notification,
    /sanitizeErrorToastMessage/,
    `${app.id}: Refine notifications must sanitize Failed to fetch`
  );
  const feedback = read('src/shared/feedback/uiFeedback.ts');
  assert.match(
    feedback,
    /sanitizeErrorToastMessage/,
    `${app.id}: showToast(error) must sanitize Failed to fetch`
  );
}

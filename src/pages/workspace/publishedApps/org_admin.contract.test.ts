/**
 * 게시 앱 계약: org_admin (조직 관리)
 * 실행: npx tsx src/pages/workspace/publishedApps/org_admin.contract.test.ts
 */
import { assertPublishedAppContract } from './assertPublishedAppContract';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPublishedCompanyApp } from '../publishedCompanyApps';

const app = getPublishedCompanyApp('org_admin');
assertPublishedAppContract(app);

// ── 위임자 진입(P1 #4): 화면 게이트 소스 계약 ──
const shell = readFileSync(new URL('../WorkspaceStaffAccessPage.tsx', import.meta.url), 'utf8');
assert.match(shell, /resolveOrgAdminDelegation/, '화면 권한은 위임 키(직급+개인 권한 병합)로 판정');
assert.match(shell, /to: ORG_ADMIN_ROLES,[\s\S]*?visible: isFull/, '직급·권한(템플릿 편집) 탭은 전권만');
assert.match(shell, /visible: canMembers \|\| canManage \|\| canStructure/, '임직원 탭은 위임자에게도 보인다');
assert.match(shell, /ORG_ADMIN_ROLES\) && !isFull/, '직급 템플릿 경로는 전권이 아니면 /my 로 돌려보낸다');
const appSrc = readFileSync(new URL('../../../App.tsx', import.meta.url), 'utf8');
assert.match(appSrc, /<CompanyAppAccessGate appId="org_admin">/, '라우트 게이트는 CompanyAppAccessGate(위임자 포함 규칙)');
assert.match(appSrc, /path="\/workspace\/settings"[^>]*element=\{<OrgAdminOnlyRoute>|path="\/workspace\/setup-wizard" element=\{<OrgAdminOnlyRoute>/, '설정·마법사는 관리자 전용 유지');

console.log('publishedApps/org_admin.contract.test.ts: ok');

/**
 * 초안 생성은 Supabase auth.getUser가 아니라 앱 세션(getSession)에서 작성자를 읽는다.
 * 실행: npx tsx src/capabilities/sop_risk_assessment/services/createDraftSession.contract.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, 'riskAssessmentApprovalService.ts'), 'utf8');

assert.ok(source.includes("from '@/core/auth/services/authService'"));
assert.ok(source.includes('getSession('));
assert.ok(source.includes('created_by: userId'));
assert.equal(source.includes('auth.getUser()'), false);

console.log('createDraftSession.contract.test.ts: ok');

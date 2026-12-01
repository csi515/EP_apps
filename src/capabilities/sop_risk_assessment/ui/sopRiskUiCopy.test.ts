/**
 * 실행: npx tsx src/capabilities/sop_risk_assessment/ui/sopRiskUiCopy.test.ts
 */
import assert from 'node:assert/strict';
import { mapSopRiskRpcError } from './sopRiskUiCopy';

assert.equal(mapSopRiskRpcError('not draft'), '초안 상태에서만 요청할 수 있습니다. 상태를 확인해 주세요.');
assert.equal(mapSopRiskRpcError('forbidden'), '권한이 없습니다.');
assert.equal(mapSopRiskRpcError('signature required'), '서명을 입력해 주세요.');
assert.equal(mapSopRiskRpcError('reviewer required'), '검토자를 선택해 주세요.');
assert.equal(mapSopRiskRpcError('approver required'), '최종 승인자를 선택해 주세요.');
assert.match(mapSopRiskRpcError('Auth session missing!'), /로그인/);

console.log('sopRiskUiCopy.test.ts: ok');

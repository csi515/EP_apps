/**
 * 실행 과제 진척 → 목표 progress_rate 롤업 계약
 * 실행: npx tsx src/capabilities/mbo/services/mboProjectProgressRollup.contract.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { calculateWeightedObjectiveProgress } from '../domain/mboEngine';

const root = join(dirname(fileURLToPath(import.meta.url)));
const projectService = readFileSync(join(root, 'mboProjectService.ts'), 'utf8');
const overlay = readFileSync(
  join(root, '../ui/MboManagementOverlayStack.tsx'),
  'utf8',
);

assert.match(
  projectService,
  /typeof safePayload\.progress_rate === 'number'/,
  'updateProject는 progress_rate 변경 시 롤업을 호출해야 함',
);
assert.match(
  projectService,
  /rollupObjectiveProgressFromProject\(organizationId, id\)/,
  'updateProject → rollupObjectiveProgressFromProject 연결',
);
assert.match(
  projectService,
  /calculateWeightedObjectiveProgress/,
  '형제 과제 가중 평균으로 목표 진척을 산출',
);
assert.match(
  projectService,
  /rollupAncestorObjectivesFromChildren/,
  '자식 목표 진척 변경 시 상위 목표 연쇄 롤업',
);
assert.match(
  overlay,
  /progress_rate:\s*progressRate/,
  '시트 저장이 project.progress_rate를 갱신',
);
assert.match(overlay, /objQuery\?\.refetch/, '저장 후 목표 목록 재조회로 모달·요약 동기화');

assert.equal(
  calculateWeightedObjectiveProgress([
    { weight: 1, progressRate: 40 },
    { weight: 1, progressRate: 60 },
  ]),
  50,
);

console.log('mboProjectProgressRollup.contract.test.ts: ok');

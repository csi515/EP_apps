import assert from 'node:assert/strict';
import {
  applyProjectProgressToObjectives,
  collectObjectiveSubtreeIds,
  resolveObjectiveProgressFromProjects,
} from './mboProgressSyncEngine';

const objectives = [
  { id: 'co', parentId: null, progressRate: 10, weight: 100 },
  { id: 'dept', parentId: 'co', progressRate: 10, weight: 100 },
  { id: 'ind', parentId: 'dept', progressRate: 10, weight: 100 },
];

assert.deepEqual([...collectObjectiveSubtreeIds('co', objectives)].sort(), [
  'co',
  'dept',
  'ind',
]);
assert.deepEqual([...collectObjectiveSubtreeIds('dept', objectives)].sort(), [
  'dept',
  'ind',
]);

const projects = [
  { objectiveId: 'ind', progressRate: 80 },
  { objectiveId: 'dept', progressRate: 40 },
];

assert.equal(
  resolveObjectiveProgressFromProjects(objectives[2]!, objectives, projects),
  80,
  '개인 목표는 자기 과제 진척',
);
assert.equal(
  resolveObjectiveProgressFromProjects(objectives[1]!, objectives, projects),
  60,
  '조직 목표는 자기+하위 과제 평균 (40+80)/2',
);
assert.equal(
  resolveObjectiveProgressFromProjects(objectives[0]!, objectives, projects),
  60,
  '전사 목표는 하위 트리 과제 평균',
);

const synced = applyProjectProgressToObjectives(objectives, projects);
assert.equal(synced[0]!.progressRate, 60);
assert.equal(synced[1]!.progressRate, 60);
assert.equal(synced[2]!.progressRate, 80);

const untouched = applyProjectProgressToObjectives(objectives, []);
assert.equal(untouched[0]!.progressRate, 10, '과제 없으면 기존 값 유지');

console.log('mboProgressSyncEngine.test.ts: ok');

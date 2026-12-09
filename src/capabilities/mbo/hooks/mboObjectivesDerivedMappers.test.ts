import assert from 'node:assert/strict';
import { filterPortfolioProjectsForViewer } from './mboObjectivesDerivedMappers';
import type { PortfolioProject } from '../domain/projectPortfolioEngine';

function stubProject(partial: Pick<PortfolioProject, 'id' | 'ownerId'>): PortfolioProject {
  return {
    id: partial.id,
    title: partial.id,
    ownerId: partial.ownerId,
    ownerName: partial.ownerId ?? '',
    status: 'in_progress',
    progressRate: 0,
    startDate: '2026-01-01',
    targetDate: '2026-12-31',
  };
}

const rows = [
  stubProject({ id: 'p-self', ownerId: 'u-self' }),
  stubProject({ id: 'p-sub', ownerId: 'u-sub' }),
  stubProject({ id: 'p-boss', ownerId: 'u-boss' }),
  stubProject({ id: 'p-orphan', ownerId: null }),
];

const asStaff = filterPortfolioProjectsForViewer(rows, {
  isOrgAdmin: false,
  viewerUserId: 'u-self',
  managedUserIds: new Set(['u-sub']),
});
assert.deepEqual(
  asStaff.map((p) => p.id).sort(),
  ['p-self', 'p-sub'],
  '실행 과제/월간: 본인+조직도 하위만',
);

const asAdmin = filterPortfolioProjectsForViewer(rows, {
  isOrgAdmin: true,
  viewerUserId: 'u-self',
  managedUserIds: new Set(),
});
assert.equal(asAdmin.length, 4, '조직 관리자는 전체');

const noViewer = filterPortfolioProjectsForViewer(rows, {
  isOrgAdmin: false,
  viewerUserId: null,
  managedUserIds: new Set(['u-sub']),
});
assert.equal(noViewer.length, 0, 'viewer 없으면 비움');

console.log('mboObjectivesDerivedMappers.test.ts: ok');

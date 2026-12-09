/**
 * 실행: npx tsx server/local-auth/ensureOrganizationPositionTitles.test.ts
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_ORGANIZATION_POSITION_SEED_ROWS,
  ensureOrganizationPositionTitles,
} from './ensureOrganizationPositionTitles';

const calls: { text: string; params?: unknown[] }[] = [];
const client = {
  query: async <T,>(text: string, params?: unknown[]) => {
    calls.push({ text, params });
    return { rows: [] as T[] };
  },
};

await ensureOrganizationPositionTitles(client, 'org-a');
await ensureOrganizationPositionTitles(client, 'org-a');
assert.equal(calls.length, 2, '멱등: 두 번 호출해도 ON CONFLICT DO NOTHING');
assert.equal(calls[0]?.params?.[0], 'org-a');
assert.equal(calls[1]?.params?.[0], 'org-a');
assert.match(calls[0]?.text ?? '', /ON CONFLICT \(organization_id, name\) DO NOTHING/);
assert.match(calls[0]?.text ?? '', /구성원/);
assert.match(calls[0]?.text ?? '', /DESCENDANTS/);
assert.equal(DEFAULT_ORGANIZATION_POSITION_SEED_ROWS.length, 12);
assert.ok(DEFAULT_ORGANIZATION_POSITION_SEED_ROWS.some((r) => r.name === '구성원'));
assert.ok(DEFAULT_ORGANIZATION_POSITION_SEED_ROWS.some((r) => r.scope_hint === 'GLOBAL'));

console.log('ensureOrganizationPositionTitles.test.ts: ok');

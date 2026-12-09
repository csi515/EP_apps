/**
 * 조직 직책 마스터 기본 시드 (migrations/domain/051 과 동일 VALUES).
 * 마이그레이션 이후 생성된 조직도 동일 기본 직책을 갖도록 시드/부트스트랩에서 호출.
 */
type Queryable = {
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: T[] }>;
};

export async function ensureOrganizationPositionTitles(
  client: Queryable,
  organizationId: string,
): Promise<void> {
  await client.query(
    `
    INSERT INTO core.organization_position_titles (
      organization_id, name, is_org_leader, scope_hint, sort_order
    )
    SELECT $1::uuid, v.name, v.is_org_leader, v.scope_hint, v.sort_order
    FROM (
      VALUES
        ('대표이사', true,  'DESCENDANTS', 10),
        ('센터장',   true,  'DESCENDANTS', 20),
        ('그룹장',   true,  'DESCENDANTS', 30),
        ('실장',     true,  'DESCENDANTS', 40),
        ('부장',     true,  'DESCENDANTS', 50),
        ('팀장',     true,  'DESCENDANTS', 60),
        ('파트장',   true,  'DESCENDANTS', 70),
        ('사무국장', true,  'DESCENDANTS', 80),
        ('섹션장',   true,  'DESCENDANTS', 90),
        ('공장장',   true,  'DESCENDANTS', 100),
        ('구성원',   false, 'SELF_ONLY',   200),
        ('전사 열람', false, 'GLOBAL',     210)
    ) AS v(name, is_org_leader, scope_hint, sort_order)
    ON CONFLICT (organization_id, name) DO NOTHING
    `,
    [organizationId],
  );
}

/** PostgREST upsert용 기본 직책 페이로드 (스모크 자가치유) */
export const DEFAULT_ORGANIZATION_POSITION_SEED_ROWS = [
  { name: '대표이사', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 10 },
  { name: '센터장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 20 },
  { name: '그룹장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 30 },
  { name: '실장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 40 },
  { name: '부장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 50 },
  { name: '팀장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 60 },
  { name: '파트장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 70 },
  { name: '사무국장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 80 },
  { name: '섹션장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 90 },
  { name: '공장장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 100 },
  { name: '구성원', is_org_leader: false, scope_hint: 'SELF_ONLY', sort_order: 200 },
  { name: '전사 열람', is_org_leader: false, scope_hint: 'GLOBAL', sort_order: 210 },
] as const;

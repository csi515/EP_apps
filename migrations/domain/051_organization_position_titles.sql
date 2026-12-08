-- 조직 직책 마스터 (센터장·팀장 등). is_org_leader → 부여 시 DESCENDANTS.
CREATE TABLE IF NOT EXISTS core.organization_position_titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
  name varchar(32) NOT NULL,
  is_org_leader boolean NOT NULL DEFAULT false,
  /** SELF_ONLY | DESCENDANTS | GLOBAL — 부여 시 scope. is_org_leader true면 DESCENDANTS 권장 */
  scope_hint varchar(16) NOT NULL DEFAULT 'SELF_ONLY'
    CHECK (scope_hint IN ('SELF_ONLY', 'DESCENDANTS', 'GLOBAL')),
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organization_position_titles_org_name UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS organization_position_titles_org_idx
  ON core.organization_position_titles (organization_id, sort_order);

COMMENT ON TABLE core.organization_position_titles IS
  '조직 직책 마스터. 보드·임직원 직책 선택 옵션.';
COMMENT ON COLUMN core.organization_position_titles.is_org_leader IS
  'true면 조직장 권한(DESCENDANTS) 연동';
COMMENT ON COLUMN core.organization_position_titles.scope_hint IS
  '부여 시 department_members.scope_type';

-- 기존 테넌트에 기본 직책 시드 (이미 있으면 있으면)
INSERT INTO core.organization_position_titles (organization_id, name, is_org_leader, scope_hint, sort_order)
SELECT o.id, v.name, v.is_org_leader, v.scope_hint, v.sort_order
FROM core.organizations o
CROSS JOIN (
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
ON CONFLICT (organization_id, name) DO NOTHING;

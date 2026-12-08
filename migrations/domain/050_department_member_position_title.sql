-- 조직 배치 직책(센터장·팀장 등). 권한 SoT는 계속 scope_type(DESCENDANTS).
ALTER TABLE core.department_members
  ADD COLUMN IF NOT EXISTS position_title varchar(32) NULL;

COMMENT ON COLUMN core.department_members.position_title IS
  '조직 유형 기반 직책(센터장·그룹장·팀장·구성원 등). NULL이면 UI가 unit_kind+scope로 파생.';

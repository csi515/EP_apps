-- 039: 유해화학·MSDS Capability 앱 제거에 따른 스키마 정리
-- 038 히스토리는 유지. 테이블·함수·정책만 IF EXISTS로 제거.

DROP POLICY IF EXISTS chemical_usage_logs_select ON core.chemical_usage_logs;
DROP POLICY IF EXISTS chemical_usage_logs_insert ON core.chemical_usage_logs;
DROP POLICY IF EXISTS chemical_usage_logs_update ON core.chemical_usage_logs;
DROP POLICY IF EXISTS chemical_usage_logs_delete ON core.chemical_usage_logs;

DROP POLICY IF EXISTS hazardous_substances_select ON core.hazardous_substances;
DROP POLICY IF EXISTS hazardous_substances_insert ON core.hazardous_substances;
DROP POLICY IF EXISTS hazardous_substances_update ON core.hazardous_substances;
DROP POLICY IF EXISTS hazardous_substances_delete ON core.hazardous_substances;

DROP TABLE IF EXISTS core.chemical_usage_logs CASCADE;
DROP TABLE IF EXISTS core.hazardous_substances CASCADE;

DROP FUNCTION IF EXISTS core.can_manage_hazardous_substances(uuid);

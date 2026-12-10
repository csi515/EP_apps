/**
 * 범용 업종 셸(GenericIndustryShell) 탭별 요구 Capability 및 접근 권한 규칙
 * 순수 비즈니스/라우트 규칙 모듈 (React 및 CSS 자산 의존성 없음)
 */
import {
  isCompanyAppEnabled,
  type PublishedCompanyAppId,
} from '@/pages/workspace/publishedCompanyApps';
import type { PlatformFeatureId } from '@/pages/workspace/companyAppScope';
import { isPlatformFeatureEnabled } from '@/pages/workspace/publishedCompanyApps';

export const TAB_REQUIRED_CAPABILITIES: Record<string, readonly string[]> = {
  // capability 번들 list 경로 (capabilityListViews.ts)
  'patents': ['patent_ip_asset'],
  'patent-inventors': ['patent_ip_asset'],
  'research-project-gates': ['research_project'],
  'research-project-deliverables': ['research_project'],
  'leave-balances': ['leave_management'],
  'leave-requests': ['leave_management'],
  'pos-reconciliations': ['daily_pos_reconciliation'],
  'rfid-cards': ['lost_card_rfid'],
  'valet-custody': ['valet_key_custody'],
  'coatroom-baggage': ['coatroom_baggage'],
  'locker-overrides': ['locker_emergency_override'],
  'sound-broadcasts': ['sound_broadcast_schedule'],
  'certificates': ['certificate_issuance'],
  'blacklist-guard': ['customer_blacklist_guard'],
  'supervision-audits': ['franchise_supervision'],
  'privacy-audits': ['nda_privacy_audit'],
  'sublease-contracts': ['sublease_space_contract'],
  'calibration-devices': ['calibration_metering'],
  'access-keys': ['key_access_control'],
  'hazardous-waste': ['hazardous_waste_log'],
  'consumable-dispenser': ['consumable_dispenser'],
  'utility-meters': ['energy_utility_meter'],
  'staff-onboardings': ['onboarding_checklist'],
  'skills-matrix': ['skills_matrix_cert'],
  'whistleblower-grievances': ['whistleblower_grievance'],
  'uniform-gear': ['uniform_safety_gear'],
  'petty-cash': ['petty_cash_expense'],
  'tax-withholdings': ['prepaid_tax_withholding'],
  'profit-share': ['royalty_profit_share'],
  'warranty-claims': ['service_warranty_claim'],
  'custom-orders': ['custom_order_craft'],
  'media-assets': ['media_asset_dam'],
  'art-exhibitions': ['exhibition_art_curation'],
  'vip-profiles': ['vip_concierge_preference'],
  'study-groups': ['study_group_study_hall'],
  'mentoring-pairs': ['mentor_mentee_match'],
  'pl-cashflows': ['simple_pl_cashflow'],
  'fixed-assets': ['fixed_asset_depreciation'],
  'procurement-3way': ['procurement_3way_match'],
  'fefo-lots': ['fefo_lot_tracker'],
  'budget-ceilings': ['budget_ceiling_quota'],
  'audit-trails': ['field_audit_trail'],
  'vendor-scorecards': ['vendor_scorecard'],
  'baby-food': ['baby_food_coop'],
  'baby-food/settlement': ['baby_food_coop'],
  students: ['roster', 'enrollment', 'attendance', 'passes', 'consultation_crm'],
  // 기본 5대 기능 및 재무 허브
  bookings: ['booking', 'seat_room'],
  fleet: ['booking', 'seat_room'],
  grievances: ['whistleblower_grievance'],
  'intranet-hub': ['mbo', 'whistleblower_grievance', 'research_project', 'approval_workflow'],
  attendance: ['attendance'],
  passes: ['passes'],
  lockers: ['locker'],
  inventory: ['inventory'],
  finance: ['billing_invoicing', 'ledger_simple', 'credit_wallet', 'billing'],

  // 확장 Capability 슬러그 라우트 (URL 슬러그와 1:1 매핑)
  'seat-rooms': ['seat_room', 'booking'],
  pipelines: ['task_pipeline'],
  'billing-invoices': ['billing_invoicing', 'billing'],
  consultations: ['consultation_crm'],
  charts: ['treatment_chart'],
  consents: ['safety_consent'],
  curriculum: ['curriculum_progress'],
  retention: ['retention_marketing'],
  kds: ['table_order_kds'],
  'diet-body-log': ['diet_body_log'],
  shuttle: ['vehicle_shuttle', 'transport'],
  'commission-payroll': ['commission_payroll'],
  'lost-found': ['lost_found'],
  'recipe-bom': ['recipe_bom'],
  contracts: ['digital_contract'],
  'seat-timers': ['seat_timer_billing'],
  portfolio: ['treatment_portfolio'],
  'work-orders': ['work_order_kanban'],
  'turn-queue': ['waitlist_turn_queue'],
  'deposit-escrow': ['deposit_escrow'],
  'equipment-lifecycle': ['equipment_lifecycle'],
  'package-billing': ['package_split_billing'],
  'grade-analytics': ['exam_grade_analytics'],
  'staff-call': ['kiosk_staff_call'],
  'family-tree': ['membership_referral_tree'],
  'hygiene-log': ['hygiene_haccp_log'],
  'sop-risk': ['sop_risk_assessment'],
  'risk-approvals': ['sop_risk_assessment'],
  'vendor-ap': ['vendor_ap_invoice'],
  'work-payroll': ['work_attendance_payroll'],
  'pickup-orders': ['pickup_orders'],
  'loyalty-stamps': ['loyalty_stamp'],
  policies: ['workplace_policy'],
  handover: ['feedbacks'],
  feedbacks: ['feedbacks'],
  incidents: ['feedbacks'],
  mbo: ['mbo'],
  'lab-projects': ['research_project'],
  'research-projects': ['research_project'],
  'change-management': ['change_management'],
  'leave-management': ['leave_management'],
  'facility-incidents': ['facility_incident_report'],
  'electronic-lab-notebooks': ['electronic_lab_notebook'],
  'lab-notebook-signatures': ['electronic_lab_notebook'],
  'vehicle-mileage-logs': ['vehicle_mileage_log'],
};

/**
 * 셸 탭 → 소속 게시 앱(카탈로그) 매핑.
 * 전용 라우트(`/workspace/<app>`)와 별개로 `/sop-risk`, `/patents`처럼 셸 탭 URL로도 같은 화면이 열리므로,
 * 시범 운영 범위(companyAppScope) 밖 앱의 탭은 셸에서도 렌더하지 않는다.
 * 여러 앱이 공유하는 플랫폼 탭(approvals·inventory·bookings·seat-rooms 등)은 의도적으로 넣지 않는다.
 */
export const TAB_COMPANY_APP: Readonly<Record<string, PublishedCompanyAppId>> = {
  mbo: 'mbo',
  grievances: 'grievances',
  'whistleblower-grievances': 'grievances',
  'sop-risk': 'sop_risk',
  'risk-approvals': 'sop_risk',
  'supply-restock': 'supply_restock',
  fleet: 'resources',
  'lab-projects': 'research',
  'research-projects': 'research',
  'research-project-gates': 'research',
  'research-project-deliverables': 'research',
  'research-project-links': 'research',
  patents: 'research',
  'patent-inventors': 'research',
  'patent-ip-asset': 'research',
};

export function resolveTabCompanyApp(tab: string): PublishedCompanyAppId | null {
  return TAB_COMPANY_APP[tab] ?? null;
}

/** 탭이 시범 운영 범위 밖 앱에 속하면 true (렌더 금지) */
/** 셸 탭 → 플랫폼 기능(앱 카탈로그 밖). 범위 밖이면 셸에서도 렌더하지 않는다. */
export const TAB_PLATFORM_FEATURE: Readonly<Record<string, PlatformFeatureId>> = {
  approvals: 'e_approval',
  'approval-workflow': 'e_approval',
  inventory: 'inventory',
};

export function resolveTabPlatformFeature(tab: string): PlatformFeatureId | null {
  return TAB_PLATFORM_FEATURE[tab] ?? null;
}

/** 탭이 시범 운영 범위 밖 플랫폼 기능(전자결재·재고)이면 true */
export function isTabOutOfPilotPlatformScope(tab: string): boolean {
  const id = resolveTabPlatformFeature(tab);
  return id !== null && !isPlatformFeatureEnabled(id);
}

export function isTabOutOfPilotScope(tab: string): boolean {
  const appId = resolveTabCompanyApp(tab);
  return appId !== null && !isCompanyAppEnabled(appId);
}

/**
 * 신규 Capability 탭 메타데이터 및 요구 Capability 동적 등록
 */
export function registerIndustryTab(
  metadata: TabMetadataItem,
  requiredCapabilities?: readonly string[]
): void {
  TAB_METADATA[metadata.tab] = metadata;
  if (requiredCapabilities && requiredCapabilities.length > 0) {
    TAB_REQUIRED_CAPABILITIES[metadata.tab] = requiredCapabilities;
  } else {
    TAB_REQUIRED_CAPABILITIES[metadata.tab] = [metadata.primaryCapability];
  }
}

export function isTabAllowedForCapabilities(tab: string, enabledCaps: readonly string[]): boolean {
  const required = TAB_REQUIRED_CAPABILITIES[tab];
  if (required) {
    return required.some((cap) => enabledCaps.includes(cap));
  }
  // 신규 Capability 컨벤션 기반 자동 허용 (kebab-case 슬러그 -> snake_case 매핑)
  const normalizedSlug = tab.replace(/-/g, '_');
  if (enabledCaps.includes(tab) || enabledCaps.includes(normalizedSlug)) {
    return true;
  }
  return true;
}

export type TabImplementationTier = 'tier1_ready' | 'tier2_basic';

export interface TabMetadataItem {
  tab: string;
  label: string;
  description: string;
  tier: TabImplementationTier;
  primaryCapability: string;
}

export const TAB_METADATA: Record<string, TabMetadataItem> = {
  // 공통 기본 탭
  dashboard: {
    tab: 'dashboard',
    label: '홈 대시보드',
    description: '사업장 운영 요약 및 주요 바로가기',
    tier: 'tier1_ready',
    primaryCapability: 'core',
  },
  students: {
    tab: 'students',
    label: '고객·회원 관리',
    description: '회원 및 고객 명부 조회와 신규 등록',
    tier: 'tier1_ready',
    primaryCapability: 'roster',
  },
  bookings: {
    tab: 'bookings',
    label: '예약·공간',
    description: '예약 일정 및 공간 좌석 캘린더',
    tier: 'tier1_ready',
    primaryCapability: 'booking',
  },
  'seat-rooms': {
    tab: 'seat-rooms',
    label: '좌석·공간 현황',
    description: '좌석 및 룸 점유/예약 현황',
    tier: 'tier1_ready',
    primaryCapability: 'seat_room',
  },
  attendance: {
    tab: 'attendance',
    label: '출결 관리',
    description: '입·퇴실 출석 확인 및 기록',
    tier: 'tier1_ready',
    primaryCapability: 'attendance',
  },
  passes: {
    tab: 'passes',
    label: '이용권·수강권',
    description: '회원권 및 이용권 잔여 관리',
    tier: 'tier1_ready',
    primaryCapability: 'passes',
  },
  lockers: {
    tab: 'lockers',
    label: '사물함·락커',
    description: '사물함 배정 및 만료 관리',
    tier: 'tier1_ready',
    primaryCapability: 'locker',
  },
  inventory: {
    tab: 'inventory',
    label: '재고·상품',
    description: '판매 상품 및 소모품 재고 관리',
    tier: 'tier2_basic',
    primaryCapability: 'inventory',
  },
  finance: {
    tab: 'finance',
    label: '수납·정산',
    description: '수납 내역 및 매출 원장 관리',
    tier: 'tier1_ready',
    primaryCapability: 'billing_invoicing',
  },
  consultations: {
    tab: 'consultations',
    label: '상담 내역',
    description: '고객 상담 기록 및 이력 관리',
    tier: 'tier1_ready',
    primaryCapability: 'consultation_crm',
  },
  'billing-invoices': {
    tab: 'billing-invoices',
    label: '청구서 관리',
    description: '정기 청구 및 인보이스 발행',
    tier: 'tier1_ready',
    primaryCapability: 'billing_invoicing',
  },
  pipelines: {
    tab: 'pipelines',
    label: '업무 파이프라인',
    description: '공정 및 단계별 업무 처리 현황',
    tier: 'tier2_basic',
    primaryCapability: 'task_pipeline',
  },
  charts: {
    tab: 'charts',
    label: '시술·관리 차트',
    description: '고객 시술 사진 및 맞춤 차트 기록',
    tier: 'tier2_basic',
    primaryCapability: 'treatment_chart',
  },
  consents: {
    tab: 'consents',
    label: '안전 동의서',
    description: '서명 동의서 및 서약서 보관 관리',
    tier: 'tier2_basic',
    primaryCapability: 'safety_consent',
  },
  curriculum: {
    tab: 'curriculum',
    label: '학습 진도·성장 리포트',
    description: '교재별 진도 체크, 승급 심사 및 성장 리포트 발행',
    tier: 'tier2_basic',
    primaryCapability: 'curriculum_progress',
  },
  retention: {
    tab: 'retention',
    label: '자동 리텐션 마케팅',
    description: '수강권 만료 D-Day 알림 및 재방문 주기 리마인드 큐',
    tier: 'tier2_basic',
    primaryCapability: 'retention_marketing',
  },
  kds: {
    tab: 'kds',
    label: '주방 KDS·테이블 주문',
    description: '테이블 QR 주문 접수 및 주방 조리 디스플레이',
    tier: 'tier2_basic',
    primaryCapability: 'table_order_kds',
  },
  'diet-body-log': {
    tab: 'diet-body-log',
    label: '식단·체성분 다이어리',
    description: '인바디 변화 추이, 운동 루틴 볼륨 및 식단 1:1 코멘트 피드백',
    tier: 'tier2_basic',
    primaryCapability: 'diet_body_log',
  },
  shuttle: {
    tab: 'shuttle',
    label: '안심통학·셔틀관제',
    description: '셔틀 차량 노선 운행, 정류장 승하차 체크 및 3분 전 도착 알림',
    tier: 'tier2_basic',
    primaryCapability: 'vehicle_shuttle',
  },
  'commission-payroll': {
    tab: 'commission-payroll',
    label: '프리랜서·인센티브 정산',
    description: '전문가별 매출 기여도 요율 수당 계산 및 3.3% 사업소득세 원천징수',
    tier: 'tier2_basic',
    primaryCapability: 'commission_payroll',
  },
  'lost-found': {
    tab: 'lost-found',
    label: '시설 분실물 보관',
    description: '락커·샤워실 습득물의 30일 법적 보관 기한 추적 및 반환/폐기',
    tier: 'tier2_basic',
    primaryCapability: 'lost_found',
  },
  'recipe-bom': {
    tab: 'recipe-bom',
    label: '레시피·BOM 원가',
    description: '메뉴별 원재료 배합비 설정 및 주문 시 재고 자동 차감',
    tier: 'tier2_basic',
    primaryCapability: 'recipe_bom',
  },
  contracts: {
    tab: 'contracts',
    label: '현장 전자계약',
    description: '태블릿 서명 표준계약서 및 환불 위약금 규정 아카이브',
    tier: 'tier2_basic',
    primaryCapability: 'digital_contract',
  },
  'seat-timers': {
    tab: 'seat-timers',
    label: '시간제 타이머·과금',
    description: '좌석/룸 실시간 잔여시간 카운트다운 및 초과요금 자동 과금',
    tier: 'tier2_basic',
    primaryCapability: 'seat_timer_billing',
  },
  portfolio: {
    tab: 'portfolio',
    label: '시술 룩북·업셀링',
    description: '디자이너 시술 포트폴리오 및 옵션 추가 맞춤 견적',
    tier: 'tier2_basic',
    primaryCapability: 'treatment_portfolio',
  },
  'work-orders': {
    tab: 'work-orders',
    label: '정비 칸반·견적',
    description: '정비 공정 5단계 칸반 보드 및 부품/공임 명세서 발행',
    tier: 'tier2_basic',
    primaryCapability: 'work_order_kanban',
  },
  'turn-queue': {
    tab: 'turn-queue',
    label: '순번대기·호출보드',
    description: '입구 태블릿 발권, 매장 DID 전광판 및 예상 대기시간 계산',
    tier: 'tier2_basic',
    primaryCapability: 'waitlist_turn_queue',
  },
  'deposit-escrow': {
    tab: 'deposit-escrow',
    label: '예약보증금·노쇼방지',
    description: '사전 예치금 에스크로 관리, 결제 시 자동 공제 및 노쇼 위약금 전입',
    tier: 'tier2_basic',
    primaryCapability: 'deposit_escrow',
  },
  'equipment-lifecycle': {
    tab: 'equipment-lifecycle',
    label: '장비수명·유지보수',
    description: '기구 정기 점검 주기, 감가상각 가액 및 신규 교체 vs 수리 진단',
    tier: 'tier2_basic',
    primaryCapability: 'equipment_lifecycle',
  },
  'package-billing': {
    tab: 'package-billing',
    label: '복합패키지·선수금',
    description: '결합 패키지 일시불 선수금 부채 보관 및 소진별 매출 실현 안분',
    tier: 'tier2_basic',
    primaryCapability: 'package_split_billing',
  },
  'grade-analytics': {
    tab: 'grade-analytics',
    label: '단원평가·성적분석',
    description: '시험 채점, 반 평균/표준편차(Z-Score) 및 영역별 취약 단원 분석',
    tier: 'tier2_basic',
    primaryCapability: 'exam_grade_analytics',
  },
  'staff-call': {
    tab: 'staff-call',
    label: '직원호출·벨보드',
    description: '좌석/룸 원터치 호출 접수 및 카운터 실시간 벨보드 모니터',
    tier: 'tier2_basic',
    primaryCapability: 'kiosk_staff_call',
  },
  'family-tree': {
    tab: 'family-tree',
    label: '패밀리·형제할인',
    description: '가족 그룹 묶음, 형제/자매 자동 결합 할인 및 공용 크레딧 지갑 공유',
    tier: 'tier2_basic',
    primaryCapability: 'membership_referral_tree',
  },
  'hygiene-log': {
    tab: 'hygiene-log',
    label: '주방위생·보건증',
    description: '냉장/냉동 실측 온도 기록, 식약처 위생 체크리스트 및 직원 보건증 만료 관리',
    tier: 'tier2_basic',
    primaryCapability: 'hygiene_haccp_log',
  },
  'sop-risk': {
    tab: 'sop-risk',
    label: '작업표준·위험성평가',
    description: '공정별 작업표준(SOP), 5x5 빈도·강도 위험성평가 및 개선대책 관리',
    tier: 'tier2_basic',
    primaryCapability: 'sop_risk_assessment',
  },
  'risk-approvals': {
    tab: 'risk-approvals',
    label: '내 결재 대기함',
    description: '작업표준·위험성평가 검토/승인 대기 문서 (작성-검토-승인 3단계)',
    tier: 'tier2_basic',
    primaryCapability: 'sop_risk_assessment',
  },
  'vendor-ap': {
    tab: 'vendor-ap',
    label: '공급처·매입세무',
    description: 'B2B 거래처 원장, 외상 매입 전표(AP), 원가 변동 모니터링 및 부가세 매입세액 합계표',
    tier: 'tier2_basic',
    primaryCapability: 'vendor_ap_invoice',
  },
  'work-payroll': {
    tab: 'work-payroll',
    label: '직원근태·급여명세',
    description: '매장 Wi-Fi/GPS 출퇴근 인증, 주 15시간 주휴수당, 연장·야간가산 및 법정 임금명세서',
    tier: 'tier2_basic',
    primaryCapability: 'work_attendance_payroll',
  },
  'pickup-orders': {
    tab: 'pickup-orders',
    label: '사전예약·픽업칸반',
    description: '수령 희망 일시 지정 주문 접수, 제작 진행 및 픽업 대기/안내 4단계 칸반 파이프라인',
    tier: 'tier2_basic',
    primaryCapability: 'pickup_orders',
  },
  'loyalty-stamps': {
    tab: 'loyalty-stamps',
    label: '전자스탬프·칭찬도장',
    description: '종이 쿠폰 분실 없는 모바일 스탬프 적립 및 목표 달성 리워드 쿠폰 관리',
    tier: 'tier2_basic',
    primaryCapability: 'loyalty_stamp',
  },
  policies: {
    tab: 'policies',
    label: '매장 사규·내규',
    description: '매장 내규·사규 등록, 개정 버전 관리 및 직원 자필 서약 관리',
    tier: 'tier1_ready',
    primaryCapability: 'workplace_policy',
  },
  handover: {
    tab: 'handover',
    label: '교대 인수인계장',
    description: '근무 교대 인수인계 루틴 체크리스트 및 다음 근무자 서약',
    tier: 'tier1_ready',
    primaryCapability: 'feedbacks',
  },
  feedbacks: {
    tab: 'feedbacks',
    label: 'VOC 및 건의함',
    description: '고객의견(VOC) 및 직원 현장 개선 건의 접수/처리',
    tier: 'tier1_ready',
    primaryCapability: 'feedbacks',
  },
  incidents: {
    tab: 'incidents',
    label: '안전사고 감사 일지',
    description: '현장 안전사고 및 특이사항 비공개 감사 기록',
    tier: 'tier1_ready',
    primaryCapability: 'feedbacks',
  },
  'trial-funnel': {
    tab: 'trial-funnel',
    label: '체험·상담 파이프라인',
    description: '무료 체험 신청부터 상담, 1회 체험 및 정규 수강권 등록까지 5단계 전환 파이프라인',
    tier: 'tier1_ready',
    primaryCapability: 'trial_funnel',
  },
  'learning-journal': {
    tab: 'learning-journal',
    label: '수업 일지·알림장',
    description: '원생별 수업 진도, 연습 과제, 칭찬 코멘트 기록 및 학부모 안심 피드',
    tier: 'tier1_ready',
    primaryCapability: 'learning_journal',
  },
  'level-assessment': {
    tab: 'level-assessment',
    label: '승급 심사·합격증',
    description: '정기 승급·승품 루브릭 채점 및 W3C 모바일 전자 합격증 발급',
    tier: 'tier1_ready',
    primaryCapability: 'level_assessment',
  },
  'space-turnaround': {
    tab: 'space-turnaround',
    label: '공간 턴어라운드',
    description: '예약 종료 후 15분 정비/청소 버퍼 확보 및 입실 준비 완료 관리',
    tier: 'tier1_ready',
    primaryCapability: 'space_turnaround',
  },
  'supply-restock': {
    tab: 'supply-restock',
    label: '소모품 안전재고·발주',
    description: '최소 안전재고 미달 품목 실시간 감지 및 공급처별 원터치 간이 발주서 생성',
    tier: 'tier1_ready',
    primaryCapability: 'supply_restock',
  },
  'makeup-lesson-pass': {
    tab: 'makeup-lesson-pass',
    label: '결석 보강 매칭',
    description: '결석 발생 시 30일 보강 티켓 발행 및 강사 잔여 공석 원클릭 스왑 배정',
    tier: 'tier1_ready',
    primaryCapability: 'makeup_lesson_pass',
  },
  'intake-assessment': {
    tab: 'intake-assessment',
    label: '사전 문진표',
    description: '첫 방문 고객 사전 건강/부상/알레르기 위험 요인 감지 및 상담용 요약 카드',
    tier: 'tier1_ready',
    primaryCapability: 'intake_assessment',
  },
  'daily-care-report': {
    tab: 'daily-care-report',
    label: '일일 안심 알림장',
    description: '식사·배변·수면·투약 안심 케어 기록 및 비용 0원 W3C SVG 모바일 알림장 발행',
    tier: 'tier1_ready',
    primaryCapability: 'daily_care_report',
  },
  'substitute-dispatch': {
    tab: 'substitute-dispatch',
    label: '강사 대강 긴급호출',
    description: '결강 시 대체 강사 긴급 공고, 지원 접수, 원장 원클릭 승인 및 단톡방 서식 조립',
    tier: 'tier1_ready',
    primaryCapability: 'substitute_dispatch',
  },
  'entry-pass-ticket': {
    tab: 'entry-pass-ticket',
    label: '일일 모바일 입장권',
    description: '키즈카페·공간대여 1회성 방문객 대상 W3C SVG QR 티켓 발권 및 현장 중복 검표 방어',
    tier: 'tier1_ready',
    primaryCapability: 'entry_pass_ticket',
  },
  'event-contest-hub': {
    tab: 'event-contest-hub',
    label: '원내 발표회·대회',
    description: '음악 연주회·대회 참가자 등번호 채번, 무대 큐시트 조립 및 0원 W3C SVG 전자 상장',
    tier: 'tier1_ready',
    primaryCapability: 'event_contest_hub',
  },
  'facility-incident-report': {
    tab: 'facility-incident-report',
    label: '안전사고·보험대장',
    description: '원내 사고 육하원칙 기록, 보호자 신속 안내문 및 비용 0원 W3C SVG 배상책임 사고경위서',
    tier: 'tier1_ready',
    primaryCapability: 'facility_incident_report',
  },
  'nps-survey-collector': {
    tab: 'nps-survey-collector',
    label: '만족도·NPS 설문',
    description: '원생·학부모 실시간 만족도 집계, 0~10점 NPS 순추천지수 분석 및 불만 고객 즉시 케어',
    tier: 'tier1_ready',
    primaryCapability: 'nps_survey_collector',
  },
  'achievement-quest-badge': {
    tab: 'achievement-quest-badge',
    label: '성취 퀘스트·뱃지',
    description: '원생 도전 과제 부여, 진척 카운팅 및 완주 시 0원 W3C SVG 공식 디지털 메달 뱃지 수여',
    tier: 'tier1_ready',
    primaryCapability: 'achievement_quest_badge',
  },
  'parking-validator': {
    tab: 'parking-validator',
    label: '무료주차 등록·정산',
    description: '고객 차량 번호 등록, 무료 주차 할인권 즉시 차감 및 0원 W3C SVG 주차 확인증 발급',
    tier: 'tier1_ready',
    primaryCapability: 'parking_validator',
  },
  'emergency-broadcast': {
    tab: 'emergency-broadcast',
    label: '긴급휴원·재난공지',
    description: '기상특보/비상 시 긴급 휴원 공고 발령, 모바일 수신확인 실시간 집계 및 0원 SVG 공고문',
    tier: 'tier1_ready',
    primaryCapability: 'emergency_alert_broadcast',
  },
  'digital-guestbook': {
    tab: 'digital-guestbook',
    label: '전자 방명록·상담접수',
    description: '오프라인 워크인/설명회 내방객 태블릿 서명, 개인정보/마케팅 동의 및 0원 SVG 접수증',
    tier: 'tier1_ready',
    primaryCapability: 'digital_guestbook',
  },
  mbo: {
    tab: 'mbo',
    label: '목표관리(MBO)',
    description: '조직 및 개인 목표 계층화, 계획 승인 절차, 일자별 실행 피드 및 성과 다각 평가',
    tier: 'tier1_ready',
    primaryCapability: 'mbo',
  },
  'lab-projects': {
    tab: 'lab-projects',
    label: '연구과제',
    description: '연구 담당/부담당, 예산, 산출물, 1~n차 게이트 승인 — MBO와 독립된 연구과제 생명주기',
    tier: 'tier1_ready',
    primaryCapability: 'research_project',
  },
  'research-projects': {
    tab: 'research-projects',
    label: '연구과제',
    description: '연구 담당/부담당, 예산, 산출물, 1~n차 게이트 승인',
    tier: 'tier1_ready',
    primaryCapability: 'research_project',
  },
  'change-management': {
    tab: 'change-management',
    label: '4M 변경관리(ECN)',
    description: '작업자·설비·원자재·공정 사양 변경 승인 및 사전 부서 영향도 평가 대장',
    tier: 'tier1_ready',
    primaryCapability: 'change_management',
  },
  'leave-management': {
    tab: 'leave-management',
    label: '휴가·연차 관리',
    description: '시간(Hour) 단위 차감형 유연근무제 연동 휴가 신청 및 전자결재 승인 대장',
    tier: 'tier1_ready',
    primaryCapability: 'leave_management',
  },
  'electronic-lab-notebooks': {
    tab: 'electronic-lab-notebooks',
    label: '전자 연구노트',
    description: '작성자 전자서명, 제3자 목격자(Witness) 검증, 위변조 방지 해시 체이닝',
    tier: 'tier1_ready',
    primaryCapability: 'electronic_lab_notebook',
  },
  'vehicle-mileage-logs': {
    tab: 'vehicle-mileage-logs',
    label: '차량 운행일지',
    description: '업무용 차량 주행거리, 주유비, 하이패스 통행료 정산 및 운행일지 대장',
    tier: 'tier1_ready',
    primaryCapability: 'vehicle_mileage_log',
  },
  capabilities: {
    tab: 'capabilities',
    label: '기능 스위치보드 & 용어 사전',
    description: '매장 운영 기능 ON/OFF 및 맞춤 도메인 용어 설정',
    tier: 'tier1_ready',
    primaryCapability: 'core',
  },
  settings: {
    tab: 'settings',
    label: '워크스페이스 설정',
    description: '사업장 운영 기본 설정 및 기능 구성',
    tier: 'tier1_ready',
    primaryCapability: 'core',
  },
  account: {
    tab: 'account',
    label: '내 계정',
    description: '사용자 프로필 및 계정 정보',
    tier: 'tier1_ready',
    primaryCapability: 'core',
  },
};

export function getTabMetadata(tab: string): TabMetadataItem | undefined {
  return TAB_METADATA[tab];
}

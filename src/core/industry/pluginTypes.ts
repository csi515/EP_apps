import type { ModuleAccent } from '@/shared/components/ui/uiTone';
import type { NavTab } from '@/shared/navigation/navigationTypes';
import type { ModuleTheme } from '@/shared/components/layout/moduleTheme';
import type { IndustryOption, IndustryType } from './types';
import type { BookingIndustryAdapter } from './bookingIndustryAdapter';

export type ParentPortalNavIcon =
  | 'home' | 'check' | 'card' | 'book' | 'pill' | 'calendarClock' | 'calendar' | 'bus' | 'menu' | 'coins' | 'history';
export interface ParentPortalNavSpec {
  id: string;
  label: string;
  icon: ParentPortalNavIcon;
}
export type AttendanceRecordNoun = '등하원' | '출입' | '출결';
export type ParentBookingVariant = 'skin' | 'pilates' | 'standard';
export type LoyaltyStampTemplateId = 'RETAIL_CAFE' | 'ACADEMY_PRAISE' | 'FITNESS_BEAUTY';

export interface IndustryExpenseCategory {
  value: string;
  label: string;
}

/**
 * 공유 명단(StudentListView)이 업종 id 대신 읽는 차이.
 * 없는 필드는 기본 목록이다. 회차권·수강 형태 열을 기본값으로 두면
 * 체육관·어린이집·필라테스 목록에 피아노 열이 붙는다.
 */
export interface IndustryRosterListConfig {
  /** 없으면 `이름 · {연락처} · {연락처} 전화` */
  searchPlaceholder?: string;
  /** 없으면 '추가 필터' */
  filterButtonAriaLabel?: string;
  /** 담당·반·요일·정렬 필드 위 라벨 */
  showFilterFieldLabels?: boolean;
  /** 없으면 모듈 staff singular */
  staffFilterLabel?: string;
  /** 상태 칩·필터 버튼 최소 높이. 기본 36 */
  controlMinHeight?: 36 | 44;
  /** 고급 필터 lg 열 수를 보이는 칸에 맞춘다. 아니면 5열 고정 */
  fitAdvancedFilterGrid?: boolean;
  /** 수강 형태·회차권 열과 회차권 조회 */
  showSessionColumns?: boolean;
  /** withdrawn 칩·배지. 기본 '퇴원' */
  withdrawnLabel?: string;
  /** 필터 결과 없음 안내를 검색 힌트 문장으로 */
  filterEmptyUsesSearchHint?: boolean;
}

export type FinanceHubSegmentId =
  | 'overview'
  | 'income'
  | 'expenses'
  | 'tuition'
  | 'unpaid'
  | 'payroll';

export type FinanceHubAreaId = 'billing' | 'books';

export interface FinanceHubAreaSegment {
  value: FinanceHubSegmentId;
  label: string;
  description: string;
}

/** 수납 / 재무 관리처럼 허브를 두 영역으로 나눌 때의 한 영역 */
export interface FinanceHubAreaNav {
  id: FinanceHubAreaId;
  label: string;
  hint: string;
  entrySegment: FinanceHubSegmentId;
  menuLabel: string;
  segments: readonly FinanceHubAreaSegment[];
}

/**
 * 재무 허브 제목과 탭 구조.
 * 없으면 한 줄 세그먼트(제목 '재무'). 업종 id로 허브를 고르지 않는다.
 */
export interface IndustryFinanceHubNav {
  title: string;
  /** 분할 허브에서 finance 탭으로 들어올 때의 세그먼트 */
  financeTabSegment: FinanceHubSegmentId;
  areas: readonly FinanceHubAreaNav[];
  /** 재무 요약의 수납 연동 금액·과거 수납 동기화 */
  showLinkedBillingIncome: boolean;
}


/**
 * 출결 화면에서 라벨만으로 만들 수 없는 문구.
 * 공유 출결 코어는 업종 id로 고르지 않고 이 설정만 읽는다.
 * 없으면 예약 업종은 출입, 그 외는 출결·customerLabel·placeLabel.
 */
export interface IndustryAttendanceCopy {
  /** 기록 제목 명사. 없으면 isAppointment면 출입, 아니면 출결 */
  recordNoun?: AttendanceRecordNoun;
  manageTitle?: string;
  presentLabel?: '등원' | '출석';
  presentTimeLabel?: string;
  memoSavedToast?: string;
  memo?: {
    titleSuffix: string;
    hint: string;
    placeholder: string;
  };
  /** 키오스크·PIN 사람 명사. 없으면 customerLabel */
  personNoun?: string;
  /** PIN 비활성 안내가 호출부 고객 호칭을 쓴다. 아니면 personNoun */
  pinDisabledUsesCustomerLabel?: boolean;
  kioskRepeatHint?: string;
  kioskAdminExitBody?: string;
  /** 있으면 이 문장. contactOrCustomer가 켜지면 호출부 호칭 조합이 우선 */
  pinRevealHandoff?: string;
  /** 연락처 또는 고객 호칭. 학원형 고정 문장보다 우선 */
  pinRevealUsesContactOrCustomer?: boolean;
  /** academy면 기존 학원 PIN 빈 목록. 없으면 placeLabel 문장 */
  parentEmpty?: 'academy';
}

export interface IndustryAccent {
  /** 버튼·선택 카드 모듈 액센트 (Button accent / tone="module"). 없으면 slate */
  tone?: ModuleAccent;
  btn: string;
  btnHover: string;
  icon: string;
  hoverBg: string;
  ring: string;
}

/**
 * 업종 플러그인 메타데이터.
 * AppContent/Labels는 src/app/industry/industryModules.tsx에서 등록하고,
 * 탭·테마·출결 기본값 등은 이 매니페스트로 통일한다.
 */
// === Modular Industry Manifests ===
// Core shared fields (if any) are defined in genericManifest.ts
export * from './manifests/genericManifest';
export * from './manifests/attendanceManifest';
export * from './manifests/financeManifest';
export * from './manifests/bookingManifest';
export * from './manifests/parentManifest';

// Maintain backward compatibility by re‑exporting the original name
export type IndustryPlugin = IndustryPluginManifest;

export interface IndustryPluginManifest {
  id: IndustryType;
  option: IndustryOption;
  /** 구 industry_type 값 호환 */
  aliases?: string[];
  theme: ModuleTheme;
  accent: IndustryAccent;
  /**
   * 출결 현황 요약 카드 색.
   * 출결 capability는 업종 id를 비교하지 않고 이 값만 읽는다.
   * 없으면 indigo. 기본이 아닌 색만 지정한다 (피부 rose, 필라테스 teal, 체육관 amber).
   * 별칭은 플러그인 id가 아니므로 이 색을 받지 않는다.
   */
  attendanceSummaryMetric?: 'rose' | 'teal' | 'amber';
  attendanceDefault: boolean;
  usesClassBasedSchedule: boolean;
  customerListTab: NavTab;
  showSchoolFields: boolean;
  /** 픽업·하원 셔틀 주소 관리 UI */
  showPickupFields: boolean;
  levelLabel: string;
  /** 원생 level 선택지. 값 집합은 Industry 소유. 없으면 빈 목록 */
  levelOptions?: readonly string[];
  adminTabs: NavTab[];
  staffTabs: NavTab[];
  /**
   * 이 업종이 사용하는 hydrate/persist capability id 선언.
   * Adapter는 이 목록만 조회한다. 업종 이름을 Adapter에서 직접 분기하지 않는다.
   * 실제 구현 등록은 Industry `sync/register*Sync.ts`가 `registerIndustrySyncCapability`로 한다.
   * registry는 구현의 소유자가 아니다.
   */
  syncCapabilities?: string[];
  /** 장소 명칭 (예: '학원', '스튜디오', '체육관', '원', '샵') */
  placeLabel?: string;
  /** 사업주 호칭 (예: '원장', '대표') */
  ownerLabel?: string;
  /** 사업장 이름 입력 예시 */
  placeNamePlaceholder?: string;
  /** 고객 명칭 (예: '원생', '회원', '원아', '고객') */
  customerLabel?: string;
  /** 예약·서비스 중심 업종 여부 */
  isAppointment?: boolean;
  /**
   * 공개 랜딩에서 성인 가입을 학부모 연결보다 앞에 둘지.
   * 공개 조직 훅은 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 체육관과 예약 업종(필라테스·피부)만 true.
   * taekwondo는 gym 별칭이라 체육관 플래그를 따른다.
   * 빈 값은 플러그인을 고르기 전에 false다.
   */
  publicLandingAdultFirst?: boolean;
  /** 비용 명칭 (예: '수강료', '이용료', '보육료') */
  feeLabel?: string;
  /** 수납 계좌 입력 placeholder */
  bankAccountPlaceholder?: string;
  /** 예약금 설정 UI 표시 여부 */
  supportsDeposit?: boolean;
  /** 설정에서 교재 관리 바로가기 링크 표시 여부 */
  showsTextbooksLink?: boolean;
  /**
   * 출결 화면 문구 중 placeLabel·customerLabel·isAppointment로 만들 수 없는 부분.
   * 코어는 업종 id를 비교하지 않고 이 설정만 읽는다.
   */
  attendanceCopy?: IndustryAttendanceCopy;
  /**
   * PIN 체크인 성공 후 등록된 부가 동기화(runPinCheckInSideEffects)를 실행할지.
   * 키오스크는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 피아노·어린이집만 true. 부가 동기화 본문은 바꾸지 않는다.
   */
  runsPinCheckInSideEffects?: boolean;
  /**
   * 고객 출결 화면에서 보강(makeup) 목록을 로드·표시할지.
   * 코어는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 피아노만 true.
   */
  showsMakeupList?: boolean;
  /**
   * 학생 상세 소프트 종료 버튼을 '퇴원'으로 쓸지.
   * 명단 capability는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 없으면 '종료'. 지금은 피아노·어린이집만 true.
   * 별칭(preschool 등)은 플러그인으로 풀린 뒤에 이 값을 받는다.
   * 빈 값과 카탈로그 밖은 플러그인을 보지 않고 '종료'.
   */
  usesWithdrawalExitLabel?: boolean;
  /**
   * 학생 상세의 출결 저장이 saveAttendanceWithPass를 쓸지.
   * 공유 모달은 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 피아노만 true. 그 외는 부가 처리 후 일반 출결 저장.
   * 빈 업종은 getIndustryPlugin이 피아노 플러그인을 고르므로 그 플래그를 따른다.
   * 전용 플러그인이 없으면 generic은 definition id가 piano일 때만 true다.
   */
  savesAttendanceWithPass?: boolean;
  /**
   * 고객 포털 하단 연습실 탭을 보일지.
   * 코어는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 피아노만 true. 빈 업종은 플러그인 조회가 피아노로 떨어져 오늘과 같이 보인다.
   */
  showsPracticeRoomTab?: boolean;
  /**
   * 고객 포털에서 이 사업장의 포인트를 조회할 수 있는지.
   * 목록 버튼과 조회 서비스는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 소매(retail)만 true. 별칭은 parseIndustryType으로 풀리며 retail로 가는 별칭은 없다.
   * 빈 값은 piano 플러그인이고, piano는 false다.
   */
  showsCustomerPoints?: boolean;
  /**
   * 성인 수강생 이용 안내의 연습실 섹션을 보일지.
   * 코어는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 피아노만 true. 빈·공백 업종은 헬퍼가 숨긴다(탭용 showsPracticeRoomTab과 다름).
   */
  showsAdultPracticeGuide?: boolean;
  /**
   * 스태프 기능 안내의 연습실 예약 항목을 보일지.
   * 코어는 업종 id를 비교하지 않고 이 플래그만 본다.
   * 지금은 피아노만 true. 빈 값은 getIndustryPlugin이 피아노 플러그인으로 떨어진다.
   * 성인 수강생 이용 안내(getAdultStudentPortalGuide)와는 별개다.
   */
  showsStaffPracticeGuide?: boolean;
  /**
   * 재무 요약의 이번 달 수납 연동 수입(월회비·교재)을 포함할지.
   * 요약은 업종 id를 비교하지 않고, 호출부가 넘긴 인자로 설치된 플러그인의 이 플래그만 본다.
   * 빈 값·별칭은 피아노로 풀지 않는다. 지금은 피아노만 true.
   */
  includesLinkedBillingIncome?: boolean;
  /** 학부모 포털: 연주 영상 섹션 표시 여부 (피아노 전용 기능) */
  showsPerformanceVideos?: boolean;
  /** 학부모 포털: 연습 포도알(스탬프 보드) 표시 여부 (피아노 전용 기능) */
  showsSongStamps?: boolean;
  /** 학부모 포털: 일정(이벤트) 섹션 제목 (기본: '일정') */
  parentEventsSectionTitle?: string;
  /** 출결 기록 명사 기본값(attendanceCopy.recordNoun이 없을 때). 없으면 예약형 '출입', 그 외 '출결'. */
  attendanceRecordNounDefault?: AttendanceRecordNoun;
  /** 포털 설정(getPortalConfig)의 역할 라벨. 기본 '학부모 포털'. */
  portalRoleLabel?: string;
  /** 보호자/고객 포털 헤더 역할 라벨. 없으면 portalRoleLabel. */
  parentPortalRoleLabel?: string;
  /** 보호자/고객 포털 하단 네비 고정 표. 없으면 기능 플래그로 조립한다. */
  parentPortalNav?: readonly ParentPortalNavSpec[];
  /** 보호자/고객 포털 보조 탭. 기본 ['notices', 'more']. */
  parentPortalSecondaryTabs?: readonly string[];
  /** 보호자/고객 포털 납부 화면 제목. 없으면 fee 라벨. */
  parentPortalFeeTitle?: string;
  /** 보호자/고객 포털 예약 화면 변형. 기본 'standard'. */
  parentBookingVariant?: ParentBookingVariant;
  /** 스탬프 보드 기본 템플릿. 기본 'RETAIL_CAFE'. */
  loyaltyStampTemplate?: LoyaltyStampTemplateId;
  /**
   * 공유 명단 목록의 업종 차이.
   * 목록은 업종 id를 비교하지 않고 이 설정만 읽는다.
   */
  rosterList?: IndustryRosterListConfig;
  /** 공간/실(강의실·관리실 등) 관련 UI 설정 */
  roomConfig?: IndustryRoomConfig;
  /**
   * 이 업종의 지출 카테고리(공통 항목 포함).
   * 재무 capability는 이 훅만 호출하고 업종 id로 고르지 않는다.
   * 별칭은 getIndustryPlugin / parseIndustryType이 플러그인을 고르기 전에 푼다.
   */
  getExpenseCategories?: () => readonly IndustryExpenseCategory[];
  /**
   * 강사 정산 지출 카테고리 value.
   * 재무 capability는 이 훅만 호출하고 업종 id로 고르지 않는다.
   * 없으면 기본값 salary.
   * 적용 대상은 플러그인 id와 이 매니페스트의 aliases뿐이다.
   * 카탈로그에만 있는 별칭(preschool 등)은 기존 기본값을 유지한다.
   */
  getPayrollExpenseCategory?: () => string;
  /**
   * 재무 허브 제목·영역 탭.
   * 이 업종만 설정한다. 없으면 공통 한 줄 허브.
   */
  financeHubNav?: IndustryFinanceHubNav;
  /**
   * 예약·서비스 화면의 업종별 규칙.
   * 공유 booking UI는 이 훅만 호출하고 업종 id로 고르지 않는다.
   * 없으면 필라테스 분류나 피부 배정·시간변경·알림 흐름을 적용하지 않는다.
   */
  bookingAdapter?: BookingIndustryAdapter;
}

export type IndustryRoomKind = 'classroom' | 'practice' | 'treatment';

export interface IndustryRoomConfig {
  sectionTitle: string;
  sectionDescription: string;
  defaultPrefix: string;
  defaultKind: IndustryRoomKind;
  placeholder: string;
  allowedKinds: readonly IndustryRoomKind[];
}


const OWNER_FINANCE_TABS: NavTab[] = ['finance', 'income', 'expenses', 'payroll'];

/** 반·시간표·출결·고객 중심 코어 메뉴 (체육관·어린이집 등) — 수납·재무는 허브 딥링크 유지 */
export const CLASS_BASED_CORE_ADMIN_TABS: NavTab[] = [
  'dashboard',
  'students',
  'parents',
  'enrollment-requests',
  'classes',
  'timetable',
  'attendance',
  'notices',
  'tuition',
  'unpaid',
  'teachers',
  'calendar',
  'settings',
];

export const CLASS_BASED_CORE_STAFF_TABS: NavTab[] = [
  'dashboard',
  'students',
  'classes',
  'timetable',
  'attendance',
  'notices',
];

/** 탭 목록에 안내장(notices) 포함 */
export function withNoticesTabs(tabs: NavTab[]): NavTab[] {
  if (tabs.includes('notices')) return tabs;
  return [...tabs, 'notices'];
}

export function withOwnerFinanceTabs(tabs: NavTab[]): NavTab[] {
  const merged = [...tabs];
  for (const tab of OWNER_FINANCE_TABS) {
    if (!merged.includes(tab)) merged.push(tab);
  }
  return merged;
}

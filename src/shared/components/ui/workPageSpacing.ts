/**
 * 업무 화면 공통 여백 토큰 (데스크탑 우선).
 * WorkPageFrame · Layout · 셸이 동일 값을 쓰도록 한곳에서만 정의한다.
 * 좁은 폭은 축소만 하고, 모바일 전용 패딩 체계를 두지 않는다.
 */
export const WORK_PAGE_GUTTER_CLASS =
  'px-4 pt-5 pb-8 sm:px-5 lg:px-6 lg:pt-6 lg:pb-10';

/** 섹션 간 세로 리듬 */
export const WORK_PAGE_STACK_CLASS = 'space-y-6';

/** Layout(비모듈 크롬)용 — 거터와 동일 계열 */
export const WORK_LAYOUT_PAD_CLASS = WORK_PAGE_GUTTER_CLASS;

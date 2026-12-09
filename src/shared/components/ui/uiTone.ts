/**
 * 의미 색 톤(src/index.css `@theme inline` 토큰)별 정적 클래스.
 * Tailwind 스캔을 위해 클래스 문자열을 조합하지 않고 그대로 적는다.
 */
/**
 * `module` = 모듈 액센트 색. CSS 변수(--ep-module-*)를 따른다 — ModuleAppShell 의 `data-accent`(모듈 테마) 또는
 * 컴포넌트 `accent` prop / `accentScope()` 로 정한다. 지정이 없으면 brand(indigo)와 같다. src/index.css 참고.
 */
export type UiTone = 'brand' | 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'module';

export const UI_TONES: UiTone[] = ['brand', 'neutral', 'success', 'warning', 'danger', 'info', 'module'];

/** 모듈 액센트로 쓸 수 있는 팔레트 이름 (src/index.css `[data-accent=…]` 와 같아야 한다) */
export type ModuleAccent =
  | 'indigo'
  | 'teal'
  | 'cyan'
  | 'emerald'
  | 'orange'
  | 'sky'
  | 'rose'
  | 'amber'
  | 'violet'
  | 'slate';

export const MODULE_ACCENTS: ModuleAccent[] = ['indigo', 'teal', 'cyan', 'emerald', 'orange', 'sky', 'rose', 'amber', 'violet', 'slate'];

/** 컨테이너에 펼쳐 넣으면 안쪽 `tone="module"` 컨트롤이 그 액센트를 쓴다: `<div {...accentScope('teal')}>` */
export function accentScope(accent: ModuleAccent | undefined): { 'data-accent'?: ModuleAccent } {
  return accent ? { 'data-accent': accent } : {};
}

/** `accent` 가 있으면 tone 기본값을 module 로 */
export function resolveTone(tone: UiTone | undefined, accent: ModuleAccent | undefined, fallback?: UiTone): UiTone | undefined {
  return tone ?? (accent ? 'module' : fallback);
}

/** 연한 배경(soft/tinted) 버튼 */
export const SOFT_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'bg-brand-50 text-brand-700 hover:bg-brand-100 active:bg-brand-200 focus-visible:ring-brand-500',
  neutral: 'bg-slate-100 text-slate-700 hover:bg-slate-200 active:bg-slate-300 focus-visible:ring-slate-400',
  success: 'bg-success-50 text-success-700 hover:bg-success-100 active:bg-success-200 focus-visible:ring-success-500',
  warning: 'bg-warning-50 text-warning-800 hover:bg-warning-100 active:bg-warning-200 focus-visible:ring-warning-500',
  danger: 'bg-danger-50 text-danger-700 hover:bg-danger-100 active:bg-danger-200 focus-visible:ring-danger-500',
  info: 'bg-info-50 text-info-700 hover:bg-info-100 active:bg-info-200 focus-visible:ring-info-500',
  module: 'bg-module-50 text-module-700 hover:bg-module-100 active:bg-module-200 focus-visible:ring-module-500',
};

/** 색 테두리(outline) 버튼 — tone 미지정 outline 은 기존 slate outline 그대로 */
export const OUTLINE_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50 hover:border-brand-300 active:bg-brand-100 shadow-2xs focus-visible:ring-brand-500',
  neutral: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 active:bg-slate-100 shadow-2xs focus-visible:ring-brand-500',
  success: 'border border-success-200 bg-white text-success-700 hover:bg-success-50 hover:border-success-300 active:bg-success-100 shadow-2xs focus-visible:ring-success-500',
  warning: 'border border-warning-200 bg-white text-warning-800 hover:bg-warning-50 hover:border-warning-300 active:bg-warning-100 shadow-2xs focus-visible:ring-warning-500',
  danger: 'border border-danger-200 bg-white text-danger-700 hover:bg-danger-50 hover:border-danger-300 active:bg-danger-100 shadow-2xs focus-visible:ring-danger-500',
  info: 'border border-info-200 bg-white text-info-700 hover:bg-info-50 hover:border-info-300 active:bg-info-100 shadow-2xs focus-visible:ring-info-500',
  module: 'border border-module-200 bg-white text-module-700 hover:bg-module-50 hover:border-module-300 active:bg-module-100 shadow-2xs focus-visible:ring-module-500',
};

/** ghost + tone — 평소엔 회색, 호버 때 의미 색 (예: 행 안 삭제 아이콘). neutral 은 기본 ghost 와 같은 계열 */
export const GHOST_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'text-slate-500 hover:text-brand-700 hover:bg-brand-50 active:bg-brand-100 focus-visible:ring-brand-500',
  neutral: 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200 focus-visible:ring-slate-400',
  success: 'text-slate-500 hover:text-success-700 hover:bg-success-50 active:bg-success-100 focus-visible:ring-success-500',
  warning: 'text-slate-500 hover:text-warning-800 hover:bg-warning-50 active:bg-warning-100 focus-visible:ring-warning-500',
  danger: 'text-slate-400 hover:text-danger-600 hover:bg-danger-50 active:bg-danger-100 focus-visible:ring-danger-500',
  info: 'text-slate-500 hover:text-info-700 hover:bg-info-50 active:bg-info-100 focus-visible:ring-info-500',
  module: 'text-slate-500 hover:text-module-700 hover:bg-module-50 active:bg-module-100 focus-visible:ring-module-500',
};

/** 진한 단색(solid) 버튼 — neutral 은 slate-900 (다크 CTA) */
export const SOLID_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-xs focus-visible:ring-brand-600',
  neutral: 'bg-slate-900 hover:bg-slate-800 active:bg-slate-700 text-white shadow-xs focus-visible:ring-slate-500',
  success: 'bg-success-600 hover:bg-success-700 active:bg-success-800 text-white shadow-xs focus-visible:ring-success-600',
  warning: 'bg-warning-600 hover:bg-warning-700 active:bg-warning-800 text-white shadow-xs focus-visible:ring-warning-600',
  danger: 'bg-danger-600 hover:bg-danger-700 active:bg-danger-800 text-white shadow-xs focus-visible:ring-danger-600',
  info: 'bg-info-600 hover:bg-info-700 active:bg-info-800 text-white shadow-xs focus-visible:ring-info-600',
  module: 'bg-module-600 hover:bg-module-700 active:bg-module-800 text-white shadow-xs focus-visible:ring-module-600',
};

/** 텍스트 링크형(link) 버튼 — 배경 없음 */
export const LINK_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'text-brand-600 hover:text-brand-800 hover:underline focus-visible:ring-brand-500',
  neutral: 'text-slate-500 hover:text-slate-800 hover:underline focus-visible:ring-slate-400',
  success: 'text-success-700 hover:text-success-800 hover:underline focus-visible:ring-success-500',
  warning: 'text-warning-800 hover:text-warning-900 hover:underline focus-visible:ring-warning-500',
  danger: 'text-danger-600 hover:text-danger-800 hover:underline focus-visible:ring-danger-500',
  info: 'text-info-600 hover:text-info-800 hover:underline focus-visible:ring-info-500',
  module: 'text-module-600 hover:text-module-800 hover:underline focus-visible:ring-module-500',
};

/** 선택된 토글/칩 */
export const SELECTED_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'bg-brand-600 text-white shadow-xs',
  neutral: 'bg-slate-900 text-white shadow-xs',
  success: 'bg-success-600 text-white shadow-xs',
  warning: 'bg-warning-500 text-white shadow-xs',
  danger: 'bg-danger-600 text-white shadow-xs',
  info: 'bg-info-600 text-white shadow-xs',
  module: 'bg-module-600 text-white shadow-xs',
};

/** 회색 트랙 위 흰 알약(pill) 토글의 선택 상태 */
export const PILL_SELECTED_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'bg-white text-brand-700 shadow-2xs',
  neutral: 'bg-white text-slate-900 shadow-2xs',
  success: 'bg-white text-success-700 shadow-2xs',
  warning: 'bg-white text-warning-800 shadow-2xs',
  danger: 'bg-white text-danger-700 shadow-2xs',
  info: 'bg-white text-info-700 shadow-2xs',
  module: 'bg-white text-module-700 shadow-2xs',
};

/** 밑줄 탭(underline)의 선택 상태 */
export const UNDERLINE_SELECTED_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'text-brand-600 border-brand-600',
  neutral: 'text-slate-900 border-slate-900',
  success: 'text-success-700 border-success-600',
  warning: 'text-warning-800 border-warning-500',
  danger: 'text-danger-700 border-danger-600',
  info: 'text-info-600 border-info-600',
  module: 'text-module-600 border-module-600',
};

/** 선택 카드(SelectableCard card) 의 연한 선택 상태 */
export const CARD_SELECTED_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'border-brand-500 bg-brand-50/70 text-brand-950 shadow-2xs',
  neutral: 'border-slate-800 bg-slate-50 text-slate-900 shadow-2xs',
  success: 'border-success-400 bg-success-50/70 text-success-950 shadow-2xs',
  warning: 'border-warning-400 bg-warning-50/70 text-warning-950 shadow-2xs',
  danger: 'border-danger-400 bg-danger-50/70 text-danger-950 shadow-2xs',
  info: 'border-info-400 bg-info-50/70 text-info-950 shadow-2xs',
  module: 'border-module-500 bg-module-50/70 text-module-950 shadow-2xs',
};

/** 목록 행(SelectableCard row) 의 연한 선택 상태 */
export const ROW_SELECTED_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'bg-brand-50 text-brand-700 font-bold',
  neutral: 'bg-slate-100 text-slate-900 font-bold',
  success: 'bg-success-50 text-success-700 font-bold',
  warning: 'bg-warning-50 text-warning-800 font-bold',
  danger: 'bg-danger-50 text-danger-700 font-bold',
  info: 'bg-info-50 text-info-700 font-bold',
  module: 'bg-module-50 text-module-700 font-bold',
};

/** 포커스 링 */
export const FOCUS_RING_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'focus-visible:ring-brand-500',
  neutral: 'focus-visible:ring-slate-400',
  success: 'focus-visible:ring-success-500',
  warning: 'focus-visible:ring-warning-500',
  danger: 'focus-visible:ring-danger-500',
  info: 'focus-visible:ring-info-500',
  module: 'focus-visible:ring-module-500',
};

/** 칩/배지 톤 (Badge 와 같은 계열) */
export const CHIP_TONE_CLASSES: Record<UiTone, string> = {
  brand: 'bg-brand-50 text-brand-700 border-brand-100',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-success-50 text-success-700 border-success-100',
  warning: 'bg-warning-50 text-warning-800 border-warning-100',
  danger: 'bg-danger-50 text-danger-700 border-danger-100',
  info: 'bg-info-50 text-info-700 border-info-100',
  module: 'bg-module-50 text-module-700 border-module-100',
};

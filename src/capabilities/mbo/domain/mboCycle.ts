/**
 * MBO 목표 잠금·연말 평가 창 판정. 급여·승진과 연결하지 않는다.
 * 잠금 판정 SoT는 DB `core.mbo_goals_locked_on` / `core.mbo_goals_locked_now` (056)이며,
 * 화면은 `core.mbo_viewer_context`로 서버 판정을 읽는다. 아래 `areGoalsLocked`는 같은 규칙의 오프라인 사본이다.
 */

export type MboCycleSettings = {
  goalLockEnabled: boolean;
  goalLockMonth: number;
  goalLockDay: number;
  reviewStartMonth: number;
  reviewStartDay: number;
  reviewEndMonth: number;
  reviewEndDay: number;
  /** "목표 잠금" 즉시 적용 연도. 이 연도에는 잠금일과 무관하게 잠금 (G6). 해제 시 null. */
  goalLockForcedYear: number | null;
};

export const DEFAULT_MBO_CYCLE: MboCycleSettings = {
  goalLockEnabled: true,
  goalLockMonth: 1,
  goalLockDay: 31,
  reviewStartMonth: 12,
  reviewStartDay: 1,
  reviewEndMonth: 12,
  reviewEndDay: 31,
  goalLockForcedYear: null,
};

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function calendarDate(year: number, month: number, day: number): Date {
  const clamped = Math.min(Math.max(1, day), daysInMonth(year, month));
  return new Date(year, month - 1, clamped);
}

function sameDayCompare(a: Date, b: Date): number {
  const ax = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const bx = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return ax === bx ? 0 : ax < bx ? -1 : 1;
}

/**
 * 잠금이 켜져 있고 (즉시 잠금 연도가 기준 연도이거나 기준일이 올해 잠금일보다 이후)이면 true.
 * DB `core.mbo_goals_locked_on`과 같은 규칙.
 */
export function areGoalsLocked(settings: MboCycleSettings, onDate: Date): boolean {
  if (!settings.goalLockEnabled) return false;
  if (settings.goalLockForcedYear != null && settings.goalLockForcedYear === onDate.getFullYear()) {
    return true;
  }
  const lock = calendarDate(onDate.getFullYear(), settings.goalLockMonth, settings.goalLockDay);
  return sameDayCompare(onDate, lock) > 0;
}

/**
 * 즉시 잠금 — 누른 날짜와 관계없이(1월 1일 포함) 지금부터 올해 말까지 잠금 (규칙 12, G6).
 * 잠금일(월/일) 설정은 바꾸지 않는다. 다음 해에는 잠금일 규칙으로 돌아간다.
 */
export function withGoalsForceLocked(
  settings: MboCycleSettings,
  onDate = new Date(),
): MboCycleSettings {
  return {
    ...settings,
    goalLockEnabled: true,
    goalLockForcedYear: onDate.getFullYear(),
  };
}

/** 즉시 잠금 해제 — 마감 사용 끔 */
export function withGoalsUnlocked(settings: MboCycleSettings): MboCycleSettings {
  return { ...settings, goalLockEnabled: false, goalLockForcedYear: null };
}

/** 같은 연도 시작·종료 월일 사이(포함)이면 true. */
export function isReviewWindowOpen(settings: MboCycleSettings, onDate: Date): boolean {
  const y = onDate.getFullYear();
  const start = calendarDate(y, settings.reviewStartMonth, settings.reviewStartDay);
  const end = calendarDate(y, settings.reviewEndMonth, settings.reviewEndDay);
  return sameDayCompare(onDate, start) >= 0 && sameDayCompare(onDate, end) <= 0;
}

export function normalizeCycleSettings(input: Partial<MboCycleSettings> | null | undefined): MboCycleSettings {
  return {
    goalLockEnabled: input?.goalLockEnabled ?? DEFAULT_MBO_CYCLE.goalLockEnabled,
    goalLockMonth: input?.goalLockMonth ?? DEFAULT_MBO_CYCLE.goalLockMonth,
    goalLockDay: input?.goalLockDay ?? DEFAULT_MBO_CYCLE.goalLockDay,
    reviewStartMonth: input?.reviewStartMonth ?? DEFAULT_MBO_CYCLE.reviewStartMonth,
    reviewStartDay: input?.reviewStartDay ?? DEFAULT_MBO_CYCLE.reviewStartDay,
    reviewEndMonth: input?.reviewEndMonth ?? DEFAULT_MBO_CYCLE.reviewEndMonth,
    reviewEndDay: input?.reviewEndDay ?? DEFAULT_MBO_CYCLE.reviewEndDay,
    goalLockForcedYear: input?.goalLockForcedYear ?? null,
  };
}

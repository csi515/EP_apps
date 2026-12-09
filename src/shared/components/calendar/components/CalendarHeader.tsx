import type { FC } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import type { CalendarEngineMode, CalendarViewMode } from '../types';
import { getWeekDaysForDate } from '../utils/calendarMath';
import { IconButton } from '@/shared/components/ui/IconButton';
import { ToggleButton } from '@/shared/components/ui/ToggleButton';
import { Button } from '@/shared/components/ui/Button';
import { ButtonGroup } from '@/shared/components/ui/ButtonGroup';

export interface CalendarHeaderProps {
  mode: CalendarEngineMode;
  currentDate: Date;
  currentView: CalendarViewMode;
  availableViews: CalendarViewMode[];
  onViewChange: (view: CalendarViewMode) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
}

const VIEW_LABELS: Record<CalendarViewMode, string> = {
  month: '월간',
  week: '주간',
  day: '일간',
  timeline: '타임라인(자원별)',
};

export const CalendarHeader: FC<CalendarHeaderProps> = ({
  mode,
  currentDate,
  currentView,
  availableViews,
  onViewChange,
  onPrev,
  onNext,
  onToday,
}) => {
  const isTimetable = mode === 'recurring_timetable';

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1;
  const day = currentDate.getDate();

  let titleLabel = `${year}년 ${month}월`;
  if (!isTimetable) {
    if (currentView === 'day' || currentView === 'timeline') {
      const dayOfWeekKo = ['일', '월', '화', '수', '목', '금', '토'][currentDate.getDay()];
      titleLabel = `${year}년 ${month}월 ${day}일 (${dayOfWeekKo})`;
    } else if (currentView === 'week') {
      const week = getWeekDaysForDate(currentDate);
      const start = week[0];
      const end = week[6];
      titleLabel = `${start.date.slice(5).replace('-', '.')} ~ ${end.date.slice(5).replace('-', '.')}`;
    }
  } else {
    titleLabel = '주간 정규 시간표';
  }

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
      {/* 날짜 제목 및 네비게이션 */}
      <div className="flex items-center gap-2">
        {!isTimetable && (
          <ButtonGroup aria-label="날짜 이동">
            <IconButton
              type="button"
              onClick={onPrev}
              size="sm" icon={<ChevronLeft className="w-4 h-4" />}
              aria-label="이전" />
            <Button
              type="button"
              onClick={onToday}
              variant="ghost" size="sm"
            >
              오늘
            </Button>
            <IconButton
              type="button"
              onClick={onNext}
              size="sm" icon={<ChevronRight className="w-4 h-4" />}
              aria-label="다음" />
          </ButtonGroup>
        )}

        <div className="flex items-center gap-2">
          {isTimetable && <CalendarIcon className="w-5 h-5 text-indigo-600" />}
          <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            {titleLabel}
          </h3>
        </div>
      </div>

      {/* 뷰 스위처 (월/주/일) */}
      {availableViews.length > 1 && (
        <div className="inline-flex self-start sm:self-auto bg-slate-100 p-1 rounded-xl shadow-2xs">
          {availableViews.map((v) => {
            const isActive = currentView === v;
            return (
              <ToggleButton
                key={v}
                type="button"
                onClick={() => onViewChange(v)}
                selected={isActive} appearance="pill" size="sm"
              >
                {VIEW_LABELS[v]}
              </ToggleButton>
            );
          })}
        </div>
      )}
    </div>
  );
};

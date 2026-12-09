import type { ModuleAccent } from '@/shared/components/ui/uiTone';
﻿import type { ReactNode } from 'react';
import type { Student } from '@/types';
import { Card } from '@/shared/components/ui/Card';
import { PageHeader, SummaryMetricCard, EmptyState } from '@/shared/components';
import { SelectableCard } from '@/shared/components/ui/SelectableCard';
import { Button } from '@/shared/components/ui/Button';
import { formatKoreanDateLocal } from '@/shared/utils/localDate';
import { CheckSquare, UserPlus, Users } from 'lucide-react';

export interface DashboardMetricCard {
  label: string;
  value: string;
  variant?: 'default' | 'indigo' | 'emerald' | 'amber' | 'teal';
  onClick?: () => void;
}

interface IndustryDashboardShellProps {
  icon: ReactNode;
  iconClassName: string;
  title: string;
  description: string;
  today: string;
  metrics: DashboardMetricCard[];
  metricsGridClassName?: string;
  students: Student[];
  checkedInToday: number;
  customerSingular: string;
  customerAddLabel: string;
  recentSectionTitle: string;
  recentEmptyDescription: string;
  attendanceCheckedInLabel: string;
  attendanceCheckInShortLabel?: string;
  attendanceActiveLabel: string;
  attendanceButtonLabel?: string;
  attendanceActions?: ReactNode;
  recentJoinDatePrefix?: string;
  accentClassName: string;
  /** 버튼·학생 카드 모듈 액센트 */
  accent?: ModuleAccent;
  onOpenStudents: () => void;
  onSelectStudent: (studentId: string) => void;
  onOpenAttendance: () => void;
  extraPanels?: ReactNode;
}

export function IndustryDashboardShell({
  icon,
  iconClassName,
  title,
  description,
  today,
  metrics,
  metricsGridClassName = 'grid grid-cols-2 sm:grid-cols-4 gap-2.5',
  students,
  checkedInToday,
  customerSingular,
  customerAddLabel,
  recentSectionTitle,
  recentEmptyDescription,
  attendanceCheckedInLabel,
  attendanceButtonLabel,
  attendanceActions,
  recentJoinDatePrefix = '등록',
  accentClassName,
  accent = 'slate',
  onOpenStudents,
  onSelectStudent,
  onOpenAttendance,
  extraPanels,
}: IndustryDashboardShellProps) {
  const recentStudents = [...students]
    .sort((a, b) => b.joinDate.localeCompare(a.joinDate))
    .slice(0, 6);

  return (
    <div className="space-y-4 pb-4" data-testid="director-home">
      <PageHeader
        density="compact"
        icon={icon}
        iconClassName={iconClassName}
        title={title}
        description={`${formatKoreanDateLocal(today)} · ${description}`}
      />

      <div className={metricsGridClassName}>
        {metrics.map((metric) => (
          <SummaryMetricCard
            key={metric.label}
            label={metric.label}
            value={metric.value}
            variant={metric.variant}
            onClick={metric.onClick}
          />
        ))}
      </div>

      {extraPanels}

      <Card className="p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
            <Users className={`w-4 h-4 ${accentClassName}`} />
            {recentSectionTitle}
          </h3>
          <Button
            type="button"
            onClick={onOpenStudents}
            variant="link" accent={accent} size="sm" className="min-h-[44px]"
          >
            전체 보기
          </Button>
        </div>
        {students.length === 0 ? (
          <EmptyState
            icon={<Users className="w-8 h-8" />}
            title={`등록된 ${customerSingular}이 없습니다`}
            description={recentEmptyDescription}
            action={
              <Button
                type="button"
                onClick={onOpenStudents}
                variant="solid" accent={accent}
              >
                <UserPlus className="w-4 h-4" />
                {customerAddLabel}
              </Button>
            }
            className="p-4 border-0 shadow-none bg-slate-50/50 rounded-xl"
          />
        ) : (
          <div className="space-y-1.5">
            {recentStudents.map((student) => (
              <SelectableCard
                key={student.id}
                type="button"
                onClick={() => onSelectStudent(student.id)}
                accent={accent} padding="sm"
              >
                <p className="font-bold text-slate-900 text-sm">{student.name}</p>
                <p className="text-[11px] text-slate-500">
                  {student.level} · {recentJoinDatePrefix} {student.joinDate.slice(0, 10)}
                </p>
              </SelectableCard>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-slate-500 font-medium flex items-center gap-1.5 mr-auto">
          <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
          {attendanceCheckedInLabel} {checkedInToday}명 · 재적 {students.length}명
        </p>
        {attendanceActions ?? (
          <Button
            type="button"
            onClick={onOpenAttendance}
            variant="outline" accent={accent} size="sm" className="min-h-[44px]"
          >
            {attendanceButtonLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

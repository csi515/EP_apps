import type { MemberRole } from '@/lib/supabase';
import type { IndustryType } from '@/core/industry/types';
import { getTerminologyDictionary } from '@/core/terminology/dictionaries';

export function switchErrorMessage(error: unknown): string {
  if (error instanceof TypeError) {
    return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  }
  const raw = error instanceof Error ? error.message : '';
  if (/failed to fetch|network|offline|load failed/i.test(raw)) {
    return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  }
  return raw || '사업장/역할 전환에 실패했습니다.';
}

export function roleSectionLabel(
  role: MemberRole,
  industry?: IndustryType | string | null
): string {
  // 059: owner·director 는 직원과 같다 — 관리 섹션은 admin·manager 만
  if (role === 'admin' || role === 'manager') return '사업장 관리';
  if (role === 'staff' || role === 'instructor' || role === 'owner' || (role as string) === 'director') {
    if (industry) {
      const dict = getTerminologyDictionary(industry);
      return `${dict.staff?.singular || '직원'} 활동`;
    }
    return '직원 활동';
  }
  if (role === 'member' || role === 'customer') return '멤버';
  if (role === 'parent' || role === 'guardian') return '보호자';
  return '역할';
}

export function isManagerLikeRole(role: MemberRole): boolean {
  return role === 'admin' || role === 'manager';
}

export function isStaffLikeRole(role: MemberRole): boolean {
  return role === 'staff' || role === 'instructor';
}

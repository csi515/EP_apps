/**
 * 조직 멤버 system role(member.role) 화면 표기.
 * 영문 키는 저장·비교용이며 UI에는 한글만 노출한다.
 */

export const SYSTEM_ROLE_LABELS_KO: Record<string, string> = {
  owner: '대표이사',
  admin: '시스템 관리자',
  director: '이사(전권)',
  super_admin: '최고 관리자',
  manager: '운영 매니저',
  staff: '일반 직원',
};

export function formatSystemRoleLabel(role: string | null | undefined): string {
  const key = (role ?? '').trim().toLowerCase();
  if (!key) return SYSTEM_ROLE_LABELS_KO.staff;
  return SYSTEM_ROLE_LABELS_KO[key] ?? SYSTEM_ROLE_LABELS_KO.staff;
}

/** 로그인 아이디 규칙: 영문·숫자·. _ - , 2자 이상 (이메일/@ 불필요) */
export const LOGIN_ID_PATTERN = /^[a-z0-9._-]{2,64}$/i;

export function normalizeLoginIdInput(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidLoginId(raw: string): boolean {
  return LOGIN_ID_PATTERN.test(normalizeLoginIdInput(raw));
}

export function buildCredentialHandoffText(input: {
  loginId: string;
  password: string;
  appName?: string;
  includeMustChange?: boolean;
}): string {
  const lines = [
    `아이디: ${input.loginId}`,
    `초기 비밀번호: ${input.password}`,
  ];
  if (input.appName) {
    lines.push(`접속: ${input.appName}`);
  }
  if (input.includeMustChange !== false) {
    lines.push('※ 다음 로그인 시 비밀번호를 변경해야 합니다.');
  }
  return lines.join('\n');
}

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, Briefcase, KeyRound, MoreHorizontal, Shield, UserX } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import type { DynamicMemberRow } from '@/core/organizations/services/dynamicRoleService';

type Props = {
  member: DynamicMemberRow;
  canManage: boolean;
  /** members:manage(관리자 포함) — 비밀번호 재설정 서버 게이트와 동일 */
  canManageMembers: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onAssign: () => void;
  onSetPosition: () => void;
  onOpenAppAccess: () => void;
  onPasswordReset: () => void;
  onRevoke: () => void;
  assignLabel: string;
  positionLabel: string;
  appPermLabel: string;
  revokeLabel: string;
  passwordResetLabel: string;
  moreActionsLabel: string;
};

type MenuCoords = { top: number; left: number; openUp: boolean };

/**
 * 임직원 목록 행 액션: 단일 ⋯ 메뉴(직급·앱·비밀번호·회수).
 * 메뉴는 테이블 overflow에 잘리지 않도록 fixed 포털로 렌더한다.
 */
export function MemberListRowActions({
  member,
  canManage,
  canManageMembers,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onAssign,
  onSetPosition,
  onOpenAppAccess,
  onPasswordReset,
  onRevoke,
  assignLabel,
  positionLabel,
  appPermLabel,
  revokeLabel,
  passwordResetLabel,
  moreActionsLabel,
}: Props): React.JSX.Element {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const hasRole = Boolean(member.organization_role_id);
  // 직급·앱 권한(roles:assign)과 비밀번호 재설정(members:manage)은 위임이 따로 — 가진 항목만 보인다
  const showAssign = canManage;
  const showPosition = canManage;
  const showAppAccess = canManage;
  const showPasswordReset = canManageMembers;
  const showRevoke = hasRole && canManage;

  useEffect(() => {
    if (!menuOpen) {
      setCoords(null);
      return;
    }
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const menuWidth = 196;
      const estimatedHeight = 240;
      const openUp = rect.bottom + estimatedHeight > window.innerHeight - 8;
      const left = Math.min(
        Math.max(8, rect.right - menuWidth),
        window.innerWidth - menuWidth - 8,
      );
      setCoords({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left,
        openUp,
      });
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onCloseMenu();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseMenu();
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, onCloseMenu]);

  return (
    <div className="inline-flex items-center justify-end">
      <Button
        ref={triggerRef}
        type="button"
        size="icon-sm"
        variant="outline"
        className="shrink-0"
        aria-label={moreActionsLabel}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        onClick={onToggleMenu}
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>
      {menuOpen && coords
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              className="fixed z-[80] min-w-[12rem] rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
              style={{
                top: coords.openUp ? undefined : coords.top,
                bottom: coords.openUp
                  ? `${window.innerHeight - coords.top}px`
                  : undefined,
                left: coords.left,
              }}
            >
              {showAssign ? (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                onClick={() => {
                  onCloseMenu();
                  onAssign();
                }}
              >
                <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                {assignLabel}
              </button>
              ) : null}
              {showPosition ? (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                data-testid="member-set-position"
                onClick={() => {
                  onCloseMenu();
                  onSetPosition();
                }}
              >
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                {positionLabel}
              </button>
              ) : null}
              {showAppAccess ? (
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    onCloseMenu();
                    onOpenAppAccess();
                  }}
                >
                  <Shield className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  {appPermLabel}
                </button>
              ) : null}
              {showPasswordReset ? (
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  data-testid="member-password-reset-open"
                  onClick={() => {
                    onCloseMenu();
                    onPasswordReset();
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  {passwordResetLabel}
                </button>
              ) : null}
              {showRevoke ? (
                <>
                  <div className="my-1 border-t border-slate-100" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    onClick={() => {
                      onCloseMenu();
                      onRevoke();
                    }}
                  >
                    <UserX className="h-3.5 w-3.5 shrink-0" />
                    {revokeLabel}
                  </button>
                </>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

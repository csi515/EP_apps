import React, { type ReactNode, useCallback, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import {
  focusInitialElement,
  isTopOverlayLayer,
  popOverlayLayer,
  pushOverlayLayer,
  trapTabKey,
} from './modalFocus';

export type DrawerSide = 'right' | 'bottom';
export type DrawerWidth = 'sm' | 'md' | 'lg' | 'xl';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** 접근성 이름. 시각 헤더를 직접 그릴 땐 `header`로 대체하고 title은 aria용으로만 쓴다. */
  title: string;
  description?: string;
  /** 기본 헤더(제목+설명) 대신 그릴 커스텀 헤더 내용. 닫기 버튼은 항상 우측에 붙는다. */
  header?: ReactNode;
  headerActions?: ReactNode;
  /** right: 데스크탑 사이드 시트(기본). bottom: 바텀 시트. */
  side?: DrawerSide;
  /** side="right"일 때 시트 폭 */
  width?: DrawerWidth;
  footer?: ReactNode;
  /** 본문 패딩을 직접 관리할 때 false */
  padded?: boolean;
  children: ReactNode;
  closeLabel?: string;
  'data-testid'?: string;
}

const WIDTH_CLASS: Record<DrawerWidth, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
};

/**
 * 공용 사이드/바텀 시트. 커스텀 `fixed inset-0` 드로어 대신 사용한다.
 * Modal과 같은 레이어 카운터를 공유해 ConfirmDialog 등 중첩 오버레이와 Escape/Tab 트랩이 충돌하지 않는다.
 */
export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  description,
  header,
  headerActions,
  side = 'right',
  width = 'md',
  footer,
  padded = true,
  children,
  closeLabel = '닫기',
  'data-testid': testId,
}) => {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const requestClose = useCallback(() => onCloseRef.current(), []);

  useEffect(() => {
    if (!isOpen) return;
    const layer = pushOverlayLayer();
    const active = document.activeElement;
    triggerRef.current = active instanceof HTMLElement ? active : null;
    const root = panelRef.current;
    if (root) focusInitialElement(root);

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopOverlayLayer(layer)) return;
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
        return;
      }
      if (root) trapTabKey(event, root);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      popOverlayLayer();
      triggerRef.current?.focus?.();
    };
  }, [isOpen, requestClose]);

  if (!isOpen) return null;

  const panelClass =
    side === 'right'
      ? `absolute inset-y-0 right-0 flex w-full ${WIDTH_CLASS[width]} flex-col border-l border-slate-200 bg-white shadow-2xl animate-in slide-in-from-right duration-200`
      : 'absolute inset-x-0 bottom-0 flex max-h-[85dvh] w-full flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl animate-in slide-in-from-bottom duration-200';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={requestClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={panelClass}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={header ? undefined : titleId}
        aria-label={header ? title : undefined}
        aria-describedby={description && !header ? descriptionId : undefined}
        data-testid={testId}
      >
        {side === 'bottom' ? (
          <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-slate-300" aria-hidden />
        ) : null}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white px-6 py-4">
          <div className="min-w-0 flex-1">
            {header ?? (
              <>
                <h3 id={titleId} className="truncate text-base font-bold text-slate-900">
                  {title}
                </h3>
                {description ? (
                  <p id={descriptionId} className="mt-0.5 truncate text-xs text-slate-500">
                    {description}
                  </p>
                ) : null}
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerActions}
            <button
              type="button"
              onClick={requestClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              aria-label={closeLabel}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto ${padded ? 'px-6 py-4' : ''}`}>{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-slate-100 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
};

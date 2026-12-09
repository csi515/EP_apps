import type { ConfirmDialogOptions } from './confirmTypes';
import { feedbackStore } from './feedbackStore';
import {
  sanitizeErrorToastMessage,
  userFacingErrorMessage,
} from '@/shared/errors/userFacingError';

export type ShowToast = (
  message: string,
  type?: 'success' | 'error' | 'info' | 'warning',
  title?: string
) => void;

type UiFeedbackApi = {
  triggerRefresh: () => void;
};

function unbound(): never {
  throw new Error('UI feedback triggerRefresh is not bound. Render inside AppProvider.');
}

let api: UiFeedbackApi = {
  triggerRefresh: unbound,
};

/** AppProvider가 triggerRefresh를 연결합니다. */
export function bindUiFeedback(next: UiFeedbackApi) {
  api = next;
}

export function unbindUiFeedback() {
  api = {
    triggerRefresh: unbound,
  };
}

export function showToast(
  message: string,
  type?: 'success' | 'error' | 'info' | 'warning',
  title?: string
) {
  const body = type === 'error' ? sanitizeErrorToastMessage(message) : message;
  const heading =
    type === 'error' && title ? sanitizeErrorToastMessage(title) : title;
  feedbackStore.showToast(body, type, heading);
}

/**
 * 예외 객체(Error, PostgREST 에러, 네트워크 오류 등)를 분석하여
 * 사용자에게 친절하고 표준화된 한국어 에러 토스트를 표시합니다.
 */
export function showErrorToast(error: unknown, fallbackTitle?: string) {
  const message = userFacingErrorMessage(error);
  feedbackStore.showToast(message, 'error', fallbackTitle);
}

export function openConfirmDialog(options: ConfirmDialogOptions) {
  feedbackStore.openConfirmDialog(options);
}

export interface ConfirmActionOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
}

/**
 * window.confirm() 대체 — 공용 ConfirmDialog를 열고 확인 여부를 Promise로 돌려준다.
 * 컴포넌트에서는 `useConfirmDialog()`를, 훅·핸들러 밖에서는 이 함수를 쓴다.
 */
export function confirmAction(options: ConfirmActionOptions): Promise<boolean> {
  return new Promise((resolve) => {
    feedbackStore.openConfirmDialog({
      title: options.title,
      message: options.message,
      confirmText: options.confirmText || '확인',
      cancelText: options.cancelText || '취소',
      isDestructive: options.isDestructive ?? false,
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

export function triggerRefresh() {
  api.triggerRefresh();
}

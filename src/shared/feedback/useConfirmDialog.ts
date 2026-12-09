import { useCallback } from 'react';
import { confirmAction, type ConfirmActionOptions } from './uiFeedback';

export type ConfirmDialogAsyncOptions = ConfirmActionOptions;

/**
 * useConfirmDialog
 * window.confirm() 대신 공용 ConfirmDialog를 Promise 기반(async/await)으로 호출하는 훅입니다.
 *
 * 사용 예시:
 * const confirm = useConfirmDialog();
 * const ok = await confirm({
 *   title: '수강생 삭제',
 *   message: '정말 삭제하시겠습니까? 복구할 수 없습니다.',
 *   isDestructive: true
 * });
 * if (ok) {
 *   // 삭제 진행
 * }
 */
export function useConfirmDialog() {
  return useCallback((options: ConfirmDialogAsyncOptions) => confirmAction(options), []);
}

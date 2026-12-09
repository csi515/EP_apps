import React, { useEffect } from 'react';
import { useFeedbackStore } from '@/shared/feedback/feedbackStore';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './ui/Modal';
import type { ConfirmDialogOptions } from '@/shared/feedback/confirmTypes';
import { Button } from '@/shared/components/ui/Button';

interface ConfirmDialogProps {
  options?: ConfirmDialogOptions | null;
  onDismiss?: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ options, onDismiss }) => {
  const store = useFeedbackStore();
  const confirmDialog = options !== undefined ? options : store.confirmDialog;
  const closeConfirmDialog = onDismiss ?? store.closeConfirmDialog;

  useEffect(() => {
    if (!confirmDialog) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      confirmDialog.onCancel?.();
      closeConfirmDialog();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDialog, closeConfirmDialog]);

  if (!confirmDialog) return null;

  const handleCancel = () => {
    confirmDialog.onCancel?.();
    closeConfirmDialog();
  };

  return (
    <Modal isOpen onClose={handleCancel} title={confirmDialog.title} maxWidth="sm">
      <div className="p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              confirmDialog.isDestructive ? 'bg-rose-50 text-rose-600' : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            <AlertTriangle className="w-6 h-6" aria-hidden />
          </div>
          <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line pt-1">
            {confirmDialog.message}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-slate-100">
          <Button
            type="button"
            onClick={handleCancel}
            variant="secondary" size="md"
          >
            {confirmDialog.cancelText || '취소'}
          </Button>
          {confirmDialog.altText ? (
            <Button
              type="button"
              onClick={() => {
                confirmDialog.onAlt?.();
              }}
              variant="soft" tone="danger" size="md"
            >
              {confirmDialog.altText}
            </Button>
          ) : null}
          <Button
            type="button"
            onClick={() => {
              confirmDialog.onConfirm();
              closeConfirmDialog();
            }}
            variant={confirmDialog.isDestructive ? 'destructive' : 'primary'} size="md"
          >
            {confirmDialog.confirmText || '확인'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

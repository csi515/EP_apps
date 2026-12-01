import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { showErrorToast, showToast } from '@/shared/feedback/uiFeedback';
import type { TrainingAttachmentKind } from '../domain/trainingAckEngine';
import {
  deleteSessionAttachment,
  listSessionAttachments,
  uploadSessionAttachment,
  type TrainingSessionAttachmentRow,
} from '../trainingSessionService';
import { TRAINING_COPY } from './trainingUiCopy';

type Props = {
  organizationId: string;
  sessionId: string;
  canEdit: boolean;
  uploadedBy: string | null;
};

function kindFromFile(file: File): TrainingAttachmentKind {
  if (file.type.startsWith('image/')) return 'PHOTO';
  return 'MATERIAL';
}

function dataUrl(att: TrainingSessionAttachmentRow): string | null {
  if (!att.content_base64) return null;
  return `data:${att.mime_type};base64,${att.content_base64}`;
}

export const TrainingSessionAttachmentsPanel: React.FC<Props> = ({
  organizationId,
  sessionId,
  canEdit,
  uploadedBy,
}) => {
  const [items, setItems] = useState<TrainingSessionAttachmentRow[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    const rows = await listSessionAttachments(organizationId, sessionId, {
      includeContent: true,
    });
    setItems(rows);
  }, [organizationId, sessionId]);

  useEffect(() => {
    void reload().catch(() => {
      // 스키마 미적용·권한 부족 시 빈 목록 유지 (업로드 시도에서만 오류 표시)
      setItems([]);
    });
  }, [reload]);

  const onFiles = async (files: FileList | null) => {
    if (!files || !canEdit) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const buf = new Uint8Array(await file.arrayBuffer());
        await uploadSessionAttachment({
          organizationId,
          sessionId,
          kind: kindFromFile(file),
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          bytes: buf,
          uploadedBy,
        });
      }
      await reload();
      showToast(TRAINING_COPY.sessionAttachSuccess, 'success');
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.sessionAttachFailed);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const photos = items.filter((i) => i.kind === 'PHOTO');
  const materials = items.filter((i) => i.kind === 'MATERIAL');

  return (
    <div className="space-y-3 border-t border-slate-100 pt-3" data-testid="training-attachments">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">{TRAINING_COPY.sessionAttachments}</h3>
          <p className="text-xs text-slate-500">{TRAINING_COPY.sessionAttachHint}</p>
        </div>
        {canEdit ? (
          <>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf,.pptx,.ppt,.docx,.doc"
              onChange={(e) => void onFiles(e.target.files)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              파일 첨부
            </Button>
          </>
        ) : null}
      </div>

      <div
        className={`rounded-xl border border-dashed border-slate-200 p-3 ${
          canEdit ? 'bg-slate-50/80' : 'bg-white'
        }`}
        onDragOver={(e) => {
          if (!canEdit) return;
          e.preventDefault();
        }}
        onDrop={(e) => {
          if (!canEdit) return;
          e.preventDefault();
          void onFiles(e.dataTransfer.files);
        }}
      >
        {photos.length > 0 ? (
          <div className="mb-3">
            <p className="mb-1.5 text-xs font-semibold text-slate-600">
              {TRAINING_COPY.sessionAttachPhoto}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {photos.map((p) => {
                const url = dataUrl(p);
                return (
                  <div key={p.id} className="relative overflow-hidden rounded-lg border bg-white">
                    {url ? (
                      <img src={url} alt={p.file_name} className="h-28 w-full object-cover" />
                    ) : (
                      <p className="p-3 text-xs">{p.file_name}</p>
                    )}
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-1 top-1 bg-white/90"
                        disabled={busy}
                        onClick={() => {
                          void (async () => {
                            setBusy(true);
                            try {
                              await deleteSessionAttachment(organizationId, p.id);
                              await reload();
                            } catch (err) {
                              showErrorToast(
                                err instanceof Error
                                  ? err.message
                                  : TRAINING_COPY.sessionAttachFailed,
                              );
                            } finally {
                              setBusy(false);
                            }
                          })();
                        }}
                      >
                        {TRAINING_COPY.sessionAttachDelete}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {materials.length > 0 ? (
          <ul className="space-y-1">
            <p className="text-xs font-semibold text-slate-600">
              {TRAINING_COPY.sessionAttachMaterial}
            </p>
            {materials.map((m) => {
              const url = dataUrl(m);
              return (
                <li
                  key={m.id}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-white px-2 text-sm"
                >
                  {url ? (
                    <a
                      href={url}
                      download={m.file_name}
                      className="truncate font-medium text-indigo-700 hover:underline"
                    >
                      {m.file_name}
                    </a>
                  ) : (
                    <span className="truncate">{m.file_name}</span>
                  )}
                  {canEdit ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        void (async () => {
                          setBusy(true);
                          try {
                            await deleteSessionAttachment(organizationId, m.id);
                            await reload();
                          } catch (err) {
                            showErrorToast(
                              err instanceof Error
                                ? err.message
                                : TRAINING_COPY.sessionAttachFailed,
                            );
                          } finally {
                            setBusy(false);
                          }
                        })();
                      }}
                    >
                      {TRAINING_COPY.sessionAttachDelete}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {items.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            {canEdit ? '파일을 끌어다 놓거나 첨부를 누르세요.' : '첨부된 증빙이 없습니다.'}
          </p>
        ) : null}
      </div>
    </div>
  );
};

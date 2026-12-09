import React, { useState, useEffect } from 'react';
import { ShieldCheck, FileText, Check } from 'lucide-react';
import { PrivacyContent, TermsContent } from './legalContent';
import type { LegalPageId } from './legalPaths';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'terms' | 'privacy';
  onAgree?: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'terms',
  onAgree,
}) => {
  const [activeTab, setActiveTab] = useState<'terms' | 'privacy'>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleAgreeAndClose = () => {
    if (onAgree) {
      onAgree();
    }
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="약관 및 정책 안내"
      maxWidth="2xl"
      closeOnBackdrop={false}
      icon={<FileText className="w-5 h-5 text-indigo-600" />}
      headerExtra={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('terms')}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
                activeTab === 'terms'
                  ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              서비스 이용약관
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
                activeTab === 'privacy'
                  ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              개인정보처리방침
            </button>
          </div>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            {activeTab === 'terms' ? '서비스 이용을 위한 필수 약관입니다.' : '개인정보 보호법에 따른 처리방침입니다.'}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              닫기
            </Button>
            {onAgree && (
              <Button size="sm" onClick={handleAgreeAndClose}>
                <Check className="w-3.5 h-3.5" />
                확인 및 동의
              </Button>
            )}
          </div>
        </div>
      }
    >
        <div className="space-y-4 text-slate-700">
          {activeTab === 'terms' ? <TermsContent /> : <PrivacyContent />}
        </div>
    </Modal>
  );
};

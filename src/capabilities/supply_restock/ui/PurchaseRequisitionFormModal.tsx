import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  AlertCircle,
  Sparkles,
  ShoppingBag,
} from 'lucide-react';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import {
  createPurchaseRequisition,
  lookupItemProcurementHistory,
  type ItemProcurementHistory,
  type RequisitionItem,
  type PurchaseRequisition,
} from '../domain/procurementPipelineEngine';

interface PurchaseRequisitionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitSuccess: (pr: PurchaseRequisition) => void;
  historyList?: ItemProcurementHistory[];
}

const DEFAULT_DEPARTMENTS = [
  '생산1팀',
  '생산2팀',
  '품질보증(QA)팀',
  '연구개발(R&D)팀',
  '설비보전팀',
  '총무자재팀',
  '영업지원팀',
];

// 예시 과거 구매 이력 기본값
const SAMPLE_HISTORIES: ItemProcurementHistory[] = [
  {
    sku: 'BOLT-M8-SUS',
    itemName: '고장력 육각볼트 M8',
    specification: 'SUS304, 30mm',
    lastVendor: '한국정밀화스너',
    purchaseAccount: 'MRO 도매몰 (법인계정)',
    lastUnitPrice: 450,
    lastPurchasedAt: '2026-09-15',
  },
  {
    sku: 'OIL-VG46-20L',
    itemName: '유압 작동유 VG46',
    specification: '20L 말통',
    lastVendor: '극동루브리컨츠',
    purchaseAccount: '쿠팡 비즈니스',
    lastUnitPrice: 55000,
    lastPurchasedAt: '2026-08-20',
  },
  {
    sku: 'GLOVE-NBR-M',
    itemName: '산업용 니트릴 장갑 (M)',
    specification: '100매/BOX, 무분형',
    lastVendor: '오피스디포 B2B',
    purchaseAccount: '오피스디포',
    lastUnitPrice: 12000,
    lastPurchasedAt: '2026-10-01',
  },
  {
    sku: 'FILTER-AIR-01',
    itemName: '에어컴프레셔 흡기 필터',
    specification: '10마력용 원형',
    lastVendor: '삼원공조필터',
    purchaseAccount: '도매 직거래',
    lastUnitPrice: 18000,
    lastPurchasedAt: '2026-07-10',
  },
];

export const PurchaseRequisitionFormModal: React.FC<PurchaseRequisitionFormModalProps> = ({
  isOpen,
  onClose,
  onSubmitSuccess,
  historyList = SAMPLE_HISTORIES,
}) => {
  const [department, setDepartment] = useState('생산1팀');
  const [requesterName, setRequesterName] = useState('현장 담당자');
  const [targetDeliveryDate, setTargetDeliveryDate] = useState(
    new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  // ★ 구매 사유 필수
  const [justification, setJustification] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // 품목 목록
  const [items, setItems] = useState<
    Array<{
      sku: string;
      itemName: string;
      specification: string;
      quantity: number;
      unit: string;
      estimatedUnitPrice: number;
      lastVendor?: string;
      purchaseAccount?: string;
      lastUnitPrice?: number;
    }>
  >([
    {
      sku: '',
      itemName: '',
      specification: '',
      quantity: 1,
      unit: 'EA',
      estimatedUnitPrice: 0,
    },
  ]);

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        sku: '',
        itemName: '',
        specification: '',
        quantity: 1,
        unit: 'EA',
        estimatedUnitPrice: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  // ★ 과거 구매 이력 불러오기 (SKU 또는 품목명 매칭)
  const handleAutoFillHistory = (index: number, query: string) => {
    const matched = lookupItemProcurementHistory(query, historyList);
    if (!matched) return;

    setItems((prev) => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        sku: matched.sku,
        itemName: matched.itemName,
        specification: matched.specification || next[index].specification,
        estimatedUnitPrice: matched.lastUnitPrice,
        lastVendor: matched.lastVendor,
        purchaseAccount: matched.purchaseAccount,
        lastUnitPrice: matched.lastUnitPrice,
      };
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const res = createPurchaseRequisition({
      department,
      requesterName,
      targetDeliveryDate,
      justification,
      items,
      historyList,
    });

    if (res.error || !res.pr) {
      setErrorMessage(res.error || '구매 요청서 생성에 실패했습니다.');
      return;
    }

    onSubmitSuccess(res.pr);
    onClose();
  };

  const totalEstimatedAmount = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.estimatedUnitPrice) || 0),
    0
  );

  const formDirty =
    justification.trim().length > 0 ||
    requesterName !== '현장 담당자' ||
    items.some((item) => item.itemName.trim().length > 0 || item.sku.trim().length > 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="신규 구매 요청서 (PR) 작성"
      description="1단계: 부서별 구매 요청 & 구매 사유(Justification) 필수 기안"
      maxWidth="2xl"
      intent="form"
      dirty={formDirty}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" form="purchase-requisition-form" variant="primary">
            구매 요청서(PR) 상신
          </Button>
        </div>
      }
    >
      <form id="purchase-requisition-form" onSubmit={handleSubmit} className="space-y-5">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 1. 기본 요청 정보 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <FormField label="신청 부서" htmlFor="pr-department" required>
              <select
                id="pr-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={FORM_CONTROL_CLASS}
              >
                {DEFAULT_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="신청자 성명" htmlFor="pr-requester" required>
              <Input
                id="pr-requester"
                type="text"
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="예: 홍길동 책임"
                inputSize="sm"
              />
            </FormField>

            <FormField label="희망 납기일" htmlFor="pr-delivery-date" required>
              <Input
                id="pr-delivery-date"
                type="date"
                value={targetDeliveryDate}
                onChange={(e) => setTargetDeliveryDate(e.target.value)}
                inputSize="sm"
              />
            </FormField>
          </div>

          {/* 2. ★ 필수 구매 사유 (Justification) */}
          <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-amber-900">
                구매 사유 (Justification) <span className="text-rose-500">* (필수 5자 이상)</span>
              </label>
              <span className="text-[11px] text-amber-700/80">
                사후 사내 감사 및 ISO 9001(공급자 관리) 필수 심사 증빙
              </span>
            </div>
            <textarea
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="왜 이 물품이 지금 필요한가? 구체적인 사유를 서술하세요.&#10;예) 3호 가공설비 긴급 누유 수리용 소모품 소진, 신규 프로젝트 1차 시제품 제작을 위한 특수 자재 긴급 확보 등"
              className="w-full p-2.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500 placeholder:text-slate-400 leading-relaxed"
            />
          </div>

          {/* 3. 품목 등록 & 과거 구매 이력 불러오기 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-800">요청 품목 명세</h3>
                <p className="text-[11px] text-slate-500">
                  품목번호(SKU)나 품목명을 입력하면 과거 구매처 및 직전 단가가 자동 연동됩니다.
                </p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={handleAddItem} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                품목 추가
              </Button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 relative"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">품목 #{idx + 1}</span>
                    {items.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="품목 삭제"
                        onClick={() => handleRemoveItem(idx)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                    <div className="md:col-span-3">
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        품목번호(Part No/SKU)
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          value={item.sku}
                          onChange={(e) => handleItemChange(idx, 'sku', e.target.value)}
                          placeholder="예: BOLT-M8-SUS"
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon-sm"
                          title="과거 구매 이력 매칭"
                          onClick={() => handleAutoFillHistory(idx, item.sku || item.itemName)}
                          className="shrink-0 bg-amber-100 hover:bg-amber-200 text-amber-800"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        품목명 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={item.itemName}
                        onChange={(e) => handleItemChange(idx, 'itemName', e.target.value)}
                        placeholder="예: 고장력 육각볼트 M8"
                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-0.5">수량 / 단위</label>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', Number(e.target.value))}
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-right focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                        />
                        <input
                          type="text"
                          value={item.unit}
                          onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                          className="w-12 px-1 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-center"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[11px] text-slate-500 mb-0.5">추정 단가(원)</label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={item.estimatedUnitPrice}
                        onChange={(e) =>
                          handleItemChange(idx, 'estimatedUnitPrice', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-right font-medium focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  {/* 직전 구매처 및 계정 자동 채움 배지 */}
                  {item.lastVendor && (
                    <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-600 bg-white/70 px-2 py-1 rounded-md border border-slate-100">
                      <ShoppingBag className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>
                        직전 구매처: <strong className="text-slate-800">{item.lastVendor}</strong>
                        {item.purchaseAccount && ` (${item.purchaseAccount})`}
                      </span>
                      <span className="text-slate-300">|</span>
                      <span>
                        과거 입고단가:{' '}
                        <strong className="text-slate-800">
                          {Number(item.lastUnitPrice).toLocaleString()}원
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 소계 및 합계 */}
          <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">총 추정 소요 예산</span>
            <span className="text-sm font-black text-slate-900">
              {totalEstimatedAmount.toLocaleString()}원
            </span>
          </div>

        </form>
    </Modal>
  );
};

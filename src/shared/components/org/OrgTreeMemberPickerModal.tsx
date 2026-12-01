import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchField } from '@/shared/components/ui/SearchField';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { InlineBusy } from '@/shared/components/ui/Skeleton';
import { loadOrgPickerDirectory } from './orgDirectoryLoader';
import {
  buildChildrenMap,
  buildMembersByDept,
  collectAncestorIdsForMatches,
  computeDeptCheckState,
  filterNewMemberIds,
  formatMemberRowLabel,
  memberMatchesPickerQuery,
  sortMembersByName,
  toggleDeptSelection,
  type OrgPickerDepartment,
  type OrgPickerMember,
} from './orgTreeMemberPickerEngine';

type TabId = 'org' | 'name';

export type OrgTreeMemberPickerModalProps = {
  isOpen: boolean;
  organizationId: string;
  value: string[];
  onConfirm: (memberIds: string[]) => void;
  onClose: () => void;
  /** 이미 지명된 인원 — 체크·해제 불가 */
  lockedIds?: string[];
  title?: string;
  mode?: 'multiple' | 'single';
};

function IndeterminateCheckbox({
  state,
  disabled,
  onToggle,
  ariaLabel,
}: {
  state: 'checked' | 'unchecked' | 'indeterminate';
  disabled?: boolean;
  onToggle: () => void;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = state === 'indeterminate';
    }
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="h-4 w-4 rounded border-slate-300"
      checked={state === 'checked'}
      disabled={disabled}
      onChange={onToggle}
      aria-label={ariaLabel}
    />
  );
}

export function OrgTreeMemberPickerModal({
  isOpen,
  organizationId,
  value,
  onConfirm,
  onClose,
  lockedIds = [],
  title = '교육 대상자 선택',
  mode = 'multiple',
}: OrgTreeMemberPickerModalProps) {
  const [tab, setTab] = useState<TabId>('org');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState<OrgPickerDepartment[]>([]);
  const [members, setMembers] = useState<OrgPickerMember[]>([]);
  const [membersByDeptMap, setMembersByDeptMap] = useState<Map<string, OrgPickerMember[]>>(
    () => new Map(),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(value);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const lockedSet = useMemo(() => new Set(lockedIds), [lockedIds]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(value);
    setQuery('');
    setTab('org');
  }, [isOpen, value]);

  useEffect(() => {
    if (!isOpen || !organizationId) return;
    let cancelled = false;
    setLoading(true);
    void loadOrgPickerDirectory(organizationId)
      .then((dir) => {
        if (cancelled) return;
        setDepartments(dir.departments);
        setMembers(dir.members);
        setMembersByDeptMap(dir.membersByDepartmentId);
        const roots = dir.departments.filter((d) => d.parentId == null).map((d) => d.id);
        setExpanded(new Set(roots.slice(0, 3)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, organizationId]);

  const childrenMap = useMemo(() => buildChildrenMap(departments), [departments]);
  const membersByDept = useMemo(() => {
    if (membersByDeptMap.size > 0) return membersByDeptMap;
    return buildMembersByDept(members);
  }, [membersByDeptMap, members]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    if (!query.trim()) return;
    const ancestors = collectAncestorIdsForMatches(members, query, departments);
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const id of ancestors) next.add(id);
      return next;
    });
  }, [query, members, departments]);

  const flatSorted = useMemo(() => {
    const list = sortMembersByName(members).filter((m) => memberMatchesPickerQuery(m, query));
    return list;
  }, [members, query]);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const selectedChips = useMemo(
    () => selectedIds.map((id) => memberById.get(id)).filter(Boolean) as OrgPickerMember[],
    [selectedIds, memberById],
  );

  function toggleMember(id: string) {
    if (lockedSet.has(id)) return;
    if (mode === 'single') {
      setSelectedIds([id]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function onDeptToggle(deptId: string) {
    if (mode === 'single') return;
    const state = computeDeptCheckState(deptId, selectedSet, childrenMap, membersByDept);
    const currentlyChecked = state === 'checked';
    setSelectedIds(
      toggleDeptSelection(
        deptId,
        currentlyChecked,
        selectedIds,
        childrenMap,
        membersByDept,
        lockedSet,
      ),
    );
  }

  function clearUnlocked() {
    setSelectedIds((prev) => prev.filter((id) => lockedSet.has(id)));
  }

  function renderDept(deptId: string, depth: number): React.ReactNode {
    const dept = departments.find((d) => d.id === deptId);
    if (!dept) return null;
    const kids = childrenMap.get(deptId) ?? [];
    const deptMembers = (membersByDept.get(deptId) ?? []).filter((m) =>
      memberMatchesPickerQuery(m, query),
    );
    const hasVisibleChild =
      kids.some((c) => {
        // 검색 시 하위 매치가 있으면 표시
        if (!query.trim()) return true;
        const anc = collectAncestorIdsForMatches(members, query, departments);
        return anc.has(c.id) || (membersByDept.get(c.id) ?? []).some((m) =>
          memberMatchesPickerQuery(m, query),
        );
      }) || deptMembers.length > 0;

    if (query.trim() && !hasVisibleChild) {
      const anc = collectAncestorIdsForMatches(members, query, departments);
      if (!anc.has(deptId) && deptMembers.length === 0) return null;
    }

    const isOpenNode = expanded.has(deptId) || Boolean(query.trim() && hasVisibleChild);
    const checkState = computeDeptCheckState(deptId, selectedSet, childrenMap, membersByDept);

    return (
      <div key={deptId} data-dept-id={deptId}>
        <div
          className={`flex min-h-11 items-center gap-1.5 rounded-lg px-1 ${
            isOpenNode ? 'bg-sky-50' : ''
          }`}
          style={{ paddingLeft: 8 + depth * 16 }}
        >
          <IndeterminateCheckbox
            state={checkState}
            disabled={mode === 'single'}
            onToggle={() => onDeptToggle(deptId)}
            ariaLabel={`${dept.name} 전체 선택`}
          />
          <button
            type="button"
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600"
            onClick={() =>
              setExpanded((prev) => {
                const next = new Set(prev);
                if (next.has(deptId)) next.delete(deptId);
                else next.add(deptId);
                return next;
              })
            }
            aria-expanded={isOpenNode}
            aria-label={isOpenNode ? '접기' : '펼치기'}
          >
            {isOpenNode ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          <span className="text-sm font-semibold text-slate-800">{dept.name}</span>
        </div>
        {isOpenNode ? (
          <div>
            {deptMembers.map((m) => {
              const locked = lockedSet.has(m.id);
              return (
                <label
                  key={`${deptId}-${m.id}`}
                  className={`flex min-h-11 items-center gap-2 px-1 text-sm ${
                    locked ? 'opacity-70' : 'hover:bg-slate-50'
                  }`}
                  style={{ paddingLeft: 8 + (depth + 1) * 16 }}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300"
                    checked={selectedSet.has(m.id)}
                    disabled={locked}
                    onChange={() => toggleMember(m.id)}
                  />
                  <span className="font-medium text-slate-900">{formatMemberRowLabel(m)}</span>
                </label>
              );
            })}
            {kids.map((c) => renderDept(c.id, depth + 1))}
          </div>
        ) : null}
      </div>
    );
  }

  const roots = childrenMap.get(null) ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="xl"
      intent="form"
      dirty={selectedIds.length !== value.length}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-600">선택됨 {selectedIds.length}명</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => onConfirm(selectedIds)}
            >
              선택 완료
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3" data-testid="org-tree-member-picker">
        <SegmentedControl
          value={tab}
          onChange={(v) => setTab(v as TabId)}
          options={[
            { value: 'name', label: '성명' },
            { value: 'org', label: '조직' },
          ]}
        />
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="이름·직책·사번·소속 검색"
        />

        {selectedChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedChips.map((m) => {
              const locked = lockedSet.has(m.id);
              return (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                >
                  {m.displayName}
                  {!locked ? (
                    <button
                      type="button"
                      className="rounded p-0.5 hover:bg-slate-200"
                      onClick={() => toggleMember(m.id)}
                      aria-label={`${m.displayName} 선택 해제`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </span>
              );
            })}
            {mode === 'multiple' ? (
              <Button type="button" variant="ghost" size="sm" onClick={clearUnlocked}>
                전체 해제
              </Button>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <InlineBusy label="조직도를 불러오는 중…" />
        ) : tab === 'name' ? (
          <ul className="max-h-[360px] space-y-0.5 overflow-y-auto rounded-xl border border-slate-100 p-2">
            {flatSorted.map((m) => {
              const locked = lockedSet.has(m.id);
              return (
                <li key={m.id}>
                  <label
                    className={`flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm ${
                      locked ? 'opacity-70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={selectedSet.has(m.id)}
                      disabled={locked}
                      onChange={() => toggleMember(m.id)}
                    />
                    <span>
                      <span className="font-medium text-slate-900">{m.displayName}</span>
                      <span className="text-slate-500">
                        {' '}
                        ({m.roleName ?? '—'} / {m.loginId ?? m.id.slice(0, 8)})
                        {m.departmentName ? ` · ${m.departmentName}` : ''}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="max-h-[360px] overflow-y-auto rounded-xl border border-slate-100 py-1">
            {roots.map((r) => renderDept(r.id, 0))}
            {roots.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">등록된 조직이 없습니다.</p>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}

export { filterNewMemberIds };

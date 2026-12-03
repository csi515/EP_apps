import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { FORM_CONTROL_CLASS } from '@/shared/components/ui/FormField';

type Props = {
  actions: string[];
  editable: boolean;
  onChange: (actions: string[]) => void;
};

export const SopProhibitedList: React.FC<Props> = ({ actions, editable, onChange }) => {
  return (
    <section className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5">
      <div className="flex items-center gap-2 text-rose-900">
        <ShieldAlert className="h-5 w-5 text-rose-600" />
        <h3 className="text-base font-bold">현장 생명 직결 절대 금지 행위</h3>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {actions.map((action, index) => (
          <li
            key={`${index}-${action}`}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2"
          >
            {editable ? (
              <input
                className={`${FORM_CONTROL_CLASS} min-w-0 flex-1`}
                aria-label={`금지 행위 ${index + 1}`}
                value={action}
                onChange={(event) =>
                  onChange(
                    actions.map((item, itemIndex) =>
                      itemIndex === index ? event.target.value : item,
                    ),
                  )
                }
              />
            ) : (
              <span className="text-sm font-semibold text-rose-800">{action}</span>
            )}
            {editable ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0 text-rose-700"
                onClick={() => onChange(actions.filter((_, itemIndex) => itemIndex !== index))}
              >
                삭제
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {editable ? (
        <Button
          type="button"
          variant="destructive"
          className="mt-3"
          onClick={() => onChange([...actions, ''])}
        >
          금지 행위 추가
        </Button>
      ) : null}
    </section>
  );
};

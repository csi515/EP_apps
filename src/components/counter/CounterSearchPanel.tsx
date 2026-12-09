import React, { useState } from 'react';
import { Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { SelectableCard } from '@/shared/components/ui/SelectableCard';
import { customerNameFilter } from '@/core/customers/chosungSearch';
import { VirtualRows } from './VirtualRows';

export type CounterVisitor = { id: string; name: string; chosung: string };

type Props = {
  visitors: CounterVisitor[];
  directory: CounterVisitor[];
  onToggle: (id: string) => void;
};

export function CounterSearchPanel({ visitors, directory, onToggle }: Props) {
  const [query, setQuery] = useState('');
  const filter = customerNameFilter(query);
  const matched = query
    ? directory.filter((person) =>
        filter.column === 'chosung'
          ? person.chosung.startsWith(query.trim())
          : person.name.includes(query.trim())
      )
    : directory;

  return (
    <section className="space-y-3">
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="이름 또는 초성"
        inputSize="md"
      />
      <p className="text-xs text-slate-500">{filter.column === 'chosung' ? '초성 인덱스 조회' : '이름 조회'}</p>
      <div className="flex flex-wrap gap-2">
        {visitors.slice(0, 5).map((person) => (
          <Button key={person.id} type="button" variant="secondary" size="md" onClick={() => onToggle(person.id)}>
            {person.name}
          </Button>
        ))}
      </div>
      <VirtualRows
        items={matched}
        estimate={48}
        render={(person) => (
          <SelectableCard type="button" appearance="row" padding="none" className="px-2" onClick={() => onToggle(person.id)}>
            {person.name}
          </SelectableCard>
        )}
      />
    </section>
  );
}

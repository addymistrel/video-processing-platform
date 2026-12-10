import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';

import {
  hasActiveFilters,
  LENGTH_OPTIONS,
  QUALITY_OPTIONS,
  SORT_OPTIONS,
  STATUS_OPTIONS,
} from '../../lib/video-filters';

const SEARCH_DELAY_MS = 300;

type Option = readonly [string, string];

interface FiltersProps {
  readonly params: URLSearchParams;
  readonly onChange: (key: string, value: string) => void;
  readonly onClear: () => void;
}

interface FilterControl {
  readonly key: string;
  readonly label: string;
  readonly fallback: string;
  readonly options?: readonly Option[];
}

function labelled(options: Readonly<Record<string, { readonly label: string }>>): Option[] {
  return Object.entries(options).map(([key, option]) => [key, option.label]);
}

const CONTROLS: readonly FilterControl[] = [
  {
    key: 'status',
    label: 'Status',
    fallback: '',
    options: [
      ['', 'Any status'],
      ...STATUS_OPTIONS.map((status): Option => [
        status,
        status[0] + status.slice(1).toLowerCase(),
      ]),
    ],
  },
  {
    key: 'quality',
    label: 'Resolution',
    fallback: '',
    options: [['', 'Any resolution'], ...labelled(QUALITY_OPTIONS)],
  },
  {
    key: 'length',
    label: 'Length',
    fallback: '',
    options: [['', 'Any length'], ...labelled(LENGTH_OPTIONS)],
  },
  { key: 'from', label: 'Uploaded from', fallback: '' },
  { key: 'to', label: 'Uploaded to', fallback: '' },
  { key: 'sort', label: 'Sort by', fallback: 'newest', options: labelled(SORT_OPTIONS) },
];

interface ControlProps {
  readonly control: FilterControl;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function Control({ control, value, onChange }: ControlProps): ReactElement {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
      {control.label}
      {control.options ? (
        <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
          {control.options.map(([optionValue, optionLabel]) => (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="date"
          className="field"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

function SearchBox({ params, onChange }: Omit<FiltersProps, 'onClear'>): ReactElement {
  const current = params.get('q') ?? '';
  const [text, setText] = useState(current);

  useEffect(() => setText(current), [current]);

  useEffect(() => {
    if (text === current) {
      return undefined;
    }

    const timer = window.setTimeout(() => onChange('q', text.trim()), SEARCH_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [text, current, onChange]);

  return (
    <input
      type="search"
      className="field"
      placeholder="Search by title…"
      aria-label="Search videos"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  );
}

function LibraryFilters({ params, onChange, onClear }: FiltersProps): ReactElement {
  return (
    <section className="card space-y-4 p-4">
      <SearchBox params={params} onChange={onChange} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {CONTROLS.map((control) => (
          <Control
            key={control.key}
            control={control}
            value={params.get(control.key) ?? control.fallback}
            onChange={(value) => onChange(control.key, value)}
          />
        ))}
      </div>
      {hasActiveFilters(params) ? (
        <button
          type="button"
          className="text-sm font-medium text-indigo-600 hover:underline"
          onClick={onClear}
        >
          Clear filters
        </button>
      ) : null}
    </section>
  );
}

export { LibraryFilters };

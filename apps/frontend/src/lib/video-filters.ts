import type { VideoStatus } from '@platform/contracts';

const PAGE_SIZE = 12;

const STATUS_OPTIONS: readonly VideoStatus[] = [
  'UPLOADING',
  'UPLOADED',
  'QUEUED',
  'PROCESSING',
  'READY',
  'FAILED',
];

const SORT_OPTIONS = {
  newest: { label: 'Newest', sort: 'createdAt', order: 'desc' },
  oldest: { label: 'Oldest', sort: 'createdAt', order: 'asc' },
  title: { label: 'Title A–Z', sort: 'title', order: 'asc' },
  longest: { label: 'Longest', sort: 'durationSeconds', order: 'desc' },
  largest: { label: 'Largest', sort: 'sizeBytes', order: 'desc' },
  popular: { label: 'Most viewed', sort: 'viewCount', order: 'desc' },
} as const;

const QUALITY_OPTIONS = {
  '1080': { label: '1080p and up', params: { minHeight: '1080' } },
  '720': { label: '720p and up', params: { minHeight: '720' } },
  '480': { label: '480p and up', params: { minHeight: '480' } },
  sd: { label: 'Below 480p', params: { maxHeight: '479' } },
} as const;

const LENGTH_OPTIONS = {
  short: { label: 'Under 1 min', params: { maxDuration: '60' } },
  medium: { label: '1–10 min', params: { minDuration: '60', maxDuration: '600' } },
  long: { label: 'Over 10 min', params: { minDuration: '600' } },
} as const;

type SortKey = keyof typeof SORT_OPTIONS;
type QualityKey = keyof typeof QUALITY_OPTIONS;
type LengthKey = keyof typeof LENGTH_OPTIONS;

function pick<T extends object>(options: T, key: string | null): T[keyof T] | undefined {
  return key !== null && key in options ? options[key as keyof T] : undefined;
}

function dayBoundary(day: string | null, end: boolean): string | undefined {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return undefined;
  }

  const date = new Date(`${day}T${end ? '23:59:59.999' : '00:00:00'}`);

  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function currentPage(params: URLSearchParams): number {
  const page = Number(params.get('page'));

  return Number.isInteger(page) && page > 0 ? page : 1;
}

function toApiQuery(params: URLSearchParams): URLSearchParams {
  const sort = pick(SORT_OPTIONS, params.get('sort')) ?? SORT_OPTIONS.newest;
  const entries: Record<string, string | undefined> = {
    q: params.get('q')?.trim() || undefined,
    status: STATUS_OPTIONS.find((status) => status === params.get('status')),
    ...pick(QUALITY_OPTIONS, params.get('quality'))?.params,
    ...pick(LENGTH_OPTIONS, params.get('length'))?.params,
    createdFrom: dayBoundary(params.get('from'), false),
    createdTo: dayBoundary(params.get('to'), true),
    sort: sort.sort,
    order: sort.order,
    page: String(currentPage(params)),
    limit: String(PAGE_SIZE),
  };

  return new URLSearchParams(
    Object.entries(entries).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

function withFilter(params: URLSearchParams, key: string, value: string): URLSearchParams {
  const next = new URLSearchParams(params);

  if (value) {
    next.set(key, value);
  } else {
    next.delete(key);
  }

  if (key !== 'page') {
    next.delete('page');
  }

  return next;
}

function hasActiveFilters(params: URLSearchParams): boolean {
  return ['q', 'status', 'quality', 'length', 'from', 'to'].some((key) => params.has(key));
}

export {
  currentPage,
  hasActiveFilters,
  LENGTH_OPTIONS,
  PAGE_SIZE,
  QUALITY_OPTIONS,
  SORT_OPTIONS,
  STATUS_OPTIONS,
  toApiQuery,
  withFilter,
};

export type { LengthKey, QualityKey, SortKey };

import type { JobPage, JobRetry } from '@platform/contracts';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { listJobs, retryJob } from '../../api/jobs-api';
import { EmptyState, ErrorMessage, Spinner } from '../../components/feedback';
import { Pagination } from '../../components/pagination';
import { plural } from '../../lib/format';
import { JOB_PAGE_SIZE, JOB_STATUSES, JOB_TYPES, STEP_LABELS, toJobQuery } from '../../lib/jobs';
import { currentPage, withFilter } from '../../lib/video-filters';
import { JobTable } from './job-table';

const POLL_MS = 10_000;
const DASHBOARD_QUERY_KEYS = new Set(['jobs', 'job-stats', 'video-stats']);

type OnFilter = (key: string, value: string) => void;

interface FilterSelectProps {
  readonly name: string;
  readonly label: string;
  readonly allLabel: string;
  readonly options: readonly (readonly [string, string])[];
  readonly params: URLSearchParams;
  readonly onChange: OnFilter;
}

const STATUS_OPTIONS = JOB_STATUSES.map(
  (status) => [status, status.charAt(0) + status.slice(1).toLowerCase()] as const,
);
const TYPE_OPTIONS = JOB_TYPES.map((type) => [type, STEP_LABELS[type]] as const);
const JOB_FILTERS = [
  { name: 'status', label: 'Job status', allLabel: 'All statuses', options: STATUS_OPTIONS },
  { name: 'type', label: 'Job step', allLabel: 'All steps', options: TYPE_OPTIONS },
] as const;

function FilterSelect({
  name,
  label,
  allLabel,
  options,
  params,
  onChange,
}: FilterSelectProps): ReactElement {
  return (
    <select
      aria-label={label}
      className="field w-auto"
      value={params.get(name) ?? ''}
      onChange={(event) => onChange(name, event.target.value)}
    >
      <option value="">{allLabel}</option>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
}

function useJobPage(params: URLSearchParams): UseQueryResult<JobPage> {
  const apiQuery = toJobQuery(params).toString();

  return useQuery({
    queryKey: ['jobs', apiQuery],
    queryFn: ({ signal }) => listJobs(new URLSearchParams(apiQuery), signal),
    placeholderData: keepPreviousData,
    refetchInterval: POLL_MS,
  });
}

function useRetryJob(): UseMutationResult<JobRetry, Error, string> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: retryJob,
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: (query) => DASHBOARD_QUERY_KEYS.has(String(query.queryKey[0])),
      }),
  });
}

function JobResults({ data }: { readonly data: JobPage }): ReactElement {
  const retry = useRetryJob();

  if (data.items.length === 0) {
    return <EmptyState title="No jobs match these filters" />;
  }

  return (
    <>
      {retry.error ? <ErrorMessage error={retry.error} /> : null}
      <JobTable
        jobs={data.items}
        retryingId={retry.isPending ? (retry.variables ?? null) : null}
        onRetry={(id) => retry.mutate(id)}
      />
    </>
  );
}

interface JobsHeaderProps {
  readonly total: number | undefined;
  readonly params: URLSearchParams;
  readonly onChange: OnFilter;
}

function JobsHeader({ total, params, onChange }: JobsHeaderProps): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-sm font-semibold text-slate-900">
        Jobs
        {total === undefined ? null : (
          <span className="font-normal text-slate-500"> · {plural(total, 'job')}</span>
        )}
      </h2>
      <div className="flex flex-wrap gap-3">
        {JOB_FILTERS.map((filter) => (
          <FilterSelect key={filter.name} {...filter} params={params} onChange={onChange} />
        ))}
      </div>
    </div>
  );
}

function JobsSection(): ReactElement {
  const [params, setParams] = useSearchParams();
  const { data, error, isPending } = useJobPage(params);
  const onChange: OnFilter = (key, value) =>
    setParams((current) => withFilter(current, key, value));

  return (
    <section className="card space-y-4 p-5">
      <JobsHeader total={data?.total} params={params} onChange={onChange} />
      {error ? <ErrorMessage error={error} /> : null}
      {isPending ? <Spinner label="Loading jobs" /> : null}
      {data ? <JobResults data={data} /> : null}
      {data ? (
        <Pagination
          page={currentPage(params)}
          limit={JOB_PAGE_SIZE}
          total={data.total}
          onPage={(page) => onChange('page', String(page))}
        />
      ) : null}
    </section>
  );
}

export { JobsSection };

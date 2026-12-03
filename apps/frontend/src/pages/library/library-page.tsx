import type { VideoPage } from '@platform/contracts';
import type { UseQueryResult } from '@tanstack/react-query';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';

import { listVideos } from '../../api/videos-api';
import { EmptyState, ErrorMessage, Spinner } from '../../components/feedback';
import { Pagination } from '../../components/pagination';
import {
  currentPage,
  hasActiveFilters,
  PAGE_SIZE,
  toApiQuery,
  withFilter,
} from '../../lib/video-filters';
import { plural } from '../../lib/format';
import { isSettled } from '../../lib/video-status';
import { LibraryFilters } from './library-filters';
import { VideoCard } from './video-card';

const POLL_MS = 4000;

function pollWhileBusy(data: VideoPage | undefined): number | false {
  return data?.items.some((video) => !isSettled(video.status)) ? POLL_MS : false;
}

function Results({
  data,
  filtered,
}: {
  readonly data: VideoPage;
  readonly filtered: boolean;
}): ReactElement {
  if (data.items.length === 0) {
    return filtered ? (
      <EmptyState title="No videos match these filters" />
    ) : (
      <EmptyState title="Your library is empty">
        <Link to="/upload" className="btn-primary">
          Upload your first video
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {data.items.map((video) => (
        <VideoCard key={video.id} video={video} />
      ))}
    </div>
  );
}

function LibraryHeader({ total }: { readonly total: number | undefined }): ReactElement {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Library</h1>
        <p className="text-sm text-slate-500">
          {total === undefined ? 'Your uploaded videos' : plural(total, 'video')}
        </p>
      </div>
      <Link to="/upload" className="btn-primary">
        Upload videos
      </Link>
    </div>
  );
}

function useVideoPage(params: URLSearchParams): UseQueryResult<VideoPage> {
  const apiQuery = toApiQuery(params).toString();

  return useQuery({
    queryKey: ['videos', apiQuery],
    queryFn: ({ signal }) => listVideos(new URLSearchParams(apiQuery), signal),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => pollWhileBusy(query.state.data),
  });
}

function LibraryPage(): ReactElement {
  const [params, setParams] = useSearchParams();
  const { data, error, isPending } = useVideoPage(params);
  const onChange = useCallback(
    (key: string, value: string) => setParams((current) => withFilter(current, key, value)),
    [setParams],
  );

  return (
    <div className="space-y-6">
      <LibraryHeader total={data?.total} />
      <LibraryFilters params={params} onChange={onChange} onClear={() => setParams({})} />
      {error ? <ErrorMessage error={error} /> : null}
      {isPending ? <Spinner label="Loading videos" /> : null}
      {data ? <Results data={data} filtered={hasActiveFilters(params)} /> : null}
      {data ? (
        <Pagination
          page={currentPage(params)}
          limit={PAGE_SIZE}
          total={data.total}
          onPage={(page) => onChange('page', String(page))}
        />
      ) : null}
    </div>
  );
}

export { LibraryPage };

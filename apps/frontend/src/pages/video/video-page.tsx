import type { VideoDetails } from '@platform/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Link, useParams } from 'react-router';

import { ApiError } from '../../api/http-client';
import { getVideo, recordView } from '../../api/videos-api';
import { EmptyState, ErrorMessage, Spinner } from '../../components/feedback';
import { ProgressBar } from '../../components/progress-bar';
import { describeStatus, isSettled, overallProgress } from '../../lib/video-status';
import { HlsPlayer } from './hls-player';
import { JobList } from './job-list';
import { DeleteButton, DownloadButtons } from './video-actions';
import { VideoDetailsPanel } from './video-details-panel';
import { VideoTitle } from './video-title';

const POLL_MS = 3000;

function NotReady({ video }: { readonly video: VideoDetails }): ReactElement {
  const failed = video.status === 'FAILED';

  return (
    <div className="flex aspect-video flex-col items-center justify-center gap-4 rounded-xl bg-slate-900 px-8 text-center text-white">
      <p className="text-lg font-medium">{describeStatus(video.status)}</p>
      {failed ? (
        <p className="text-sm text-slate-300">Retry the failed step from the processing panel.</p>
      ) : (
        <div className="w-full max-w-sm space-y-2">
          <ProgressBar value={overallProgress(video)} label="Overall progress" />
          <p className="text-sm text-slate-300">
            {overallProgress(video)}% · this page updates by itself
          </p>
        </div>
      )}
    </div>
  );
}

async function countView(videoId: string, queryClient: QueryClient): Promise<void> {
  try {
    await recordView(videoId);
    await queryClient.invalidateQueries({ queryKey: ['video', videoId] });
  } catch {
    return;
  }
}

function VideoView({ video }: { readonly video: VideoDetails }): ReactElement {
  const queryClient = useQueryClient();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        {video.streamUrl ? (
          <HlsPlayer
            src={video.streamUrl}
            poster={video.thumbnailUrl}
            onFirstPlay={() => void countView(video.id, queryClient)}
          />
        ) : (
          <NotReady video={video} />
        )}
        <VideoTitle key={video.title} video={video} />
        <DownloadButtons video={video} />
      </div>
      <aside className="space-y-5">
        <VideoDetailsPanel video={video} />
        <JobList video={video} />
        <DeleteButton video={video} />
      </aside>
    </div>
  );
}

function VideoPage(): ReactElement {
  const { id = '' } = useParams();
  const { data, error, isPending } = useQuery({
    queryKey: ['video', id],
    queryFn: ({ signal }) => getVideo(id, signal),
    refetchInterval: (query) =>
      query.state.data && isSettled(query.state.data.status) ? false : POLL_MS,
  });

  if (isPending) {
    return <Spinner label="Loading video" />;
  }

  if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
    return (
      <EmptyState title="Video not found">
        <Link to="/" className="btn-primary">
          Back to library
        </Link>
      </EmptyState>
    );
  }

  return error || !data ? <ErrorMessage error={error} /> : <VideoView video={data} />;
}

export { VideoPage };

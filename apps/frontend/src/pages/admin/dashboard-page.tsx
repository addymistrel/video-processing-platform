import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { getJobStats } from '../../api/jobs-api';
import { getVideoStats } from '../../api/videos-api';
import { ErrorMessage, Spinner } from '../../components/feedback';
import { StepTimesPanel, VideoStatusPanel } from './breakdown-panels';
import { JobsSection } from './jobs-section';
import { JobTiles, VideoTiles } from './overview-tiles';

const POLL_MS = 10_000;

function DashboardHeader(): ReactElement {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-slate-500">Library, processing and queue health · every 10 s</p>
      </div>
      <Link to="/" className="btn-secondary">
        Browse all videos
      </Link>
    </div>
  );
}

function DashboardPage(): ReactElement {
  const videoStats = useQuery({
    queryKey: ['video-stats'],
    queryFn: ({ signal }) => getVideoStats(signal),
    refetchInterval: POLL_MS,
  });
  const jobStats = useQuery({
    queryKey: ['job-stats'],
    queryFn: ({ signal }) => getJobStats(signal),
    refetchInterval: POLL_MS,
  });
  const error = videoStats.error ?? jobStats.error;

  return (
    <div className="space-y-6">
      <DashboardHeader />
      {error ? <ErrorMessage error={error} /> : null}
      {videoStats.isPending || jobStats.isPending ? <Spinner label="Loading stats" /> : null}
      {videoStats.data ? <VideoTiles stats={videoStats.data} /> : null}
      {jobStats.data ? <JobTiles stats={jobStats.data} /> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {videoStats.data ? <VideoStatusPanel stats={videoStats.data} /> : null}
        {jobStats.data ? <StepTimesPanel stats={jobStats.data} /> : null}
      </div>
      <JobsSection />
    </div>
  );
}

export { DashboardPage };

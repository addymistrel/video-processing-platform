import type { VideoSummary } from '@platform/contracts';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { VideoCard } from '../src/pages/library/video-card';

const VIDEO: VideoSummary = {
  id: '6f1c2b1e-1b4a-4c55-9d1f-0a1b2c3d4e5f',
  ownerId: '0e1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  title: 'Holiday in the mountains',
  status: 'READY',
  sizeBytes: 25 * 1024 ** 2,
  durationSeconds: 125,
  width: 1920,
  height: 1080,
  viewCount: 1200,
  downloadCount: 3,
  thumbnailUrl: '/thumbnails/6f1c2b1e-1b4a-4c55-9d1f-0a1b2c3d4e5f.jpg',
  streamUrl: '/streams/6f1c2b1e-1b4a-4c55-9d1f-0a1b2c3d4e5f/master.m3u8',
  createdAt: '2026-12-01T10:00:00.000Z',
};

function renderCard(video: VideoSummary): void {
  render(
    <MemoryRouter>
      <VideoCard video={video} />
    </MemoryRouter>,
  );
}

describe('VideoCard', () => {
  afterEach(cleanup);

  it('links to the video and shows its details', () => {
    renderCard(VIDEO);

    expect(screen.getByRole('link').getAttribute('href')).toBe(`/videos/${VIDEO.id}`);
    expect(screen.getByText('Holiday in the mountains')).toBeDefined();
    expect(screen.getByText('2:05')).toBeDefined();
    expect(screen.getByText(/1080p · 25 MB · 1.2K views/)).toBeDefined();
  });

  it('shows the status while the video is not ready', () => {
    renderCard({ ...VIDEO, status: 'PROCESSING', thumbnailUrl: null, durationSeconds: null });

    expect(screen.getByText('Processing')).toBeDefined();
    expect(screen.getByText('Preparing preview…')).toBeDefined();
  });
});

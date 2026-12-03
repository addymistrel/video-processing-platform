import type { Download, JobRetry, Rendition, VideoDetails, VideoPage } from '@platform/contracts';

import { request } from './http-client';

function videoPath(id: string): string {
  return `/api/v1/videos/${encodeURIComponent(id)}`;
}

function listVideos(query: URLSearchParams, signal?: AbortSignal): Promise<VideoPage> {
  const search = query.toString();

  return request<VideoPage>(`/api/v1/videos${search ? `?${search}` : ''}`, { signal });
}

function getVideo(id: string, signal?: AbortSignal): Promise<VideoDetails> {
  return request<VideoDetails>(videoPath(id), { signal });
}

function renameVideo(id: string, title: string): Promise<VideoDetails> {
  return request<VideoDetails>(videoPath(id), { method: 'PATCH', body: { title } });
}

function deleteVideo(id: string): Promise<void> {
  return request<void>(videoPath(id), { method: 'DELETE' });
}

function recordView(id: string): Promise<void> {
  return request<void>(`${videoPath(id)}/views`, { method: 'POST' });
}

function createDownload(id: string, rendition?: Rendition): Promise<Download> {
  return request<Download>(`${videoPath(id)}/downloads`, {
    method: 'POST',
    body: rendition ? { rendition } : {},
  });
}

function retryJob(jobId: string): Promise<JobRetry> {
  return request<JobRetry>(`/api/v1/jobs/${encodeURIComponent(jobId)}/retries`, {
    method: 'POST',
  });
}

export { createDownload, deleteVideo, getVideo, listVideos, recordView, renameVideo, retryJob };

import type { Rendition } from '@platform/contracts';

const MAX_FILENAME_LENGTH = 120;

function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, MAX_FILENAME_LENGTH);

  return cleaned.length > 0 ? cleaned : 'video';
}

function originalObjectKey(videoId: string, filename: string): string {
  return `${videoId}/${sanitizeFilename(filename)}`;
}

function thumbnailObjectKey(videoId: string): string {
  return `${videoId}/thumbnail.jpg`;
}

function hlsPrefix(videoId: string): string {
  return `${videoId}/hls`;
}

function masterPlaylistKey(videoId: string): string {
  return `${hlsPrefix(videoId)}/master.m3u8`;
}

function renditionPrefix(videoId: string, rendition: Rendition): string {
  return `${hlsPrefix(videoId)}/${rendition}`;
}

function renditionFileKey(videoId: string, rendition: Rendition): string {
  return `${videoId}/renditions/${rendition}.mp4`;
}

function renditionPlaylistKey(videoId: string, rendition: Rendition): string {
  return `${renditionPrefix(videoId, rendition)}/index.m3u8`;
}

export {
  hlsPrefix,
  masterPlaylistKey,
  originalObjectKey,
  renditionFileKey,
  renditionPlaylistKey,
  renditionPrefix,
  sanitizeFilename,
  thumbnailObjectKey,
};

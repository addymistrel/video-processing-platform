const MAX_PARALLEL_UPLOADS = 3;
const MAX_FILE_BYTES = 10 * 1024 ** 3;
const VIDEO_EXTENSIONS = /\.(mp4|m4v|mov|mkv|webm|avi|wmv|flv|mpe?g|3gp|ts|mts)$/i;

type UploadPhase = 'waiting' | 'uploading' | 'processing' | 'ready' | 'failed';

interface UploadItem {
  readonly key: string;
  readonly file: File;
  readonly phase: UploadPhase;
  readonly progress: number;
  readonly videoId?: string;
  readonly error?: string;
}

type UploadAction =
  | { readonly type: 'add'; readonly items: readonly UploadItem[] }
  | { readonly type: 'start'; readonly key: string }
  | { readonly type: 'progress'; readonly key: string; readonly progress: number }
  | { readonly type: 'uploaded'; readonly key: string; readonly videoId: string }
  | {
      readonly type: 'settled';
      readonly key: string;
      readonly ready: boolean;
      readonly error?: string;
    }
  | { readonly type: 'fail'; readonly key: string; readonly error: string }
  | { readonly type: 'remove'; readonly key: string };

function rejectionReason(file: File): string | null {
  if (!file.type.startsWith('video/') && !VIDEO_EXTENSIONS.test(file.name)) {
    return 'Not a video file';
  }

  if (file.size === 0) {
    return 'The file is empty';
  }

  return file.size > MAX_FILE_BYTES ? 'Larger than the 10 GB limit' : null;
}

function createItems(files: readonly File[], keyFor: (file: File) => string): UploadItem[] {
  return files.map((file) => {
    const error = rejectionReason(file);

    return error
      ? { key: keyFor(file), file, phase: 'failed', progress: 0, error }
      : { key: keyFor(file), file, phase: 'waiting', progress: 0 };
  });
}

function update(
  items: readonly UploadItem[],
  key: string,
  change: Partial<UploadItem>,
): UploadItem[] {
  return items.map((item) => (item.key === key ? { ...item, ...change } : item));
}

function uploadReducer(items: readonly UploadItem[], action: UploadAction): readonly UploadItem[] {
  switch (action.type) {
    case 'add':
      return [...items, ...action.items];
    case 'start':
      return update(items, action.key, { phase: 'uploading', progress: 0 });
    case 'progress':
      return update(items, action.key, { progress: action.progress });
    case 'uploaded':
      return update(items, action.key, {
        phase: 'processing',
        progress: 100,
        videoId: action.videoId,
      });
    case 'settled':
      return update(items, action.key, {
        phase: action.ready ? 'ready' : 'failed',
        error: action.error,
      });
    case 'fail':
      return update(items, action.key, { phase: 'failed', error: action.error });
    case 'remove':
      return items.filter((item) => item.key !== action.key);
  }
}

function nextToStart(items: readonly UploadItem[], limit = MAX_PARALLEL_UPLOADS): UploadItem[] {
  const running = items.filter((item) => item.phase === 'uploading').length;

  return items.filter((item) => item.phase === 'waiting').slice(0, Math.max(0, limit - running));
}

export { createItems, MAX_PARALLEL_UPLOADS, nextToStart, rejectionReason, uploadReducer };

export type { UploadAction, UploadItem, UploadPhase };

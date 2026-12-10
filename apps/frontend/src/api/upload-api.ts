import type { CreateUploadsResponse, Upload } from '@platform/contracts';

import { ApiError } from './api-error';
import { api } from './http-client';

interface UploadOptions {
  readonly file: File;
  readonly onProgress: (percent: number) => void;
  readonly signal?: AbortSignal;
}

async function uploadVideo({ file, onProgress, signal }: UploadOptions): Promise<Upload> {
  const form = new FormData();

  form.append('files', file, file.name);

  const { data } = await api.post<CreateUploadsResponse>('/api/v1/uploads', form, {
    signal,
    timeout: 0,
    onUploadProgress: (event) => {
      if (event.total) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    },
  });
  const upload = data.uploads[0];

  if (!upload) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The upload response had no video');
  }

  return upload;
}

export { uploadVideo };

export type { UploadOptions };

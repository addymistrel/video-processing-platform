import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef } from 'react';

import { errorMessage } from '../../api/http-client';
import { uploadVideo } from '../../api/upload-api';
import type { UploadAction, UploadItem } from '../../lib/upload-queue';
import { createItems, nextToStart, uploadReducer } from '../../lib/upload-queue';

interface UploadQueue {
  readonly items: readonly UploadItem[];
  readonly addFiles: (files: readonly File[]) => void;
  readonly remove: (key: string) => void;
  readonly settle: (key: string, ready: boolean, error?: string) => void;
}

let sequence = 0;

function nextKey(file: File): string {
  sequence += 1;

  return `${sequence}-${file.name}-${file.size}`;
}

function useUploadRunner(
  items: readonly UploadItem[],
  dispatch: (action: UploadAction) => void,
  controllers: Map<string, AbortController>,
): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    nextToStart(items).forEach((item) => {
      const controller = new AbortController();

      controllers.set(item.key, controller);
      dispatch({ type: 'start', key: item.key });
      uploadVideo({
        file: item.file,
        signal: controller.signal,
        onProgress: (progress) => dispatch({ type: 'progress', key: item.key, progress }),
      })
        .then((upload) => {
          dispatch({ type: 'uploaded', key: item.key, videoId: upload.id });
          void queryClient.invalidateQueries({ queryKey: ['videos'] });
        })
        .catch((error: unknown) =>
          dispatch({ type: 'fail', key: item.key, error: errorMessage(error) }),
        )
        .finally(() => controllers.delete(item.key));
    });
  }, [items, dispatch, controllers, queryClient]);
}

function useUploadQueue(): UploadQueue {
  const [items, dispatch] = useReducer(uploadReducer, []);
  const controllers = useRef(new Map<string, AbortController>()).current;

  useUploadRunner(items, dispatch, controllers);
  useEffect(() => () => controllers.forEach((controller) => controller.abort()), [controllers]);

  const addFiles = useCallback(
    (files: readonly File[]) => dispatch({ type: 'add', items: createItems(files, nextKey) }),
    [],
  );
  const remove = useCallback(
    (key: string) => {
      controllers.get(key)?.abort();
      dispatch({ type: 'remove', key });
    },
    [controllers],
  );
  const settle = useCallback(
    (key: string, ready: boolean, error?: string) =>
      dispatch({ type: 'settled', key, ready, error }),
    [],
  );

  return { items, addFiles, remove, settle };
}

export { useUploadQueue };

export type { UploadQueue };

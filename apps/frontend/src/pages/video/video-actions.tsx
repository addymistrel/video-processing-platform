import type { Rendition, VideoDetails } from '@platform/contracts';
import type { UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { createDownload, deleteVideo } from '../../api/videos-api';
import { ErrorMessage } from '../../components/feedback';

const BUSY_STATUSES = new Set(['UPLOADING', 'UPLOADED', 'PROCESSING']);

type DownloadMutation = UseMutationResult<unknown, Error, Rendition | undefined>;

function useDownload(videoId: string): DownloadMutation {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (rendition?: Rendition) => createDownload(videoId, rendition),
    onSuccess: (link) => {
      window.location.assign(link.url);
      void queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    },
  });
}

function DownloadButtons({ video }: { readonly video: VideoDetails }): ReactElement {
  const download = useDownload(video.id);
  const targets: [Rendition | undefined, string][] = [
    [undefined, 'Download original'],
    ...video.renditions.map((item): [Rendition, string] => [
      item.rendition,
      `${item.rendition} MP4`,
    ]),
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {targets.map(([rendition, label]) => (
          <button
            key={label}
            type="button"
            className="btn-secondary"
            disabled={download.isPending || video.status === 'UPLOADING'}
            onClick={() => download.mutate(rendition)}
          >
            {label}
          </button>
        ))}
      </div>
      {download.error ? <ErrorMessage error={download.error} /> : null}
    </div>
  );
}

function useDeleteVideo(videoId: string): UseMutationResult<void, Error, void> {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: () => deleteVideo(videoId),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['video', videoId] });
      await queryClient.invalidateQueries({ queryKey: ['videos'] });
      await navigate('/');
    },
  });
}

function DeleteButton({ video }: { readonly video: VideoDetails }): ReactElement {
  const remove = useDeleteVideo(video.id);
  const busy = BUSY_STATUSES.has(video.status);

  const onClick = (): void => {
    if (window.confirm(`Delete "${video.title}" and all of its files? This cannot be undone.`)) {
      remove.mutate();
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        className="btn-danger"
        disabled={remove.isPending || busy}
        onClick={onClick}
        title={busy ? 'Wait until processing finishes' : undefined}
      >
        {remove.isPending ? 'Deleting…' : 'Delete video'}
      </button>
      {remove.error ? <ErrorMessage error={remove.error} /> : null}
    </div>
  );
}

export { DeleteButton, DownloadButtons };

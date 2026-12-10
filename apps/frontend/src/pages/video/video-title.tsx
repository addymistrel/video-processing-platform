import type { VideoDetails } from '@platform/contracts';
import type { UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FormEvent, ReactElement } from 'react';
import { useState } from 'react';

import { renameVideo } from '../../api/videos-api';
import { ErrorMessage } from '../../components/feedback';
import { StatusBadge } from '../../components/status-badge';

const MAX_TITLE_LENGTH = 200;

interface TitleEditorProps {
  readonly video: VideoDetails;
  readonly onDone: () => void;
}

function useRename(
  videoId: string,
  onDone: () => void,
): UseMutationResult<VideoDetails, Error, string> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (next: string) => renameVideo(videoId, next),
    onSuccess: (updated) => {
      queryClient.setQueryData(['video', videoId], updated);
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
      onDone();
    },
  });
}

function TitleEditor({ video, onDone }: TitleEditorProps): ReactElement {
  const [title, setTitle] = useState(video.title);
  const rename = useRename(video.id, onDone);

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    rename.mutate(title.trim());
  };

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <div className="flex gap-2">
        <input
          className="field text-lg font-semibold"
          value={title}
          maxLength={MAX_TITLE_LENGTH}
          onChange={(event) => setTitle(event.target.value)}
          aria-label="Video title"
          autoFocus
          required
        />
        <button type="submit" className="btn-primary" disabled={rename.isPending || !title.trim()}>
          Save
        </button>
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
      {rename.error ? <ErrorMessage error={rename.error} /> : null}
    </form>
  );
}

function VideoTitle({ video }: { readonly video: VideoDetails }): ReactElement {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return <TitleEditor video={video} onDone={() => setEditing(false)} />;
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-semibold break-all">{video.title}</h1>
      <StatusBadge status={video.status} />
      <button
        type="button"
        className="text-sm font-medium text-indigo-600 hover:underline"
        onClick={() => setEditing(true)}
      >
        Rename
      </button>
    </div>
  );
}

export { VideoTitle };

import type { ReactElement } from 'react';

import { MAX_PARALLEL_UPLOADS } from '../../lib/upload-queue';
import { DropZone } from './drop-zone';
import { UploadRow } from './upload-row';
import { useUploadQueue } from './use-upload-queue';

function UploadPage(): ReactElement {
  const { items, addFiles, remove, settle } = useUploadQueue();
  const active = items.filter((item) => item.phase === 'uploading' || item.phase === 'waiting');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Upload videos</h1>
        <p className="text-sm text-slate-500">
          Files upload {MAX_PARALLEL_UPLOADS} at a time. Each one is then probed, given a thumbnail,
          transcoded to 1080p, 720p and 480p and packaged for streaming.
        </p>
      </div>
      <DropZone onFiles={addFiles} />
      {active.length > 0 ? (
        <p className="text-sm text-amber-700">Keep this tab open until the uploads finish.</p>
      ) : null}
      {items.length > 0 ? (
        <ul className="space-y-3">
          {items.map((item) => (
            <UploadRow key={item.key} item={item} onRemove={remove} onSettled={settle} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export { UploadPage };

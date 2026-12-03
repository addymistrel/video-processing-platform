import type { ReactElement } from 'react';
import { useRef } from 'react';

import type { HlsState } from './use-hls';
import { AUTO_LEVEL, useHls } from './use-hls';

interface HlsPlayerProps {
  readonly src: string;
  readonly poster: string | null;
  readonly onFirstPlay: () => void;
}

function QualityPicker({ hls }: { readonly hls: HlsState }): ReactElement | null {
  if (hls.levels.length === 0) {
    return null;
  }

  const autoLabel = hls.playing && hls.selected === AUTO_LEVEL ? `Auto (${hls.playing})` : 'Auto';

  return (
    <label className="flex items-center gap-2 text-sm text-slate-600">
      Quality
      <select
        className="field w-auto py-1"
        value={hls.selected}
        onChange={(event) => hls.select(Number(event.target.value))}
      >
        <option value={AUTO_LEVEL}>{autoLabel}</option>
        {hls.levels.map((level) => (
          <option key={level.index} value={level.index}>
            {level.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function useOnce(callback: () => void): () => void {
  const done = useRef(false);

  return () => {
    if (!done.current) {
      done.current = true;
      callback();
    }
  };
}

function HlsPlayer({ src, poster, onFirstPlay }: HlsPlayerProps): ReactElement {
  const video = useRef<HTMLVideoElement>(null);
  const hls = useHls(video, src);
  const onPlay = useOnce(onFirstPlay);

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl bg-black">
        <video
          ref={video}
          controls
          playsInline
          poster={poster ?? undefined}
          onPlay={onPlay}
          className="aspect-video w-full"
        />
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs text-slate-500">
          {hls.error ?? 'Adaptive HLS stream: quality follows your connection on Auto.'}
        </span>
        <QualityPicker hls={hls} />
      </div>
    </div>
  );
}

export { HlsPlayer };

import type Hls from 'hls.js';
import type { RefObject } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const AUTO_LEVEL = -1;
const HLS_MIME_TYPE = 'application/vnd.apple.mpegurl';

type HlsClass = typeof Hls;

interface QualityLevel {
  readonly index: number;
  readonly label: string;
}

interface HlsState {
  readonly levels: readonly QualityLevel[];
  readonly selected: number;
  readonly playing: string | null;
  readonly error: string | null;
  readonly select: (index: number) => void;
}

type PlayerState = Omit<HlsState, 'select'>;
type StateUpdate = (change: Partial<PlayerState>) => void;

const INITIAL_STATE: PlayerState = { levels: [], selected: AUTO_LEVEL, playing: null, error: null };

function attachHls(
  hlsClass: HlsClass,
  video: HTMLVideoElement,
  src: string,
  update: StateUpdate,
): Hls {
  const hls = new hlsClass({ capLevelToPlayerSize: true });

  hls.on(hlsClass.Events.MANIFEST_PARSED, (_event, data) => {
    update({
      levels: data.levels
        .map((level, index) => ({ index, label: `${level.height}p` }))
        .sort((a, b) => parseInt(b.label, 10) - parseInt(a.label, 10)),
    });
  });
  hls.on(hlsClass.Events.LEVEL_SWITCHED, (_event, data) => {
    const height = hls.levels[data.level]?.height;

    update({ playing: height ? `${height}p` : null });
  });
  hls.on(hlsClass.Events.ERROR, (_event, data) => {
    if (data.fatal) {
      update({ error: 'The stream could not be played' });
    }
  });
  hls.loadSource(src);
  hls.attachMedia(video);

  return hls;
}

async function startPlayer(
  video: HTMLVideoElement,
  src: string,
  update: StateUpdate,
): Promise<Hls | null> {
  const { default: HlsPlayer } = await import('hls.js');

  if (HlsPlayer.isSupported()) {
    return attachHls(HlsPlayer, video, src, update);
  }

  video.src = video.canPlayType(HLS_MIME_TYPE) ? src : '';

  return null;
}

function useHls(video: RefObject<HTMLVideoElement | null>, src: string): HlsState {
  const hlsRef = useRef<Hls | null>(null);
  const [state, setState] = useState<PlayerState>(INITIAL_STATE);

  useEffect(() => {
    const element = video.current;
    let cancelled = false;

    if (element) {
      void startPlayer(element, src, (change) => setState((now) => ({ ...now, ...change }))).then(
        (hls) => (cancelled ? hls?.destroy() : (hlsRef.current = hls)),
      );
    }

    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [video, src]);

  const select = useCallback((index: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = index;
    }

    setState((current) => ({ ...current, selected: index }));
  }, []);

  return { ...state, select };
}

export { AUTO_LEVEL, useHls };

export type { HlsState, QualityLevel };

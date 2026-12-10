interface LatestRequest {
  readonly signal: AbortSignal;
  readonly release: () => void;
}

const inFlight = new Map<string, AbortController>();

function startLatest(key: string, external?: AbortSignal): LatestRequest {
  inFlight.get(key)?.abort();

  const controller = new AbortController();

  inFlight.set(key, controller);

  return {
    signal: external ? AbortSignal.any([external, controller.signal]) : controller.signal,
    release: () => {
      if (inFlight.get(key) === controller) {
        inFlight.delete(key);
      }
    },
  };
}

function abortAll(): void {
  inFlight.forEach((controller) => controller.abort());
  inFlight.clear();
}

export { abortAll, startLatest };

export type { LatestRequest };

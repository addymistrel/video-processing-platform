import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkerPool } from '../src/transfers/worker-pool.js';

interface Gate {
  readonly promise: Promise<void>;
  readonly open: () => void;
}

function gate(): Gate {
  let open = (): void => undefined;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });

  return { promise, open };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('WorkerPool', () => {
  it('starts with the minimum number of workers', () => {
    const pool = new WorkerPool({ minWorkers: 2, maxWorkers: 5, idleTimeoutMs: 1000 });

    expect(pool.stats()).toEqual({ workers: 2, busy: 0, queued: 0 });
    pool.close();
  });

  it('scales up to the maximum under load and queues the rest', async () => {
    const pool = new WorkerPool({ minWorkers: 1, maxWorkers: 3, idleTimeoutMs: 1000 });
    const blocker = gate();
    const tasks = Array.from({ length: 5 }, () => pool.run(() => blocker.promise));

    await Promise.resolve();

    expect(pool.stats()).toEqual({ workers: 3, busy: 3, queued: 2 });

    blocker.open();
    await Promise.all(tasks);
    pool.close();
  });

  it('shrinks back to the minimum after the idle timeout', async () => {
    vi.useFakeTimers();

    const pool = new WorkerPool({ minWorkers: 1, maxWorkers: 4, idleTimeoutMs: 500 });

    await Promise.all(Array.from({ length: 4 }, () => pool.run(async () => undefined)));

    expect(pool.stats().workers).toBe(4);

    await vi.advanceTimersByTimeAsync(600);

    expect(pool.stats().workers).toBe(1);
    pool.close();
  });

  it('passes results and errors back to the caller', async () => {
    const pool = new WorkerPool({ minWorkers: 1, maxWorkers: 1, idleTimeoutMs: 1000 });

    await expect(pool.run(async () => 42)).resolves.toBe(42);
    await expect(pool.run(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(pool.run(async () => 'still working')).resolves.toBe('still working');
    pool.close();
  });

  it('rejects new work after it is closed', async () => {
    const pool = new WorkerPool({ minWorkers: 1, maxWorkers: 1, idleTimeoutMs: 1000 });

    pool.close();

    await expect(pool.run(async () => 1)).rejects.toThrow('closed');
  });
});

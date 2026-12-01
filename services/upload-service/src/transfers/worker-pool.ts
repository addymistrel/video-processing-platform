interface WorkerPoolOptions {
  readonly minWorkers: number;
  readonly maxWorkers: number;
  readonly idleTimeoutMs: number;
}

interface WorkerPoolStats {
  readonly workers: number;
  readonly busy: number;
  readonly queued: number;
}

type QueuedTask = () => Promise<void>;
type Waiter = (task: QueuedTask | null) => void;

class WorkerPool {
  private readonly queue: QueuedTask[] = [];
  private readonly waiters: Waiter[] = [];
  private workers = 0;
  private busy = 0;
  private closed = false;

  public constructor(private readonly options: WorkerPoolOptions) {
    for (let index = 0; index < options.minWorkers; index += 1) {
      this.startWorker(true);
    }
  }

  public run<T>(task: () => Promise<T>): Promise<T> {
    if (this.closed) {
      return Promise.reject(new Error('Worker pool is closed'));
    }

    return new Promise<T>((resolve, reject) => {
      this.dispatch(() => task().then(resolve, reject));
    });
  }

  public stats(): WorkerPoolStats {
    return { workers: this.workers, busy: this.busy, queued: this.queue.length };
  }

  public close(): void {
    this.closed = true;

    for (const waiter of this.waiters.splice(0)) {
      waiter(null);
    }
  }

  private dispatch(task: QueuedTask): void {
    const idleWorker = this.waiters.shift();

    if (idleWorker) {
      idleWorker(task);
      return;
    }

    this.queue.push(task);

    if (this.workers < this.options.maxWorkers) {
      this.startWorker(false);
    }
  }

  private startWorker(permanent: boolean): void {
    this.workers += 1;
    void this.work(permanent);
  }

  private async work(permanent: boolean): Promise<void> {
    for (;;) {
      const task = this.queue.shift() ?? (await this.waitForTask(permanent));

      if (!task) {
        break;
      }

      this.busy += 1;
      await task();
      this.busy -= 1;
    }

    this.workers -= 1;
  }

  private removeWaiter(waiter: Waiter): void {
    const index = this.waiters.indexOf(waiter);

    if (index >= 0) {
      this.waiters.splice(index, 1);
    }
  }

  private waitForTask(permanent: boolean): Promise<QueuedTask | null> {
    if (this.closed) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      const timer = permanent
        ? undefined
        : setTimeout(() => {
            this.removeWaiter(waiter);
            resolve(null);
          }, this.options.idleTimeoutMs);
      const waiter: Waiter = (task) => {
        clearTimeout(timer);
        resolve(task);
      };

      timer?.unref();
      this.waiters.push(waiter);
    });
  }
}

export { WorkerPool };

export type { WorkerPoolOptions, WorkerPoolStats };

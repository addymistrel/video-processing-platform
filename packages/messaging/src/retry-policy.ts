const DEFAULT_MAX_ATTEMPTS = 3;

class NonRetryableJobError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'NonRetryableJobError';
  }
}

type RetryDecision =
  | { readonly action: 'retry'; readonly nextAttempt: number }
  | { readonly action: 'dead'; readonly reason: string };

interface RetryInput {
  readonly attempt: number;
  readonly maxAttempts: number;
  readonly error: unknown;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function decideRetry(input: RetryInput): RetryDecision {
  const reason = describeError(input.error);

  if (input.error instanceof NonRetryableJobError) {
    return { action: 'dead', reason };
  }

  const nextAttempt = input.attempt + 1;

  if (nextAttempt >= input.maxAttempts) {
    return { action: 'dead', reason };
  }

  return { action: 'retry', nextAttempt };
}

export { decideRetry, DEFAULT_MAX_ATTEMPTS, describeError, NonRetryableJobError };

export type { RetryDecision, RetryInput };

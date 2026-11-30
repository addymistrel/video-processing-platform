import { describe, expect, it } from 'vitest';

import { decideRetry, NonRetryableJobError } from '../src/index.js';

describe('decideRetry', () => {
  it('retries with the next attempt while attempts remain', () => {
    const decision = decideRetry({ attempt: 0, maxAttempts: 3, error: new Error('boom') });

    expect(decision).toEqual({ action: 'retry', nextAttempt: 1 });
  });

  it('dead-letters once the last attempt has failed', () => {
    const decision = decideRetry({ attempt: 2, maxAttempts: 3, error: new Error('still broken') });

    expect(decision).toEqual({ action: 'dead', reason: 'still broken' });
  });

  it('dead-letters immediately for non-retryable errors', () => {
    const decision = decideRetry({
      attempt: 0,
      maxAttempts: 3,
      error: new NonRetryableJobError('corrupt input'),
    });

    expect(decision).toEqual({ action: 'dead', reason: 'corrupt input' });
  });

  it('describes non-error throwables', () => {
    const decision = decideRetry({ attempt: 0, maxAttempts: 1, error: 'plain string' });

    expect(decision).toEqual({ action: 'dead', reason: 'plain string' });
  });
});

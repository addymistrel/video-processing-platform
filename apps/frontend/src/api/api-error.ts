import axios from 'axios';

interface ErrorBody {
  readonly error?: { readonly code?: string; readonly message?: string };
}

class ApiError extends Error {
  public constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isCancelledRequest(error: unknown): boolean {
  return axios.isCancel(error);
}

function toApiError(error: unknown): unknown {
  if (error instanceof ApiError || isCancelledRequest(error) || !axios.isAxiosError(error)) {
    return error;
  }

  if (!error.response) {
    return new ApiError(0, 'NETWORK_ERROR', 'Network error: the server could not be reached');
  }

  const { status, data } = error.response;
  const body = (data ?? {}) as ErrorBody;

  return new ApiError(
    status,
    body.error?.code ?? 'HTTP_ERROR',
    body.error?.message ?? `Request failed with status ${status}`,
  );
}

function errorMessage(error: unknown): string {
  if (isCancelledRequest(error)) {
    return 'Request cancelled';
  }

  return error instanceof Error ? error.message : 'Something went wrong';
}

export { ApiError, errorMessage, isCancelledRequest, toApiError };

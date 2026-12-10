const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

// One invalid field in a VALIDATION_ERROR (see FieldCode in apps/api/src/errors.ts).
export interface ApiFieldError {
  code: string;
  message: string;
  params?: Record<string, unknown>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, ApiFieldError> = {},
  ) {
    super(message);
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: { fields?: Record<string, ApiFieldError> } };
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!BASE_URL) throw new ApiError(0, 'CONFIG', 'NEXT_PUBLIC_API_URL is not set.');
  const { method = 'GET', body } = options;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include', // send the session cookie to the API on its other port
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the API. Is it running?');
  }

  // Session missing or expired: back to the login page (a full load also drops cached data).
  // Not for /auth/* calls: a failed login must show its error instead.
  if (res.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined') {
    // A full page load on purpose: api() runs outside React, and it also clears the query cache.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }
  if (res.status === 204) return undefined as T;
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (json as ErrorBody | null)?.error;
    throw new ApiError(
      res.status,
      error?.code ?? 'UNKNOWN',
      error?.message ?? `Request failed (${res.status})`,
      error?.details?.fields,
    );
  }
  return json as T;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}

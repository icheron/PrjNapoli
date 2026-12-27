export const API_BASE = '/api/v1';

export class ApiError extends Error {
  public code: string;
  public details?: any;
  public statusCode: number;

  constructor(message: string, code = 'ERROR', statusCode = 500, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include' // Send cookies
  });

  if (res.status === 204) {
    return {} as T;
  }

  // Handle binary PDF responses
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/pdf')) {
    const blob = await res.blob();
    return blob as unknown as T;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errMessage = data?.error?.message || data?.message || `Request failed with status ${res.status}`;
    const errCode = data?.error?.code || 'API_ERROR';
    throw new ApiError(errMessage, errCode, res.status, data?.error?.details);
  }

  return data;
}

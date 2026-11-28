export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors?: Array<{ field?: string; message: string }>;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    errors?: Array<{ field?: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export interface ApiResult<T> {
  success: boolean;
  message?: string;
  warning?: string;
  data: T;
  categories?: string[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface RequestOptions extends RequestInit {
  attemptToken?: string;
  resultToken?: string;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiResult<T>> {
  const { attemptToken, resultToken, headers: customHeaders, ...rest } = options;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(customHeaders as Record<string, string>),
  };

  if (attemptToken) {
    headers['x-attempt-token'] = attemptToken;
  }
  if (resultToken) {
    headers['x-result-token'] = resultToken;
  }

  const storedToken =
    typeof window !== 'undefined' ? window.sessionStorage.getItem('auth_token') : null;
  if (storedToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${storedToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: 'include',
      headers,
      ...rest,
    });
  } catch {
    throw new ApiError('Unable to reach server. Check your connection and try again.', 0, 'NETWORK_ERROR');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : { success: false, message: await response.text() };

  if (!response.ok || payload.success === false) {
    throw new ApiError(
      payload.message || 'Request failed. Please try again.',
      response.status,
      payload.code || 'REQUEST_FAILED',
      payload.errors
    );
  }

  return payload as ApiResult<T>;
}

export async function apiDownloadFile(path: string, fallbackFilename: string): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  const storedToken =
    typeof window !== 'undefined' ? window.sessionStorage.getItem('auth_token') : null;
  if (storedToken) {
    headers.Authorization = `Bearer ${storedToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers,
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new ApiError(errPayload.message || 'Export failed.', response.status, 'EXPORT_FAILED');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

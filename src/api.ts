import type {
  ActuatorHealth,
  ApiError,
  BalanceResponse,
  BatchTransferRequest,
  BatchTransferResponse,
  TransferRequest,
  TransferResponse,
} from './types';

export class ApiRequestError extends Error {
  status: number;
  body: ApiError | null;

  constructor(status: number, message: string, body: ApiError | null) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.body = body;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });

  if (!res.ok) {
    let body: ApiError | null = null;
    try {
      body = await parseJson<ApiError>(res);
    } catch {
      body = null;
    }
    const message = body?.error || `Request failed (${res.status})`;
    throw new ApiRequestError(res.status, message, body);
  }

  return parseJson<T>(res);
}

export async function getHealth(): Promise<ActuatorHealth> {
  // Actuator may return 503 when status is DOWN, but the body still contains useful details.
  const res = await fetch('/api/actuator/health', {
    headers: { Accept: 'application/json' },
  });
  const text = await res.text();
  if (!text) {
    if (!res.ok) throw new ApiRequestError(res.status, `Health request failed (${res.status})`, null);
    return {} as ActuatorHealth;
  }
  try {
    return JSON.parse(text) as ActuatorHealth;
  } catch {
    if (!res.ok) throw new ApiRequestError(res.status, `Health request failed (${res.status})`, null);
    throw new ApiRequestError(res.status, 'Invalid health response', null);
  }
}

export function getBalance(address?: string): Promise<BalanceResponse> {
  const q = address && address.trim() ? `?address=${encodeURIComponent(address.trim())}` : '';
  return request<BalanceResponse>(`/api/balance${q}`);
}

export function postTransfer(payload: TransferRequest): Promise<TransferResponse> {
  return request<TransferResponse>('/api/transfer', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function postBatchTransfer(payload: BatchTransferRequest): Promise<BatchTransferResponse> {
  return request<BatchTransferResponse>('/api/transfer/batch', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

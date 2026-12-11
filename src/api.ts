import type {
  ActuatorHealth,
  ApiError,
  BalanceResponse,
  BatchTransferRequest,
  BatchTransferResponse,
  TransferRequest,
  TransferResponse,
} from './types';

// In production (e.g. Vercel) point this at the deployed API via VITE_API_BASE_URL.
// Locally it falls back to /api, which the Vite dev server proxies to http://localhost:8080.
const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '') || '/api';

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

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
  const res = await fetch(apiUrl('/actuator/health'), {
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

export function getBalance(address: string | undefined, chainId: number): Promise<BalanceResponse> {
  const params = new URLSearchParams();
  if (address && address.trim()) params.set('address', address.trim());
  // Always scope balance reads to the chain selected in the header.
  params.set('chainId', String(chainId));
  return request<BalanceResponse>(apiUrl(`/balance?${params.toString()}`));
}

export function postTransfer(to: string, amount: number | string, chainId: number): Promise<TransferResponse> {
  const payload: TransferRequest = { to, amount, chainId };
  return request<TransferResponse>(apiUrl('/transfer'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function postBatchTransfer(
  transfers: BatchTransferRequest['transfers'],
  chainId: number,
): Promise<BatchTransferResponse> {
  const payload: BatchTransferRequest = { transfers, chainId };
  return request<BatchTransferResponse>(apiUrl('/transfer/batch'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

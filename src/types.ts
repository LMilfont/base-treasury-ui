/** Matches EvmSampleController.BalanceResponse */
export interface BalanceResponse {
  address: string;
  network: string;
  chainId: number;
  nativeBalance: number | string;
  usdcBalance: number | string;
}

/** Matches EvmSampleController.TransferRequest */
export interface TransferRequest {
  to: string;
  amount: number | string;
  /** Chain the payout should execute on. */
  chainId: number;
}

/** Matches EvmSampleController.TransferResponse */
export interface TransferResponse {
  transactionHash: string;
  blockNumber: number | string;
  status: string;
}

/** Matches EvmSampleController.BatchTransferRequest */
export interface BatchTransferRequest {
  transfers: Array<Pick<TransferRequest, 'to' | 'amount'>>;
  /** Chain the payouts should execute on. */
  chainId: number;
}

/** Matches EvmSampleController.BatchTransferResultResponse */
export interface BatchTransferResultResponse {
  to: string;
  amount: number | string;
  transactionHash: string | null;
  blockNumber: number | string | null;
  status: string | null;
  success: boolean;
  error: string | null;
}

/** Matches EvmSampleController.BatchTransferResponse */
export interface BatchTransferResponse {
  results: BatchTransferResultResponse[];
}

export interface ApiError {
  error: string;
}

/** Spring Boot Actuator health (SB3 shape with show-details=always) */
export interface HealthComponent {
  status: string;
  details?: Record<string, unknown>;
  components?: Record<string, HealthComponent>;
}

export interface ActuatorHealth {
  status: string;
  components?: Record<string, HealthComponent>;
  details?: Record<string, HealthComponent>;
}

export interface EvmHealthDetails {
  network?: string;
  chainId?: number;
  latestBlock?: number | string;
  rpcUrl?: string;
  rpcEndpoints?: number;
  signerAddress?: string;
}

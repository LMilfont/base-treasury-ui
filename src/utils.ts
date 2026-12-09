import type { ActuatorHealth, EvmHealthDetails } from './types';

export const NETWORKS: Record<number, { name: string; explorer: string; explorerName: string; color: string }> = {
  8453: { name: 'Base Mainnet', explorer: 'https://basescan.org', explorerName: 'BaseScan', color: '#0052FF' },
  84532: { name: 'Base Sepolia', explorer: 'https://sepolia.basescan.org', explorerName: 'BaseScan', color: '#5B8DEF' },
  42793: { name: 'Etherlink Mainnet', explorer: 'https://explorer.etherlink.com', explorerName: 'Etherlink Explorer', color: '#2DD4A8' },
  43114: { name: 'Avalanche C-Chain', explorer: 'https://snowtrace.io', explorerName: 'Snowtrace', color: '#E84142' },
  42220: { name: 'Celo Mainnet', explorer: 'https://celoscan.io', explorerName: 'CeloScan', color: '#35D07F' },
  11142220: { name: 'Celo Sepolia', explorer: 'https://sepolia.celoscan.io', explorerName: 'CeloScan', color: '#7AE0A8' },
  127823: { name: 'Etherlink Shadownet', explorer: 'https://etherlink.com', explorerName: 'Etherlink Explorer', color: '#A7F3D0' },
};

export function getNetwork(chainId?: number) {
  if (chainId == null) return null;
  return NETWORKS[chainId] ?? { name: `Chain ${chainId}`, explorer: '', explorerName: 'Explorer', color: '#6B7280' };
}

export function txExplorerUrl(chainId: number | undefined, hash: string): string | null {
  const net = getNetwork(chainId);
  if (!net || !net.explorer) return null;
  return `${net.explorer}/tx/${hash}`;
}

export function addressExplorerUrl(chainId: number | undefined, address: string): string | null {
  const net = getNetwork(chainId);
  if (!net || !net.explorer) return null;
  return `${net.explorer}/address/${address}`;
}

export function shortHash(value: string, chars = 6): string {
  if (!value) return '';
  if (value.length <= chars * 2 + 2) return value;
  return `${value.slice(0, chars + 2)}…${value.slice(-chars)}`;
}

export function formatAmount(value: number | string | null | undefined, maxDecimals = 6): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return String(value);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  });
}

export function isValidAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value.trim());
}

export function isValidAmount(value: string): boolean {
  if (!value.trim()) return false;
  const n = Number(value);
  return Number.isFinite(n) && n > 0;
}

/**
 * Extract EVM health details from a Spring Boot Actuator health response.
 * Supports SB3 shape (components.evm.details) and falls back to top-level details.
 */
export function extractEvmDetails(health: ActuatorHealth | null): EvmHealthDetails | null {
  if (!health) return null;
  // SB3: components.evm.details
  const comp = health.components?.evm;
  if (comp?.details) return comp.details as EvmHealthDetails;
  // Some setups may nest differently
  if (comp && !comp.details) {
    // maybe the details are directly on the component (non-standard)
    const { status: _s, components: _c, ...rest } = comp as unknown as Record<string, unknown>;
    void _s;
    void _c;
    if ('network' in rest || 'chainId' in rest) return rest as unknown as EvmHealthDetails;
  }
  // Fallback: top-level details
  if (health.details && typeof health.details === 'object') {
    const d = health.details as unknown as EvmHealthDetails;
    if ('network' in d || 'chainId' in d) return d;
  }
  // Fallback: sometimes the health response itself contains the fields
  const anyH = health as unknown as Record<string, unknown>;
  if ('network' in anyH || 'chainId' in anyH) return anyH as unknown as EvmHealthDetails;
  return null;
}

export function parseCsvLine(line: string): { to: string; amount: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  // support comma, semicolon, tab, or whitespace separation
  const parts = trimmed.split(/[\s,;\t]+/).filter(Boolean);
  if (parts.length < 2) return null;
  // handle "address,amount" or "amount,address" (detect which is address)
  let to = parts[0];
  let amount = parts[1];
  if (!to.startsWith('0x') && parts[1].startsWith('0x')) {
    to = parts[1];
    amount = parts[0];
  }
  // strip quotes
  to = to.replace(/^["']|["']$/g, '');
  amount = amount.replace(/^["']|["']$/g, '');
  return { to, amount };
}

export function parseCsv(text: string): { to: string; amount: string }[] {
  return text
    .split(/\r?\n/)
    .map(parseCsvLine)
    .filter((r): r is { to: string; amount: string } => r !== null);
}

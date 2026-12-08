import type { ReactNode } from 'react';
import type { ActuatorHealth, EvmHealthDetails } from '../types';
import { getNetwork, shortHash, addressExplorerUrl } from '../utils';

interface HeaderProps {
  health: ActuatorHealth | null;
  healthError: string | null;
  evm: EvmHealthDetails | null;
  loading: boolean;
  onRefresh: () => void;
}

function StatusPill({ status }: { status: string | undefined }) {
  const up = status === 'UP';
  const down = status === 'DOWN';
  const label = status ?? 'UNKNOWN';
  const cls = up
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : down
      ? 'bg-red-50 text-red-700 ring-red-200'
      : 'bg-amber-50 text-amber-700 ring-amber-200';
  const dot = up ? 'bg-emerald-500' : down ? 'bg-red-500' : 'bg-amber-500';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

function InfoItem({ label, value, mono, href }: { label: string; value: ReactNode; mono?: boolean; href?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={`mt-1 block truncate text-sm text-[#0052ff] hover:underline ${mono ? 'font-mono' : ''}`}
          title={typeof value === 'string' ? value : undefined}
        >
          {value}
        </a>
      ) : (
        <p className={`mt-1 truncate text-sm text-slate-800 ${mono ? 'font-mono' : ''}`} title={typeof value === 'string' ? value : undefined}>
          {value ?? <span className="text-slate-400">—</span>}
        </p>
      )}
    </div>
  );
}

export function Header({ health, healthError, evm, loading, onRefresh }: HeaderProps) {
  const chainId = evm?.chainId;
  const net = getNetwork(chainId);
  const networkLabel = evm?.network || net?.name || 'Unknown network';
  const signer = evm?.signerAddress;
  const rpcUrl = evm?.rpcUrl;
  const latestBlock = evm?.latestBlock;
  const status = health?.status;

  return (
    <header className="border-b border-[#e6eaf2] bg-white/90 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-[#0052ff] text-white shadow-sm shadow-blue-200">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 2L3.5 6.5V17.5L12 22L20.5 17.5V6.5L12 2Z" stroke="currentColor" strokeWidth="1.5" />
                <path d="M12 7V12L16 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="12" cy="12" r="2" fill="currentColor" />
              </svg>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 gap-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#0052ff]">Base Treasury</p>
                <span className="hidden text-slate-300 sm:inline">/</span>
                <p className="text-xs text-slate-500">Enterprise USDC Treasury &amp; Batch Payouts</p>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  {networkLabel}
                </h1>
                {chainId != null && (
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                    Chain ID {chainId}
                  </span>
                )}
                <StatusPill status={status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Connected to <span className="font-medium text-slate-700">evm-spring-boot-sample</span> via <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] text-slate-600">/api</code> proxy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start">
            {healthError && !health && (
              <span className="text-xs text-amber-700">Health unavailable</span>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052ff]/20"
              title="Refresh health and balance"
            >
              <svg
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M20 12a8 8 0 1 1-2.34-5.66" strokeLinecap="round" />
                <path d="M20 4v5h-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-px border-t border-[#e6eaf2] bg-[#e6eaf2] sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-white py-4 pr-4 lg:pr-6">
            <InfoItem label="Network" value={chainId != null ? `${net?.name ?? networkLabel}` : networkLabel} />
          </div>
          <div className="bg-white py-4 sm:px-4 lg:px-6">
            <InfoItem
              label="RPC Endpoint"
              value={rpcUrl || '—'}
              mono
            />
          </div>
          <div className="bg-white py-4 sm:pr-4 lg:px-6">
            <InfoItem
              label="Latest Block"
              value={latestBlock != null ? Number(latestBlock).toLocaleString('en-US') : '—'}
              mono
            />
          </div>
          <div className="bg-white py-4 sm:px-4 lg:pl-6">
            <InfoItem
              label="Signer Address"
              value={signer ? shortHash(signer, 6) : 'Not configured (read-only)'}
              mono={!!signer}
              href={signer ? addressExplorerUrl(chainId, signer) ?? undefined : undefined}
            />
          </div>
        </div>
        {healthError && (
          <div className="border-t border-amber-100 bg-amber-50/70 px-0 py-2 text-xs text-amber-800">
            <span className="font-medium">Health check note:</span> {healthError}
          </div>
        )}
      </div>
    </header>
  );
}

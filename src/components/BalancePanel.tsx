import { useEffect, useState } from 'react';
import type { BalanceResponse } from '../types';
import { getBalance } from '../api';
import { formatAmount, getNetwork, isValidAddress, shortHash, addressExplorerUrl } from '../utils';

interface BalancePanelProps {
  signerBalance: BalanceResponse | null;
  signerBalanceError: string | null;
  signerBalanceLoading: boolean;
  chainId?: number;
  readOnly: boolean;
  onRefresh: () => void;
}

export function BalancePanel({
  signerBalance,
  signerBalanceError,
  signerBalanceLoading,
  chainId,
  readOnly,
  onRefresh,
}: BalancePanelProps) {
  const [lookupAddress, setLookupAddress] = useState('');
  const [lookupResult, setLookupResult] = useState<BalanceResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const network = getNetwork(chainId);
  const nativeCurrency = network?.nativeCurrency || 'ETH';

  // Clear stale lookup results when the selected network changes.
  useEffect(() => {
    setLookupResult(null);
    setLookupError(null);
  }, [chainId]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const addr = lookupAddress.trim();
    if (!isValidAddress(addr)) {
      setLookupError('Enter a valid 0x-prefixed 20-byte address.');
      setLookupResult(null);
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const res = await getBalance(addr, chainId);
      setLookupResult(res);
    } catch (err) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : 'Balance lookup failed');
    } finally {
      setLookupLoading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e6eaf2] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-4 border-b border-[#eef2f6] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Treasury Balance</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Native {nativeCurrency} and USDC balances for the configured signer.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          Refresh
        </button>
      </div>

      <div className="p-5">
        {readOnly && !signerBalance ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
            <div className="flex gap-3">
              <span className="mt-0.5 inline-flex h-6 w-6 flex-none items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 8v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx="12" cy="16" r="0.8" fill="currentColor" />
                  <path d="M10.3 4.5l-7 12.1A2 2 0 005 19.5h14a2 2 0 001.7-2.9l-7-12.1a2 2 0 00-3.4 0z" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </span>
              <div>
                <p className="font-semibold">Read-only mode</p>
                <p className="mt-1 text-amber-800">
                  No wallet private key is configured on the backend. Balance queries for a specific address still work,
                  but transfers are disabled until <code className="rounded bg-amber-100/80 px-1 py-0.5 text-[12px]">WEB3_EVM_WALLET_PRIVATE_KEY</code> (or an <code className="rounded bg-amber-100/80 px-1 py-0.5 text-[12px]">EvmTransactionSigner</code> bean) is provided.
                </p>
                {signerBalanceError && (
                  <p className="mt-2 text-xs text-amber-700">Backend: {signerBalanceError}</p>
                )}
              </div>
            </div>
          </div>
        ) : signerBalanceError && !signerBalance ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <span className="font-medium">Could not load balance:</span> {signerBalanceError}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#eef2f6] bg-[#fbfcfe] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Native Balance ({nativeCurrency})</p>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">GAS</span>
              </div>
              <p className="mt-3 font-mono text-2xl font-medium tracking-tight text-slate-900">
                {signerBalanceLoading && !signerBalance ? (
                  <span className="text-slate-300">Loading…</span>
                ) : (
                  formatAmount(signerBalance?.nativeBalance)
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500">Used for transaction fees</p>
            </div>
            <div className="rounded-xl border border-blue-100 bg-[#f6f9ff] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6ea8]">USDC Balance</p>
                <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#0052ff]">USDC</span>
              </div>
              <p className="mt-3 font-mono text-2xl font-medium tracking-tight text-slate-900">
                {signerBalanceLoading && !signerBalance ? (
                  <span className="text-slate-300">Loading…</span>
                ) : (
                  formatAmount(signerBalance?.usdcBalance)
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {signerBalance?.address ? (
                  <>
                    Signer{' '}
                    <a
                      href={addressExplorerUrl(chainId, signerBalance.address) ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[#0052ff] hover:underline"
                    >
                      {shortHash(signerBalance.address)}
                    </a>
                  </>
                ) : (
                  'Available for payouts'
                )}
              </p>
              {network?.usdcAddress && (
                <p className="mt-1 truncate text-xs text-slate-500">
                  Contract{' '}
                  <a
                    href={addressExplorerUrl(chainId, network.usdcAddress) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[#0052ff] hover:underline"
                    title={network.usdcAddress}
                  >
                    {shortHash(network.usdcAddress)}
                  </a>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Address lookup */}
        <div className="mt-5 border-t border-[#eef2f6] pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor="lookup-address" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Balance lookup
              </label>
              <p className="mt-1 text-xs text-slate-500">Check native + USDC balance for any address (works in read-only mode).</p>
              <input
                id="lookup-address"
                type="text"
                value={lookupAddress}
                onChange={(e) => setLookupAddress(e.target.value)}
                placeholder="0x… address to look up"
                spellCheck={false}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition focus:border-[#0052ff] focus:ring-2 focus:ring-[#0052ff]/10"
              />
            </div>
            <button
              type="button"
              onClick={(e) => void handleLookup(e)}
              disabled={lookupLoading}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {lookupLoading ? 'Looking up…' : 'Look up balance'}
            </button>
          </div>
          {lookupError && (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{lookupError}</p>
          )}
          {lookupResult && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Lookup result</p>
                  <a
                    href={addressExplorerUrl(chainId, lookupResult.address) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block truncate font-mono text-sm text-[#0052ff] hover:underline"
                  >
                    {lookupResult.address}
                  </a>
                </div>
                <span className="rounded-md bg-white px-2 py-1 text-xs text-slate-500 ring-1 ring-slate-200">
                  {lookupResult.network} (chain {lookupResult.chainId})
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Native ({nativeCurrency})</p>
                  <p className="mt-1 font-mono text-lg text-slate-900">{formatAmount(lookupResult.nativeBalance)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">USDC</p>
                  <p className="mt-1 font-mono text-lg text-slate-900">{formatAmount(lookupResult.usdcBalance)}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

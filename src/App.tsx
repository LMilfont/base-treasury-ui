import { useCallback, useEffect, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { BalancePanel } from './components/BalancePanel';
import { PayoutConsole } from './components/PayoutConsole';
import { getBalance, getHealth, ApiRequestError } from './api';
import type { ActuatorHealth, BalanceResponse } from './types';
import { DEFAULT_CHAIN_ID, extractEvmDetails, getNetwork } from './utils';

const POLL_MS = 15000;

export function App() {
  const [health, setHealth] = useState<ActuatorHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [balance, setBalance] = useState<BalanceResponse | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [readOnly, setReadOnly] = useState(false);
  // The network selected in the header drives balances, payouts, and explorer links.
  const [chainId, setChainId] = useState<number>(DEFAULT_CHAIN_ID);

  const evm = useMemo(() => extractEvmDetails(health), [health]);

  const network = getNetwork(chainId);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const [healthRes, balanceRes] = await Promise.allSettled([getHealth(), getBalance(undefined, chainId)]);

    if (healthRes.status === 'fulfilled') {
      setHealth(healthRes.value);
      setHealthError(null);
    } else {
      setHealth(null);
      setHealthError(healthRes.reason instanceof Error ? healthRes.reason.message : 'Health check failed');
    }

    if (balanceRes.status === 'fulfilled') {
      setBalance(balanceRes.value);
      setBalanceError(null);
      // If balance works without an address, a wallet is configured (or at least signer exists).
      setReadOnly(false);
    } else {
      const err = balanceRes.reason;
      if (err instanceof ApiRequestError && err.status === 409) {
        // No wallet configured on backend -> read-only mode.
        setReadOnly(true);
        setBalance(null);
        setBalanceError(err.message);
      } else {
        setBalanceError(err instanceof Error ? err.message : 'Balance request failed');
        // Don't flip readOnly off on transient errors.
      }
    }

    if (!silent) setLoading(false);
  }, [chainId]);

  // Drop stale balances immediately when switching networks so the panel never
  // shows one chain's treasury while the header has already moved to another.
  const handleChainChange = useCallback((nextChainId: number) => {
    setBalance(null);
    setBalanceError(null);
    setLoading(true);
    setChainId(nextChainId);
  }, []);

  useEffect(() => {
    // Re-runs whenever the selected chain changes (via refresh) and on manual refresh.
    void refresh(false);
    const id = window.setInterval(() => void refresh(true), POLL_MS);
    return () => window.clearInterval(id);
  }, [refresh, chainId]);

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <Header
        health={health}
        healthError={healthError}
        evm={evm}
        chainId={chainId}
        onChainChange={handleChainChange}
        loading={loading}
        onRefresh={() => void refresh(false)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Top context bar */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-600">
              Manage USDC payouts on{' '}
              <span className="font-medium text-slate-900">{network?.name ?? 'your configured EVM network'}</span>.
              {chainId != null && <span className="text-slate-400"> (chain {chainId})</span>}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
              <span className={`h-1.5 w-1.5 rounded-full ${health?.status === 'UP' ? 'bg-emerald-500' : health?.status === 'DOWN' ? 'bg-red-500' : 'bg-slate-300'}`} />
              API {health?.status === 'UP' ? 'connected' : health ? health.status.toLowerCase() : 'unreachable'}
            </span>
            <span className="hidden sm:inline text-slate-300">·</span>
            <span className="hidden sm:inline">Polls every {POLL_MS / 1000}s</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <div className="space-y-6">
            <BalancePanel
              signerBalance={balance}
              signerBalanceError={balanceError}
              signerBalanceLoading={loading}
              chainId={chainId}
              readOnly={readOnly}
              onRefresh={() => void refresh(false)}
            />

            <div className="rounded-2xl border border-[#e6eaf2] bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">About this console</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li className="flex gap-2">
                  <span className="mt-1 h-1 w-1 flex-none rounded-full bg-[#0052ff]" />
                  <span>Balance and health are polled from the backend every 15 seconds.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1 h-1 w-1 flex-none rounded-full bg-[#0052ff]" />
                  <span>Single payouts use <code className="rounded bg-slate-100 px-1 text-[12px]">POST /transfer</code>; multiple recipients use <code className="rounded bg-slate-100 px-1 text-[12px]">POST /transfer/batch</code>.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1 h-1 w-1 flex-none rounded-full bg-[#0052ff]" />
                  <span>Batch transfers are guarded by the backend max batch size and gas-fee circuit breaker.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1 h-1 w-1 flex-none rounded-full bg-[#0052ff]" />
                  <span>Use the network selector in the header to switch between Etherlink Shadownet, Base Sepolia, and Celo Sepolia.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1 h-1 w-1 flex-none rounded-full bg-[#0052ff]" />
                  <span>Explorer links open the correct network explorer (Etherlink Explorer, BaseScan, or Blockscout) for the selected chain.</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="min-w-0">
            <PayoutConsole
              chainId={chainId}
              readOnly={readOnly}
              onReadOnlyDetected={() => setReadOnly(true)}
              onTransferSuccess={() => void refresh(true)}
            />
          </div>
        </div>

        <footer className="mt-8 border-t border-slate-200 py-5 text-xs text-slate-500">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>
              <span className="font-medium text-slate-700">base-treasury-ui</span> — Enterprise USDC Treasury &amp; Batch Payouts UI
            </p>
            <p>
              Backend: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">evm-spring-boot-sample</code> on <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">localhost:8080</code>
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}

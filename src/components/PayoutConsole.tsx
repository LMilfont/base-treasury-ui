import { useMemo, useState } from 'react';
import { postBatchTransfer, postTransfer, ApiRequestError } from '../api';
import type { BatchTransferResultResponse, TransferResponse } from '../types';
import { getNetwork, isValidAddress, isValidAmount, parseCsv, txExplorerUrl, shortHash, formatAmount } from '../utils';

interface PayoutRow {
  id: string;
  to: string;
  amount: string;
}

interface SingleResult {
  kind: 'single';
  to: string;
  amount: string;
  response: TransferResponse;
}

interface BatchResult {
  kind: 'batch';
  results: BatchTransferResultResponse[];
}

type PayoutResult = SingleResult | BatchResult;

interface PayoutConsoleProps {
  chainId: number;
  readOnly: boolean;
  onReadOnlyDetected: () => void;
  onTransferSuccess: () => void;
}

function newRow(): PayoutRow {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, to: '', amount: '' };
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
        ok
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          : 'bg-red-50 text-red-700 ring-red-200'
      }`}
    >
      {label}
    </span>
  );
}

export function PayoutConsole({ chainId, readOnly, onReadOnlyDetected, onTransferSuccess }: PayoutConsoleProps) {
  const [rows, setRows] = useState<PayoutRow[]>([newRow()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [result, setResult] = useState<PayoutResult | null>(null);
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvError, setCsvError] = useState<string | null>(null);

  const totalAmount = useMemo(() => {
    return rows.reduce((sum, r) => {
      const n = Number(r.amount);
      return sum + (Number.isFinite(n) && n > 0 ? n : 0);
    }, 0);
  }, [rows]);

  const validCount = useMemo(() => rows.filter((r) => isValidAddress(r.to) && isValidAmount(r.amount)).length, [rows]);

  function updateRow(id: string, patch: Partial<Pick<PayoutRow, 'to' | 'amount'>>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRow(id: string) {
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      return next.length > 0 ? next : [newRow()];
    });
  }

  function addRow() {
    setRows((prev) => [...prev, newRow()]);
  }

  function clearAll() {
    setRows([newRow()]);
    setResult(null);
    setError(null);
    setErrorStatus(null);
  }

  function applyCsv() {
    const parsed = parseCsv(csvText);
    if (parsed.length === 0) {
      setCsvError('No valid rows found. Use one "address,amount" per line (comma, semicolon, or tab separated).');
      return;
    }
    const next: PayoutRow[] = parsed.map((p) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      to: p.to,
      amount: p.amount,
    }));
    setRows((prev) => {
      // If the current form is just a single empty row, replace it
      const hasData = prev.some((r) => r.to.trim() || r.amount.trim());
      return hasData ? [...prev, ...next] : next;
    });
    setCsvText('');
    setCsvError(null);
    setShowCsv(false);
  }

  function validate(): string | null {
    if (rows.length === 0) return 'Add at least one recipient.';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const label = `Row ${i + 1}`;
      if (!r.to.trim() || !r.amount.trim()) return `${label}: address and amount are required.`;
      if (!isValidAddress(r.to)) return `${label}: invalid address (expected 0x + 40 hex chars).`;
      if (!isValidAmount(r.amount)) return `${label}: amount must be a positive number.`;
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorStatus(null);
    setResult(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (rows.length === 1) {
        const r = rows[0];
        const payload = { to: r.to.trim(), amount: r.amount.trim(), chainId };
        const response = await postTransfer(payload);
        setResult({ kind: 'single', to: payload.to, amount: payload.amount, response });
      } else {
        const payload = {
          transfers: rows.map((r) => ({ to: r.to.trim(), amount: r.amount.trim() })),
          chainId,
        };
        const response = await postBatchTransfer(payload);
        setResult({ kind: 'batch', results: response.results });
      }
      onTransferSuccess();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrorStatus(err.status);
        setError(err.message);
        if (err.status === 409) onReadOnlyDetected();
      } else {
        setError(err instanceof Error ? err.message : 'Transfer failed');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const network = getNetwork(chainId);
  const explorerName = network?.explorerName ?? 'Explorer';

  return (
    <section className="rounded-2xl border border-[#e6eaf2] bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-[#eef2f6] px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">USDC Payout Console</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {rows.length === 1 ? 'Single transfer' : `Batch · ${rows.length} recipients`}
            </span>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#0052ff] ring-1 ring-inset ring-blue-100">
              {network?.name ?? `Chain ${chainId}`} · {chainId}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Send a single payout or a guarded batch on the selected network. Each transaction carries the configured ERC-8021 builder code.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => { setShowCsv((v) => !v); setCsvError(null); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M9 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2v-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              <path d="M9 3v4a2 2 0 002 2h4" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M9 3l6 6" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M16 15l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Paste CSV
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            Clear
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-5">
        {readOnly && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span className="font-semibold">Read-only mode.</span> Transfers are disabled because no wallet private key is configured on the backend.
          </div>
        )}

        {showCsv && (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-900">Paste CSV recipients</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  One per line: <code className="rounded bg-slate-200/70 px-1">address,amount</code>. Comma, semicolon, or tab separators are accepted.
                </p>
              </div>
            </div>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"0x1111111111111111111111111111111111111111,10.50\n0x2222222222222222222222222222222222222222,25"}
              spellCheck={false}
              rows={5}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0052ff] focus:ring-2 focus:ring-[#0052ff]/10"
            />
            {csvError && <p className="mt-2 text-sm text-red-600">{csvError}</p>}
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={applyCsv}
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Add recipients
              </button>
              <button
                type="button"
                onClick={() => { setShowCsv(false); setCsvError(null); }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-left">
                <th className="pb-2 pr-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 w-10">#</th>
                <th className="pb-2 pr-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Recipient address</th>
                <th className="pb-2 pr-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 w-48">Amount (USDC)</th>
                <th className="pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 w-20 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const addrTouched = row.to.trim().length > 0;
                const amtTouched = row.amount.trim().length > 0;
                const addrInvalid = addrTouched && !isValidAddress(row.to);
                const amtInvalid = amtTouched && !isValidAmount(row.amount);
                return (
                  <tr key={row.id} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3 font-mono text-xs text-slate-400">{index + 1}</td>
                    <td className="py-3 pr-3">
                      <input
                        type="text"
                        value={row.to}
                        onChange={(e) => updateRow(row.id, { to: e.target.value })}
                        placeholder="0x0000000000000000000000000000000000000000"
                        spellCheck={false}
                        className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-300 outline-none transition focus:ring-2 ${
                          addrInvalid
                            ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                            : 'border-slate-200 focus:border-[#0052ff] focus:ring-[#0052ff]/10'
                        }`}
                      />
                      {addrInvalid && <p className="mt-1 text-[11px] text-red-600">Invalid 0x address</p>}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.amount}
                          onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                          placeholder="0.00"
                          className={`w-full rounded-lg border bg-white px-3 py-2 pr-14 font-mono text-sm text-slate-900 placeholder:text-slate-300 outline-none transition focus:ring-2 ${
                            amtInvalid
                              ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                              : 'border-slate-200 focus:border-[#0052ff] focus:ring-[#0052ff]/10'
                          }`}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">USDC</span>
                      </div>
                      {amtInvalid && <p className="mt-1 text-[11px] text-red-600">Must be &gt; 0</p>}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        className="rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove row ${index + 1}`}
                        title="Remove row"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              Add recipient
            </button>
            <div className="text-sm text-slate-500">
              <span className="font-medium text-slate-700">{validCount}</span>/{rows.length} valid
              <span className="mx-2 text-slate-300">·</span>
              Total: <span className="font-mono font-medium text-slate-800">{formatAmount(totalAmount)}</span> <span className="text-slate-400">USDC</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || readOnly}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0052ff] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-[#0047db] focus:outline-none focus:ring-2 focus:ring-[#0052ff]/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
                  <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                {rows.length === 1 ? 'Sending…' : 'Sending batch…'}
              </>
            ) : rows.length === 1 ? (
              'Send USDC'
            ) : (
              `Send batch (${rows.length})`
            )}
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Transfers are signed by the backend wallet and confirmed on-chain. Batch requests are guarded by the backend&apos;s max batch size and gas-fee circuit breaker.
        </p>
      </form>

      {/* Error banner */}
      {error && (
        <div className="border-t border-red-100 bg-red-50 px-5 py-4 animate-fade-in">
          <div className="flex gap-3">
            <span className="mt-0.5 inline-flex h-6 w-6 flex-none items-center justify-center rounded-full bg-red-100 text-red-600">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 7v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="12" cy="15.5" r="0.8" fill="currentColor" />
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-900">
                {errorStatus === 409
                  ? 'Transfer rejected — read-only mode'
                  : errorStatus === 502
                    ? 'Transfer failed (RPC / on-chain error)'
                    : errorStatus === 400
                      ? 'Invalid request'
                      : 'Transfer error'}
                {errorStatus ? <span className="ml-2 font-mono text-xs font-normal text-red-600">HTTP {errorStatus}</span> : null}
              </p>
              <p className="mt-1 text-sm text-red-800 break-words">{error}</p>
              {errorStatus === 502 && (
                <p className="mt-2 text-xs text-red-700">
                  This can happen when the gas-fee circuit breaker rejects the batch, the batch exceeds the configured max size, or the RPC/chain rejects the transaction.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="border-t border-emerald-100 bg-emerald-50/40 px-5 py-5 animate-fade-in">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {result.kind === 'single' ? 'Transfer submitted' : 'Batch results'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {result.kind === 'single'
                  ? 'The transaction was broadcast and confirmed by the backend.'
                  : `${result.results.filter((r) => r.success).length}/${result.results.length} transfers succeeded.`}
              </p>
            </div>
            {result.kind === 'batch' && (
              <span className="text-xs text-slate-500">
                Explorer: <span className="font-medium text-slate-700">{explorerName}</span>
              </span>
            )}
          </div>

          {result.kind === 'single' ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-white p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Recipient</p>
                  <p className="mt-1 truncate font-mono text-sm text-slate-800" title={result.to}>{shortHash(result.to, 8)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Amount</p>
                  <p className="mt-1 font-mono text-sm text-slate-800">{formatAmount(result.amount)} USDC</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Status</p>
                  <div className="mt-1"><StatusBadge ok={result.response.status === '0x1'} label={result.response.status === '0x1' ? 'Success (0x1)' : result.response.status} /></div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Block</p>
                  <p className="mt-1 font-mono text-sm text-slate-800">{String(result.response.blockNumber)}</p>
                </div>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Transaction hash</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <code className="break-all font-mono text-sm text-slate-800">{result.response.transactionHash}</code>
                  {txExplorerUrl(chainId, result.response.transactionHash) && (
                    <a
                      href={txExplorerUrl(chainId, result.response.transactionHash)!}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-[#0052ff] ring-1 ring-inset ring-blue-200 hover:bg-blue-100"
                    >
                      View on {explorerName}
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                    </a>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-left">
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">#</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Recipient</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Amount</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Status</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Tx Hash</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Block</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.results.map((r, i) => {
                    const href = r.transactionHash ? txExplorerUrl(chainId, r.transactionHash) : null;
                    return (
                      <tr key={`${r.to}-${i}`} className="border-b border-slate-100 last:border-b-0">
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-400">{i + 1}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-800" title={r.to}>{shortHash(r.to, 6)}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-800 whitespace-nowrap">{formatAmount(r.amount)} USDC</td>
                        <td className="px-3 py-2.5">
                          <StatusBadge ok={r.success} label={r.success ? (r.status ?? 'Success') : (r.status ?? 'Failed')} />
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs">
                          {r.transactionHash ? (
                            href ? (
                              <a href={href} target="_blank" rel="noreferrer" className="text-[#0052ff] hover:underline" title={r.transactionHash}>
                                {shortHash(r.transactionHash, 8)}
                              </a>
                            ) : (
                              <span className="text-slate-700" title={r.transactionHash}>{shortHash(r.transactionHash, 8)}</span>
                            )
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-700">{r.blockNumber != null ? String(r.blockNumber) : <span className="text-slate-400">—</span>}</td>
                        <td className="px-3 py-2.5 text-xs text-red-700 max-w-[240px] truncate" title={r.error ?? undefined}>
                          {r.error ?? <span className="text-slate-400">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

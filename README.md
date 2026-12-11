# base-treasury-ui

**Enterprise USDC Treasury & Batch Payouts UI** — a clean, modern React 19 + TypeScript + Vite + Tailwind CSS v4 dashboard that connects directly to the REST API exposed by [`evm-spring-boot-sample`](https://github.com/LMilfont/base-spring-boot-starter) (from the `base-spring-boot-starter` project).

> **Live Public Demo (Etherlink Shadownet):** [https://base-treasury-ui.vercel.app/](https://base-treasury-ui.vercel.app/) *(Note: the free-tier backend on Render may take ~30 seconds to wake up on the very first request).*

![Live treasury dashboard showing network health, wallet balances, and payout console](docs/images/etherlink-dashboard.png)

![Batch USDC payout results with per-recipient transaction links](docs/images/etherlink-batch-result.png)

It provides:

- **Network selector & wallet health header** — switch between Etherlink Shadownet, Base Sepolia, and Celo Sepolia from the header. The selected chain drives the chain ID badge, native currency, USDC contract address, balances, payouts, and explorer links.
- **Single & batch USDC payout console** — send one transfer (`POST /transfer`) or a guarded batch (`POST /transfer/batch`), with a paste-CSV helper, per-item results, and clickable transaction links on the correct explorer (BaseScan / Etherlink Explorer / Snowtrace / CeloScan).
- **Read-only mode handling** — when the backend has no wallet private key configured, the UI surfaces a clear informational banner and keeps balance lookups available.
- **Zero-CORS local dev** — Vite proxies `/api/*` to `http://localhost:8080`, so no CORS changes are needed in the Java backend.

## Supported networks

The header dropdown contains these network presets (Etherlink Shadownet is selected by default):

| Chain ID | Network | Native | USDC contract | Explorer |
|---:|---|---|---|---|
| 127823 | Etherlink Shadownet | XTZ | `0x5c1477b40b4a2B00feC4da7758173A68B3A0eda8` | [Etherlink Shadownet Explorer](https://shadownet.explorer.etherlink.com) |
| 84532 | Base Sepolia | ETH | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | [BaseScan Sepolia](https://sepolia.basescan.org) |
| 11142220 | Celo Sepolia | CELO | `0x01C5C0122039549AD1493B8220cABEdD739BC44E` | [Celo Sepolia Blockscout](https://celo-sepolia.blockscout.com) |

The selected `chainId` is sent to the backend with every balance query and payout request.

## Prerequisites

- **Node.js 20+** (recommended) and npm
- **Java 21+** and Maven (to run the backend sample)
- The sibling backend project: `../base-spring-boot-starter` (or clone it from GitHub)

## 1) Run the backend (`evm-spring-boot-sample`)

From the `base-spring-boot-starter` repo:

```bash
cd ../base-spring-boot-starter

# Read-only mode (no wallet key) — balance lookups work, transfers return 409
mvn -pl evm-spring-boot-sample spring-boot:run

# OR with a wallet configured (enables transfers)
# PowerShell:
#   $env:WEB3_EVM_WALLET_PRIVATE_KEY="0x..."
#   mvn -pl evm-spring-boot-sample spring-boot:run
# bash:
#   WEB3_EVM_WALLET_PRIVATE_KEY=0x... mvn -pl evm-spring-boot-sample spring-boot:run
```

The sample starts on **http://localhost:8080** by default (configurable via `SERVER_PORT`).

Useful backend endpoints (as consumed by this UI):

- `GET /actuator/health` — Spring Actuator health (includes EVM details: `network`, `chainId`, `latestBlock`, `rpcUrl`, `rpcEndpoints`, `signerAddress`)
- `GET /balance?chainId=127823` — native + USDC balance for the configured signer
- `GET /balance?address=0x...&chainId=127823` — balance lookup for any address (works in read-only mode)
- `POST /transfer` — single USDC transfer (`{ to, amount, chainId }`)
- `POST /transfer/batch` — guarded batch USDC transfer (`{ transfers, chainId }`)

## 2) Run the frontend

```bash
npm install
npm run dev
```

Open **http://localhost:5173**.

The Vite dev server proxies `/api` to `http://localhost:8080` and rewrites the prefix away (see `vite.config.ts`), so the browser calls:

- `GET /api/actuator/health` → `http://localhost:8080/actuator/health`
- `GET /api/balance` → `http://localhost:8080/balance`
- `POST /api/transfer` → `http://localhost:8080/transfer`
- `POST /api/transfer/batch` → `http://localhost:8080/transfer/batch`

No CORS configuration is required in the Java repository.

## API contract mapping (frontend types)

The TypeScript interfaces in [`src/types.ts`](./src/types.ts) match the sample controller DTOs exactly:

- `BalanceResponse` → `{ address, network, chainId, nativeBalance, usdcBalance }`
- `TransferRequest` → `{ to, amount, chainId }`
- `TransferResponse` → `{ transactionHash, blockNumber, status }`
- `BatchTransferRequest` → `{ transfers: Array<{ to, amount }>, chainId }`
- `BatchTransferResponse` → `{ results: BatchTransferResultResponse[] }`
- `BatchTransferResultResponse` → `{ to, amount, transactionHash, blockNumber, status, success, error }`

Errors from the backend follow `{ "error": "..." }` with HTTP status codes:
- `400` invalid request (bad address/amount/body)
- `409` read-only mode (no wallet configured) — shown as an informational banner
- `502` on-chain/RPC/gas-fee circuit breaker / batch guard failures — shown as an error banner

## Read-only mode

If the backend is started without `WEB3_EVM_WALLET_PRIVATE_KEY` (and no `EvmTransactionSigner` bean), `POST /transfer` and `POST /transfer/batch` return **HTTP 409 Conflict**. The UI:

- detects the 409 and shows a clear read-only banner,
- disables the payout form submit,
- keeps address balance lookups available (`GET /balance?address=...` works without a wallet).

## Batch payouts & CSV helper

- Add rows manually or use **Paste CSV**.
- CSV format: one recipient per line, `address,amount` (comma, semicolon, or tab separated). Lines starting with `#` are ignored.
- A single row submits to `POST /api/transfer`; multiple rows submit to `POST /api/transfer/batch`. Both payloads include the `chainId` selected in the header.
- The backend enforces `web3.evm.max-batch-size` (default 50) and the gas-fee circuit breaker (`web3.evm.max-batch-gas-fee-eth`, default 0.01 ETH). Failures are surfaced in the UI error banner.

## Build

```bash
npm run build
```

This runs TypeScript type-checking (`tsc -b`) and produces a production bundle in `dist/`.

## Project structure

```text
src/
  api.ts                  # fetch wrappers + ApiRequestError
  types.ts                # TS interfaces matching backend DTOs
  utils.ts                # formatting, explorers, CSV parsing, health extraction
  App.tsx                 # polling + layout
  components/
    Header.tsx            # network selector + health header
    BalancePanel.tsx      # signer balance + address lookup
    PayoutConsole.tsx     # single/batch payout form + results
  index.css               # Tailwind v4 theme + base styles
  main.tsx                # entry point
vite.config.ts            # /api -> http://localhost:8080 proxy (rewrite /api -> "")
```

## Notes

- The UI is intentionally backend-driven: it does not hold private keys and does not sign transactions in the browser.
- The **live demo** runs against a public backend with a per-transfer safety cap (`APP_DEMO_MAX_TRANSFER_AMOUNT`), so anyone can test real testnet payouts safely without risking more than the configured limit per transfer.
- For production deployments, place the UI behind the same origin/reverse proxy as the API (or configure an equivalent `/api` rewrite) and secure the backend endpoints appropriately.

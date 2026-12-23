# OrbitSplit

**AI-powered payment allocation, bulk distribution, and programmable Soroban escrow on Stellar Testnet.**

OrbitSplit enables teams, DAOs, grant programs, and treasuries to split and distribute funds across multiple recipients using either fixed amounts or percentage-based allocations. Users can describe a distribution in natural language—letting a server-side AI parser structure the split—or build it manually, review every deterministically calculated stroop amount, and explicitly approve the transaction using their **Varial** wallet.

> **Security & Scope Notice:** OrbitSplit is configured strictly for **Stellar Testnet**. The AI assistant only parses and validates instructions—it never has access to private keys and can never sign, submit, or release funds. The Soroban escrow contract has been unit-tested and tested end-to-end on Stellar Testnet, **but has not undergone a formal third-party security audit**.

---

## The Problem OrbitSplit Solves

Multi-recipient payouts are error-prone when handled via spreadsheets and manual wallet transfers:
- Floating-point rounding errors cause penny/stroop mismatches across percentage splits.
- Sending dozens of individual payments wastes time and risks duplicate or malformed addresses.
- Teams often need either **atomic immediate settlement** (Direct Distribution) or **programmable hold-and-claim escrow** with expiry refunds (Escrow Distribution).

OrbitSplit combines natural-language intent parsing with **integer-stroop deterministic math**, Horizon preflight checks (account existence & USDC trustline verification), and a **Soroban smart contract** for programmable escrow.

---

## Target Users

- **DAOs & Open-Source Collectives:** Distributing contributor bounties and sprint payouts.
- **Web3 Startups & Hackathon Teams:** Splitting prize pools or contractor invoices.
- **Grant Programs & Accelerators:** Locking milestone-based escrow batches for cohort claims with automatic post-expiry reclamation of unclaimed funds.

---

## Product Features

- **Public Landing Page (`/`):** Product overview, interactive showcase preview, how-it-works guide, and navigation into the app (`/app`).
- **Dashboard (`/app`):** Live Testnet KPIs (total distributed, distribution count, active distributions, pending escrow), quick-launch actions, recent verified transactions, and infrastructure health status.
- **Create Distribution (`/create`):**
  - **AI-Assisted Mode:** Natural-language parser (e.g. *"Distribute 5,000 USDC among five contributors..."*) returning Zod-validated JSON with missing-info and conflict detection. Never fabricates Stellar addresses.
  - **Manual Builder:** Add/remove recipients, pick from the saved Address Book, select `USDC` or `XLM`, switch between **Percentage (%)** and **Fixed Amount**, and choose **Direct** or **Escrow** mode.
  - **Deterministic Allocation Engine:** Integer `bigint` stroop arithmetic (7-decimal Stellar precision), largest-remainder (Hamilton) rounding so percentage allocations sum to the exact total stroop, `StrKey` validation, duplicate address rejection, and balance checks.
  - **Distribution Review & Approval:** Full breakdown of recipients, amounts, percentages, estimated fees, warnings, explicit approval checkbox, and Varial signing progress.
- **Escrow Management (`/escrow`):** Inspect any on-chain Soroban batch (`get_batch` + `get_recipient_statuses`), owner-controlled `release_batch`, recipient `claim`, and post-expiry `refund_unclaimed`.
- **Transaction History (`/history`):** Searchable, filterable ledger with on-demand Horizon verification (`POST /api/transactions/verify`) and Stellar Expert explorer links.
- **Address Book (`/recipients`):** Manage saved public Stellar `G...` contributor addresses.

---

## Technical Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Next.js App Router (TypeScript + Tailwind CSS v4 + Lucide Icons)           │
│ / (Landing) · /app (Dashboard) · /create · /escrow · /history · /recipients│
└───────────────┬─────────────────────────────┬──────────────────────────────┘
                │                             │
      Varial Wallet SDK              Next.js Route Handlers
   (@stellar/varial-sdk v7)         (/api/auth, /api/ai, /api/distributions,
    Non-custodial signing            /api/transactions, /api/escrow,
                │                    /api/recipients, /api/health)
                ▼                             │
┌──────────────────────────────┐              ▼
│ @stellar/stellar-sdk v15.1.0 │    ┌─────────────────────────────────────┐
│ • Horizon Direct Bulk Payouts│    │ Server Services                     │
│ • Soroban RPC Contract Calls │    │ • Provider-independent AI Parser    │
└───────┬──────────────┬───────┘    │   (OpenAI / Gemini / Anthropic)     │
        │              │            │ • Deterministic Stroop Engine       │
        ▼              ▼            │ • Supabase Postgres (+ RLS) or      │
 Stellar Horizon   Soroban RPC      │   Local Dev JSON Fallback           │
   (Testnet)        (Testnet)       └─────────────────────────────────────┘
                       │
                       ▼
      contracts/orbitsplit-escrow (Rust + soroban-sdk v30)
      • initialize · create_batch · get_batch · release_batch
      • claim · refund_unclaimed · get_allocation · get_recipient_statuses
```

---

## Stellar Testnet Configuration

| Component | Identifier / Endpoint |
| :--- | :--- |
| **Network** | Stellar Testnet (`Test SDF Network ; September 2015`) |
| **Soroban RPC** | `https://soroban-testnet.stellar.org` |
| **Horizon API** | `https://horizon-testnet.stellar.org` |
| **Classic USDC Issuer** | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| **USDC SAC Address** | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| **Escrow Contract ID** | `CA5LMNJNMWR5E6TIDQMU27F2JLQCJZQXBVFT26ENHOJ5HKQIJQC7OMOZ` |
| **Wallet SDK** | `@stellar/varial-sdk` (`7.0.0`) |

---

## Soroban Escrow Contract Architecture

Located in `contracts/orbitsplit-escrow/`:

- **Toolchain:** Rust + `soroban-sdk = "30"` compiled via `stellar contract build` (`wasm32v1-none`).
- **Storage:** Persistent ledger storage with TTL extension (`PERSISTENT_LIFETIME_THRESHOLD = 17_280`, `PERSISTENT_BUMP_AMOUNT = 518_400`) for `Batch(u64)` and `Allocation(u64, Address)` entries.
- **Bounded Execution:** `MAX_BATCH_RECIPIENTS = 25` prevents unbounded recipient loops in `create_batch` and `get_recipient_statuses`. Both `claim` and `refund_unclaimed` run in **O(1)** without iterating over recipients.
- **Events:** Emits `Initialized`, `BatchCreated`, `BatchReleased`, `AllocationClaimed`, and `BatchRefunded`.
- **Security Enforcements:** Owner auth on `release_batch`/`refund_unclaimed`, recipient auth on `claim`, duplicate recipient rejection, double-release prevention, duplicate-claim rejection, no overclaiming, strict expiry checks, and checked integer math.

---

## Verified Stellar Testnet Deployment & Transactions

All hashes below were executed and confirmed on **Stellar Testnet** during verification (the automated E2E suite uses Friendbot-funded ephemeral accounts executing **XLM** direct bulk payments and **XLM SAC** Soroban escrow; classic **USDC** trustline preflight and allocation math are unit-tested but not part of the automated Friendbot E2E run because Friendbot funds XLM only):

- **Deployed Escrow Contract ID:** `CA5LMNJNMWR5E6TIDQMU27F2JLQCJZQXBVFT26ENHOJ5HKQIJQC7OMOZ`
- **WASM Hash:** `1fd89875c55e3afabd2605ae245df4e24d794fbdc41777e00846be483116cc82`
- **Upload WASM Tx:** `ae43026f62eb4ed11b0c03e5b976f3a7666a9bfe164f8425820dba00f8aa8686`
- **Deploy Contract Tx:** `6a7e1eb249c72de4f3ed510c65235c7af2d96d800f0f1e6de6b8c1a7cd9177fd`
- **Initialize Contract Tx:** `05469fe0556bd09da0035aa918bb5a410f41b5dff97129d918bd029030e0e1cf`
- **E2E Direct Bulk Payment Tx:** `822eaedd2cbe41e20276ec9f81cb9ec294fcfa86675d763f4098a31780793d28`
- **E2E Escrow `create_batch` Tx (Batch #1):** `f3df40fe97efa9c8f815c822f27903edd510e2eeb6c0b279b9ea24b2931c5917`
- **E2E Escrow `release_batch` Tx:** `4e80b34bbc22900a1b029a7db6a3178f0f35651b74068f603451209e9ebaebc9`
- **E2E Escrow `claim` Tx:** `55134b454bb5adc67cc4e106fdc9d699af085d1cbc45ece903bbd3d2ed853e2a`

View any transaction on Stellar Expert Testnet: `https://stellar.expert/explorer/testnet/tx/<HASH>`

---

## Environment Configuration

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Configure:
- **Stellar Testnet (public):** Pre-filled in `.env.example`, including the deployed `NEXT_PUBLIC_ESCROW_CONTRACT_ID`.
- **Supabase (optional for local dev, recommended for production):** Create a Supabase project, run `supabase/migrations/0001_orbitsplit_schema.sql`, and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. When omitted, OrbitSplit falls back to a local `.orbitsplit-local-db.json` store and surfaces `"Local Dev Store"` in the Dashboard health panel.
- **Session Auth (`AUTH_SECRET`):** Set `AUTH_SECRET` (e.g. `openssl rand -hex 32`) to sign Stellar wallet-challenge tokens and `HttpOnly` ownership session cookies. Wallet ownership is proven via a zero-fee SEP-10-style Stellar challenge transaction signed in Varial before accessing user-owned records.
- **AI Assistant (optional):** Set `AI_API_KEY` (and optionally `AI_PROVIDER=openai|gemini|anthropic|openai-compatible`, `AI_MODEL`, `AI_BASE_URL`). Manual creation works even when `AI_API_KEY` is unset.

---

## Installation & Development Commands

```bash
# Install Node dependencies
npm install

# Run development server
npm run dev

# TypeScript check, ESLint, and production build
npm run typecheck
npm run lint
npm run build
npm start
```

---

## Testing Instructions

```bash
# 1. Unit tests (allocation math, rounding, validation, AI schemas, tx building)
npm test

# 2. Soroban escrow contract unit tests (Rust)
cd contracts/orbitsplit-escrow
cargo test

# 3. Live Stellar Testnet E2E test (funds ephemeral Friendbot accounts & executes real Horizon + Soroban txs)
# PowerShell:
$env:RUN_TESTNET_E2E="1"; npx vitest run src/lib/__tests__/testnet-e2e.test.ts
# Bash:
RUN_TESTNET_E2E=1 npx vitest run src/lib/__tests__/testnet-e2e.test.ts
```

---

## Soroban Contract Build & Deployment

```bash
cd contracts/orbitsplit-escrow

# Build optimized WASM
stellar contract build

# Generate & fund a Testnet deployer identity (stored in Stellar CLI config, outside git)
stellar keys generate orbitsplit-deployer --network testnet --fund

# Deploy to Stellar Testnet
stellar contract deploy \
  --wasm target/wasm32v1-none/release/orbitsplit_escrow.wasm \
  --source-account orbitsplit-deployer \
  --network testnet

# Initialize the deployed contract
stellar contract invoke \
  --id <DEPLOYED_CONTRACT_ID> \
  --source-account orbitsplit-deployer \
  --network testnet \
  -- initialize --admin <DEPLOYER_PUBLIC_KEY>
```

---

## Known Limitations

- **Stellar Testnet Only:** Hardcoded to Testnet passphrase (`Networks.TESTNET`); Mainnet transactions are blocked.
- **Direct Batch Cap:** MVP direct transactions are limited to 100 payment operations per transaction.
- **Escrow Batch Cap:** Bounded to 25 recipients per escrow batch to remain well within Soroban CPU/ledger limits.
- **External Credentials & Wallet:**
  - Interactive browser signing requires the **Varial** browser extension set to **Stellar Testnet**.
  - Sending Testnet `USDC` requires recipient accounts to hold a `USDC` trustline (`GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) and sender Testnet USDC balance.
  - AI natural-language parsing requires a server-side `AI_API_KEY`.
  - Cloud PostgreSQL persistence requires configuring Supabase credentials and applying `supabase/migrations/0001_orbitsplit_schema.sql`.
- **Not Audited:** The Soroban escrow contract has not received an external security audit.

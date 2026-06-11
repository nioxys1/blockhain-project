# Decentralised Academic Assistant

A university communication platform built on Ethereum smart contracts, with an AI-powered RAG assistant and a lightweight vanilla-JS frontend.

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (browser)                       │
│   frontend/student/         frontend/professor/                 │
│   MetaMask + vanilla JS     MetaMask + vanilla JS               │
└──────────────────┬───────────────────────┬──────────────────────┘
                   │  REST /api/*           │
                   ▼                        ▼
┌─────────────────────────────────────────────────────────────────┐
│                  Backend  (Node.js / Express)                   │
│  auth middleware  •  RAG vector-store  •  LLM agent  •  viem   │
└──────────────────────┬──────────────────────────────────────────┘
                       │  JSON-RPC (viem)
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│               Hardhat  /  EVM node (chainId 31337)             │
│  RoleManager  AnnouncementLog  DocumentRegistry  AcknowledgmentLog │
└─────────────────────────────────────────────────────────────────┘
```

---

## Prerequisites

| Tool | Minimum version |
|------|----------------|
| Node.js | 18 LTS |
| npm | 9 |
| MetaMask browser extension | any recent version |

---

## Project Structure

```
blockchain-project/
├── contracts/              Solidity smart contracts
├── test/                   Node.js test-runner contract tests (40 tests)
├── ignition/modules/       Hardhat Ignition deployment script
├── artifacts/              Compiled ABIs (auto-generated)
├── backend/                Express API + RAG services
│   ├── src/
│   │   ├── config/         Contract ABIs + addresses
│   │   ├── services/       blockchain.ts  vector-store.ts  ai-agent.ts
│   │   ├── middleware/     auth.ts (wallet-signature verification)
│   │   └── routes/         announcements  documents  chat  acknowledge  verify
│   └── .env.example
├── frontend/
│   ├── student/            Student UI (announcements, AI chat, document verifier)
│   └── professor/          Professor dashboard (publish, upload, ack tracker, history)
├── hardhat.config.ts
└── package.json
```

---

## Setup — Step by Step

### 1. Install root dependencies (contracts + tests)

```bash
npm install
```

### 2. Compile smart contracts

```bash
npx hardhat compile
```

### 3. Run the test suite (40 tests)

```bash
npx hardhat test
```

### 4. Start a local Hardhat node

```bash
npx hardhat node
```

Keep this terminal running. Note the private keys printed in the output — you will need them for MetaMask and `.env`.

### 5. Deploy contracts

In a **new** terminal:

```bash
npx hardhat ignition deploy ignition/modules/deploy.ts --network localhost
```

Copy the four deployed contract addresses from the output.

### 6. Configure and start the backend

```bash
cd backend
cp .env.example .env
```

Edit `.env` and fill in:
- `BACKEND_PRIVATE_KEY` — one of the Hardhat test account private keys (e.g. account #0)
- `ROLE_MANAGER_ADDRESS`, `ANNOUNCEMENT_LOG_ADDRESS`, `DOCUMENT_REGISTRY_ADDRESS`, `ACKNOWLEDGMENT_LOG_ADDRESS` — from step 5
- `LLM_API_KEY` — your OpenAI (or compatible) API key, or leave blank for dev-mode fallback

```bash
npm install
npm run dev      # ts-node-dev, hot-reloads on change
```

### 7. Import test accounts into MetaMask

1. Open MetaMask → Add network → Add Hardhat Localhost:
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency: `ETH`
2. Import 2–3 test accounts using the private keys from `npx hardhat node` output.

### 8. Assign roles via backend (or direct contract call)

Use a REST client (e.g. curl, Postman) with the deployer account to assign roles:

```bash
# Assign professor role — the backend exposes this via RoleManager ABI;
# alternatively call the contract directly with Hardhat console:
npx hardhat console --network localhost
```

```js
const rm = await ethers.getContractAt("RoleManager", "<ROLE_MANAGER_ADDRESS>");
const PROFESSOR_ROLE = await rm.PROFESSOR_ROLE();
await rm.grantRole(PROFESSOR_ROLE, "<professor-wallet-address>");
```

### 9. Open the frontend

Open `frontend/professor/index.html` (professor wallet) and `frontend/student/index.html` (student wallet) directly in your browser. No bundler needed.

---

## API Reference

All endpoints except `GET /api/verify` require authentication headers:

| Header | Value |
|--------|-------|
| `x-wallet-address` | Ethereum address |
| `x-wallet-signature` | `personal_sign` of `AcademicAssistant-auth:<nonce>` |
| `x-wallet-nonce` | Unix timestamp string used as the nonce |

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/api/announcements` | student / professor | List announcements (filtered by group) |
| `POST` | `/api/announcements` | professor | Publish a new announcement on-chain |
| `POST` | `/api/document` | professor | Upload + register a document (SHA-256 hash on-chain) |
| `GET` | `/api/verify?hash=0x…` | public | Verify a file hash against on-chain records |
| `POST` | `/api/acknowledge/:id` | student | Get calldata for on-chain acknowledgment |
| `GET` | `/api/acknowledge/:id/status` | professor | List acknowledgment status per student |
| `POST` | `/api/chat` | student | Ask the RAG AI assistant a question |

---

## Smart Contracts

| Contract | Description |
|----------|-------------|
| `RoleManager` | OpenZeppelin AccessControl — `PROFESSOR_ROLE`, `STUDENT_ROLE`, group tracking |
| `AnnouncementLog` | Publish/verify announcements; emits `AnnouncementPublished` events |
| `DocumentRegistry` | Register/verify file SHA-256 hashes; emits `DocumentRegistered` events |
| `AcknowledgmentLog` | On-chain read receipts; enforces group membership before acknowledging |

---

## Development Notes

- **LLM fallback**: If `LLM_API_KEY` is not set, the RAG agent returns a deterministic dev-mode response using keyword matching against retrieved chunks. No external API calls are made.
- **Vector store**: In-memory only; restarts clear all indexed content. For production, replace `vector-store.ts` with a persistent store (pgvector, Chroma, etc.).
- **No bundler**: The frontend is plain HTML/CSS/JS — open the files directly or serve with any static file server.
- **CORS**: The backend allows `*` by default. Restrict this for production.

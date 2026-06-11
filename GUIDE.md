# Decentralised Academic Assistant — Complete Execution Guide

This document walks you through **every step** needed to run, test, deploy, and use the full project — from a fresh clone all the way to interacting with the dApp in your browser.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Project Structure Overview](#2-project-structure-overview)
3. [Install Dependencies](#3-install-dependencies)
4. [Compile the Smart Contracts](#4-compile-the-smart-contracts)
5. [Run the Test Suite](#5-run-the-test-suite)
6. [Start a Local Blockchain Node](#6-start-a-local-blockchain-node)
7. [Deploy the Contracts](#7-deploy-the-contracts)
8. [Assign Roles On-Chain](#8-assign-roles-on-chain)
9. [Configure the Backend](#9-configure-the-backend)
10. [Start the Backend Server](#10-start-the-backend-server)
11. [Set Up MetaMask](#11-set-up-metamask)
12. [Open the Frontend](#12-open-the-frontend)
13. [Demo Walkthrough](#13-demo-walkthrough)
14. [Troubleshooting](#14-troubleshooting)

---

## 1. Prerequisites

| Tool | Minimum Version | Why |
|---|---|---|
| **Node.js** | 18+ | Hardhat v3 and the backend require Node 18 or later. |
| **npm** | 9+ | Bundled with Node 18+. Used for all dependency management. |
| **MetaMask** | Latest | Browser wallet extension; needed to sign transactions in the frontend. |
| **A modern browser** | Chrome / Firefox / Brave | Must support MetaMask and ES2020 JavaScript. |

> **Tip:** Run `node -v` and `npm -v` to verify your versions.

---

## 2. Project Structure Overview

```
blockchain-project/
├── contracts/            # Solidity smart contracts (the 60 % blockchain layer)
│   ├── RoleManager.sol
│   ├── AnnouncementLog.sol
│   ├── DocumentRegistry.sol
│   └── AcknowledgmentLog.sol
├── test/                 # 40 automated tests for the contracts
├── ignition/modules/     # Hardhat Ignition deployment script
│   └── deploy.ts
├── artifacts/            # Auto-generated ABIs & bytecode (after compilation)
├── hardhat.config.ts     # Hardhat v3 configuration
├── backend/              # Express + viem API server (the 20 % Node.js layer)
│   └── src/
│       ├── index.ts          # Express entry point
│       ├── config/contracts.ts  # ABI loader + contract addresses
│       ├── middleware/auth.ts   # Wallet-signature auth middleware
│       ├── routes/              # REST endpoints
│       │   ├── announcements.ts
│       │   ├── documents.ts
│       │   ├── acknowledge.ts
│       │   ├── verify.ts
│       │   └── chat.ts
│       └── services/
│           ├── blockchain.ts    # viem clients + typed wrappers
│           ├── vector-store.ts  # RAG in-memory embedding store
│           └── ai-agent.ts      # LLM-powered Q&A agent
├── frontend/             # Vanilla HTML / CSS / JS (the 20 % web layer)
│   ├── professor/        # Professor dashboard
│   └── student/          # Student portal
└── package.json          # Root package (Hardhat, OpenZeppelin)
```

**Contracts** enforce access control, data integrity, and event logging on-chain.  
**Backend** acts as a middleware between the blockchain and the frontend — it reads/writes contracts with `viem`, serves a REST API, and powers the RAG-based AI chat.  
**Frontend** connects to MetaMask for signing and to the backend API for data.

---

## 3. Install Dependencies

Open a terminal in the project root (`blockchain-project/`).

### 3.1 — Root dependencies (Hardhat, Solidity toolchain, OpenZeppelin)

```bash
npm install
```

This installs:
- **Hardhat v3** — the Solidity development framework that compiles, tests, and deploys contracts.
- **@nomicfoundation/hardhat-toolbox-viem** — Hardhat plugin bundle providing `viem` testing helpers, Ignition deployment, and Solidity coverage.
- **@openzeppelin/contracts** — battle-tested library for `AccessControl` (role-based permissions used by `RoleManager.sol`).

### 3.2 — Backend dependencies

```bash
cd backend
npm install
cd ..
```

This installs:
- **express** — HTTP server framework.
- **viem** — TypeScript Ethereum client (reads blockchain state, signs transactions).
- **multer** — file upload middleware (used for document registration).
- **cors**, **dotenv** — CORS support and environment variable loading.
- **ts-node-dev** — auto-restarting TypeScript dev server.

---

## 4. Compile the Smart Contracts

```bash
npx hardhat compile
```

**What this does:**
1. Reads all `.sol` files from `contracts/`.
2. Compiles them with **solc 0.8.28** (the Solidity compiler) using the optimizer (200 runs).
3. Outputs **ABI** (Application Binary Interface) and **bytecode** into `artifacts/contracts/`.

The ABI is a JSON description of each contract's functions, events, and errors. The backend and frontend use ABIs to interact with deployed contracts. Bytecode is what actually gets deployed to the blockchain.

**Expected output:**
```
Compiled 4 Solidity files with solc 0.8.28
```

The four contracts are:

| Contract | Purpose |
|---|---|
| `RoleManager` | RBAC: admin, professor, student roles + group membership |
| `AnnouncementLog` | Professors publish announcements; content hash stored on-chain |
| `DocumentRegistry` | Professors register document hashes for tamper-proof verification |
| `AcknowledgmentLog` | Students acknowledge announcements; prevents double-ack, group checks |

---

## 5. Run the Test Suite

```bash
npx hardhat test
```

**What this does:**
- Runs **40 tests** using the **Node.js built-in test runner** (`node:test`).
- Each test suite deploys fresh contract instances to an in-memory EVM (no external node needed).
- Tests verify both happy paths and failure conditions (access control, custom errors, event emissions, etc.).

**Expected output:**
```
✔ RoleManager (9 tests)         — role assignment, group management, access control
✔ AnnouncementLog (11 tests)    — publish, verify, event args, error conditions
✔ DocumentRegistry (10 tests)   — register, verify, edge cases
✔ AcknowledgmentLog (10 tests)  — ack, double-ack, group mismatch, replay protection

40 passing
```

**Key test patterns explained:**
- **Custom error assertions**: `revertWithCustomError(contract, "NotProfessor")` — tests that calling a professor-only function from a student account throws the correct Solidity custom error.
- **Event assertions**: `emitWithArgs(tx, contract, "AnnouncementPublished", [...])` — tests that the emitted event carries the expected indexed arguments.
- **Hash verification**: tests compute `keccak256(stringToBytes(content))` in TypeScript and compare against on-chain return values to verify tamper-detection works.

---

## 6. Start a Local Blockchain Node

Open a **dedicated terminal** (this process runs in the foreground):

```bash
npx hardhat node
```

**What this does:**
- Spins up a local Ethereum-compatible JSON-RPC server at `http://127.0.0.1:8545`.
- Creates **20 test accounts**, each pre-funded with **10 000 ETH** (fake, local only).
- Chain ID is **31337** (the standard Hardhat development chain ID).

**Important — keep this terminal running.** All subsequent steps talk to this node.

You will see output like:

```
Started HTTP and WebSocket JSON-RPC server at http://127.0.0.1:8545/

Accounts
========
Account #0: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 (10000 ETH)
  Private Key: 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

Account #1: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 (10000 ETH)
  Private Key: 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d

Account #2: 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC (10000 ETH)
  Private Key: 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a
...
```

**Save these accounts — you will use them for roles:**

| Account | Intended Role |
|---|---|
| #0 `0xf39F...2266` | **Admin** (deployer) — automatically gets DEFAULT_ADMIN_ROLE |
| #1 `0x7099...79C8` | **Professor** |
| #2 `0x3C44...93BC` | **Student** (group "MF1") |
| #3 (or others) | Additional students / groups |

---

## 7. Deploy the Contracts

In a **second terminal**, run:

```bash
npm run deploy:local
```

Or equivalently:

```bash
npx hardhat ignition deploy ignition/modules/deploy.ts --network localhost
```

When prompted to confirm, type `y` and press Enter.

**What this does:**
1. Connects to the local Hardhat node (started in step 6).
2. Uses **Account #0** (the first test account) as the deployer.
3. Deploys the four contracts **in dependency order**:
   - `RoleManager(deployer)` — gives deployer the admin role.
   - `AnnouncementLog(roleManager)` — references RoleManager for permission checks.
   - `DocumentRegistry(roleManager)` — same.
   - `AcknowledgmentLog(roleManager, announcementLog)` — references both.

**Expected output:**

```
✔ Confirm deploy to network localhost (31337)? … yes

AcademicAssistant#RoleManager - deployed     → 0x5FbDB2315678afecb367f032d93F642f64180aa3
AcademicAssistant#AnnouncementLog - deployed  → 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
AcademicAssistant#DocumentRegistry - deployed → 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
AcademicAssistant#AcknowledgmentLog - deployed→ 0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9
```

> **Copy the four deployed addresses** — you will need them for the backend `.env` file in step 9.

---

## 8. Assign Roles On-Chain

The deployment only creates the contracts and gives the deployer `DEFAULT_ADMIN_ROLE`. Now you need to assign **professor** and **student** roles to specific test accounts.

Open the Hardhat console connected to your local node:

```bash
npx hardhat console --network localhost
```

Then run the following commands inside the console:

```javascript
// Get the RoleManager contract
const roleManager = await hre.viem.getContractAt(
  "RoleManager",
  "0x5FbDB2315678afecb367f032d93F642f64180aa3"   // ← your RoleManager address
);

// Role constants (same keccak256 hashes as in the Solidity contract)
const { keccak256, stringToBytes } = await import("viem");
const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));
const STUDENT_ROLE   = keccak256(stringToBytes("STUDENT_ROLE"));

// ── Grant professor role to Account #1 ──
await roleManager.write.grantRole([
  PROFESSOR_ROLE,
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
]);
await roleManager.write.assignGroup([
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "all"
]);

// ── Grant student role to Account #2 (group MF1) ──
await roleManager.write.grantRole([
  STUDENT_ROLE,
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
]);
await roleManager.write.assignGroup([
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  "MF1"
]);

// ── (Optional) Grant student role to Account #3 (group MF2) ──
await roleManager.write.grantRole([
  STUDENT_ROLE,
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906"
]);
await roleManager.write.assignGroup([
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  "MF2"
]);
```

**Why this matters:** The smart contracts enforce roles. If a student address doesn't have `STUDENT_ROLE`, the `acknowledge()` function will revert with `NotStudent`. If a professor address doesn't have `PROFESSOR_ROLE`, `publish()` will revert with `NotProfessor`. Group assignments determine which announcements a student can see and acknowledge.

Exit the console with `.exit` or Ctrl+D.

---

## 9. Configure the Backend

### 9.1 — Create the `.env` file

```bash
cd backend
cp .env.example .env
```

### 9.2 — Edit `.env` with the correct values

Open `backend/.env` and fill in:

```env
# ── Server ──────────────────────────────────────────
PORT=3000

# ── Blockchain / RPC ────────────────────────────────
RPC_URL=http://127.0.0.1:8545

# Private key of the DEPLOYER (Account #0) — the backend uses this to
# submit write transactions (publish announcements, register documents).
BACKEND_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

# ── Deployed Contract Addresses ─────────────────────
# Paste the addresses from step 7 output (yours may differ if redeployed)
ROLE_MANAGER_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
ANNOUNCEMENT_LOG_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
DOCUMENT_REGISTRY_ADDRESS=0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
ACKNOWLEDGMENT_LOG_ADDRESS=0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9

# ── ABI / Artifacts path ─────────────────────────────
ARTIFACTS_DIR=../artifacts/contracts

# ── LLM / Embedding (OpenAI-compatible) ─────────────
# Leave LLM_API_KEY empty to use the dev-mode fallback (no real AI calls).
LLM_API_KEY=
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
EMBEDDING_MODEL=text-embedding-3-small
```

**Key explanations:**

- `BACKEND_PRIVATE_KEY` — the backend signs on-chain write transactions (publish, register) with this key. It **must** be the deployer key (Account #0) because only the admin has granted roles from this account. In a real deployment, you would grant `PROFESSOR_ROLE` to this key or use a dedicated operational key.
- `ARTIFACTS_DIR` — points to the compiled ABIs so the backend can encode/decode contract calls.
- `LLM_API_KEY` — if left blank, the AI chat route falls back to a deterministic dev mode that returns a summary of retrieved context rather than calling an LLM. To enable real AI answers, provide an OpenAI API key (or any OpenAI-compatible endpoint).

> ⚠️ **BACKEND_PRIVATE_KEY** uses a **Hardhat test account** — this is fake ETH on a local chain. **Never** use a real private key with real funds here.

---

## 10. Start the Backend Server

```bash
cd backend
npm run dev
```

**What this does:**
- Starts the Express server on `http://localhost:3000` using `ts-node-dev` (auto-restarts on file changes).
- Loads ABIs from `artifacts/contracts/`, creates `viem` clients connected to the local node.
- Exposes these REST endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| GET | `/api/announcements` | List all announcements (with plaintext content if stored) |
| POST | `/api/announcements` | Publish a new announcement (professor only) |
| GET | `/api/acknowledge/:id/status` | Acknowledgment status for an announcement |
| POST | `/api/acknowledge` | Get calldata for MetaMask acknowledgment transaction |
| POST | `/api/document` | Upload & register a document hash on-chain |
| GET | `/api/verify?hash=0x...` | Verify a hash against all on-chain records |
| GET | `/api/verify/:id?hash=0x...` | Verify a specific announcement by ID |
| POST | `/api/chat` | RAG-powered AI Q&A (student only) |

**Expected output:**
```
[Backend] Listening on http://localhost:3000
```

You can verify it is running:
```bash
curl http://localhost:3000/health
# → {"status":"ok","timestamp":"..."}
```

---

## 11. Set Up MetaMask

### 11.1 — Add the Hardhat local network

1. Open MetaMask → Settings → Networks → **Add Network** → **Add a network manually**.
2. Fill in:
   - **Network Name:** Hardhat Local
   - **RPC URL:** `http://127.0.0.1:8545`
   - **Chain ID:** `31337`
   - **Currency Symbol:** ETH
3. Save and switch to this network.

### 11.2 — Import test accounts

1. In MetaMask, click the account icon → **Import Account**.
2. Paste the **private key** of the account you want to use:

| Role | Private Key |
|---|---|
| Professor (Account #1) | `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d` |
| Student (Account #2, MF1) | `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a` |
| Student (Account #3, MF2) | `0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6` |

3. You should see each imported account with ~10,000 ETH.

> These are **test accounts only**. They work exclusively on the local Hardhat chain.

---

## 12. Open the Frontend

The frontend is **plain HTML files**, but **MetaMask requires them to be served over HTTP/HTTPS** (it does not inject the wallet into `file://` URLs).

You must serve the files using a local web server. Open a new terminal in the project root and run:

```bash
npx serve frontend -p 8080
```

Then, open these URLs in your browser:

### Professor Dashboard
👉 **[http://localhost:8080/professor](http://localhost:8080/professor)**

### Student Portal
👉 **[http://localhost:8080/student](http://localhost:8080/student)**

> **Important:** Make sure you select the correct MetaMask account before connecting:
> - Professor page → switch MetaMask to the **professor account** (Account #1).
> - Student page → switch MetaMask to the **student account** (Account #2 or #3).

Both pages have a **"Connect Wallet"** button. Click it to trigger the MetaMask connection flow. The app will:
1. Call `eth_requestAccounts` to get the current wallet address.
2. Ask MetaMask to sign an authentication message (`personal_sign`).
3. Send the address + signature to the backend, which verifies it on-chain.

---

## 13. Demo Walkthrough

Here is a full feature walkthrough once everything is running:

### 13.1 — Professor publishes an announcement

1. Open the **Professor Dashboard** and connect with the professor account.
2. Fill in the **Publish Announcement** form:
   - **Title:** "Midterm Exam Schedule"
   - **Content:** "The midterm exam will be held on Friday at 2 PM in Room A101."
   - **Category:** "exam"
   - **Target Group:** "MF1" (or "all" for everyone)
3. Click **Publish**.

**What happens behind the scenes:**
- The frontend sends `POST /api/announcements` with the title, content, category, and target group.
- The backend computes `SHA-256(content)` → a `bytes32` hash.
- The backend calls `AnnouncementLog.publish(hash, category, targetGroup)` on-chain using the deployer key.
- The blockchain emits an `AnnouncementPublished` event. The hash is now immutable on-chain.
- The backend caches the plaintext content in memory and returns the announcement ID.

### 13.2 — Student views announcements & acknowledges

1. Open the **Student Portal** and connect with a student account (Account #2, group MF1).
2. The announcement feed loads automatically — you should see the "Midterm Exam Schedule" announcement.
3. Click **Acknowledge** on the announcement.

**What happens behind the scenes:**
- The frontend calls `POST /api/acknowledge` with the announcement ID.
- The backend returns **calldata** — a pre-encoded transaction payload targeting `AcknowledgmentLog.acknowledge(id)`.
- The frontend sends this calldata as an `eth_sendTransaction` through MetaMask.
- **The student signs the transaction with their own wallet** (not the backend key). This is important: acknowledgments are signed by the student, providing cryptographic proof.
- The `AcknowledgmentLog` contract checks:
  - Is caller a student? (`STUDENT_ROLE`)
  - Does the announcement exist?
  - Is the student in the correct group (or is the announcement targeted at "all")?
  - Has the student already acknowledged? (prevents double-acking)
- On success, it emits `Acknowledged(id, studentAddress, timestamp)`.

### 13.3 — Professor views acknowledgment status

1. On the Professor Dashboard, go to the **Acknowledgment Tracker** section.
2. Select an announcement ID.
3. The table shows **all students** who have acknowledged, with their wallet address, group, and timestamp.

### 13.4 — Professor uploads a document

1. On the Professor Dashboard, go to the **Documents** tab.
2. Upload a file (e.g., a PDF syllabus).
3. Fill in the target group and click **Register**.

**What happens:**
- The frontend sends the file as `multipart/form-data` to `POST /api/document`.
- The backend hashes the file with SHA-256 and calls `DocumentRegistry.register(hash, fileName, targetGroup)` on-chain.
- The hash is now permanently recorded — any future verification can confirm the file hasn't been altered.

### 13.5 — Verify a document

1. On either the Professor or Student page, go to the **Verify** section.
2. Drag-and-drop a file (or select it).
3. The frontend computes the SHA-256 hash locally (using the Web Crypto API — no upload needed).
4. It calls `GET /api/verify?hash=0x...` on the backend.
5. The backend checks the hash against **both** `DocumentRegistry` and `AnnouncementLog`.
6. If a match is found, it returns the on-chain record (publisher, timestamp, file name / category).

### 13.6 — Student uses the AI chat

1. On the Student Portal, open the **AI Chat** panel.
2. Type a question like: "When is the midterm exam?"
3. Click Send.

**What happens:**
- `POST /api/chat` with the question and conversation history.
- The backend's **RAG pipeline**:
  1. **Retrieves** relevant text chunks from the in-memory vector store (announcements and documents are indexed when published).
  2. Builds a **system prompt** with the student's identity, group, and retrieved context.
  3. Calls the **LLM API** (or dev fallback) to generate a grounded answer.
- The answer is returned and displayed in the chat panel.

> **Dev mode (no API key):** If `LLM_API_KEY` is empty, the chat returns a structured summary of the retrieved context instead of an LLM-generated answer. This is sufficient for demonstrating the RAG retrieval pipeline.

---

## 14. Troubleshooting

### "nonce too high" error in MetaMask

If you restart the Hardhat node, MetaMask may have cached a higher nonce from the previous session.

**Fix:** MetaMask → Settings → Advanced → **Clear activity tab data** (or "Reset account").

### Backend can't connect to node

Make sure the Hardhat node (`npx hardhat node`) is running in a separate terminal. Check that `RPC_URL` in `.env` matches `http://127.0.0.1:8545`.

### "AccessControlUnauthorizedAccount" revert

This means you're calling a role-restricted function from an account that hasn't been granted the required role. Go back to **Step 8** and verify the roles were assigned correctly:

```javascript
// In Hardhat console:
await roleManager.read.isProfessor(["0x70997970C51812dc3A010C7d01b50e0d17dc79C8"]);
// → true

await roleManager.read.isStudent(["0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"]);
// → true
```

### Contract addresses don't match

Every time you restart the Hardhat node, the blockchain state is reset. You must **redeploy** and update the addresses in `backend/.env`.

### "GroupMismatch" when acknowledging

The student's group (from `RoleManager.getGroup()`) doesn't match the announcement's `targetGroup`. Either:
- The announcement was targeted at a specific group (e.g., "MF2") and the student is in "MF1".
- The student wasn't assigned a group. Go back to Step 8 and run `assignGroup`.

### Backend TypeScript errors

```bash
cd backend
npx tsc --noEmit
```

All type errors should be resolved. If you see artifact-related errors, make sure you've compiled contracts first (`npx hardhat compile` in the project root).

### Tests fail

```bash
npx hardhat test
```

All 40 tests should pass. If they don't after making changes, the test output will indicate which assertion failed and why.

---

## Quick Reference — Command Cheat Sheet

```bash
# ── From project root ──────────────────────────────

npm install                    # Install root deps (Hardhat, OZ)
cd backend && npm install      # Install backend deps

npx hardhat compile            # Compile Solidity → ABI + bytecode
npx hardhat test               # Run all 40 contract tests
npx hardhat node               # Start local blockchain (keep running)

# In a second terminal:
npm run deploy:local           # Deploy all 4 contracts
npx hardhat console --network localhost   # Interactive console for role setup

# ── From backend/ ──────────────────────────────────

cp .env.example .env           # Create env file
# Edit .env with deployed addresses and private key
npm run dev                    # Start backend (auto-reload)
npm run build                  # Compile TypeScript (for production)
npm start                      # Run compiled JS (production)

# ── Frontend ───────────────────────────────────────

# Just open in browser:
# frontend/professor/index.html
# frontend/student/index.html
```

---

## Architecture Summary

```
┌─────────────┐      personal_sign        ┌──────────────┐
│   Browser    │ ◄──────────────────────►  │   MetaMask   │
│  (Frontend)  │      eth_sendTransaction  │   (Wallet)   │
│  HTML/CSS/JS │                           └──────┬───────┘
└──────┬───────┘                                  │
       │  REST API                                │ JSON-RPC
       │  (fetch)                                 │
       ▼                                          ▼
┌──────────────┐     viem clients        ┌────────────────┐
│   Backend    │ ◄─────────────────────► │  Hardhat Node  │
│  Express.js  │     read / write        │  (Local EVM)   │
│  + RAG AI    │                         │                │
└──────────────┘                         │  ┌───────────┐ │
                                         │  │ RoleManager│ │
                                         │  │ Announce.. │ │
                                         │  │ Document.. │ │
                                         │  │ Acknowledg.│ │
                                         │  └───────────┘ │
                                         └────────────────┘
```

- **Frontend → MetaMask**: Signature-based auth + student acknowledgment transactions.
- **Frontend → Backend**: All reads (announcements, documents, verify) and writes that need the backend key (publish, register).
- **Backend → Hardhat Node**: On-chain reads (getAnnouncement, verify, role checks) and writes (publish, register) via `viem`.
- **MetaMask → Hardhat Node**: Student acknowledgment transactions go directly on-chain.

---

*This guide was generated for the Decentralised Academic Assistant project — a Hardhat v3 + Solidity 0.8.28 + Express + vanilla JS dApp.*

/**
 * Blockchain service — viem clients and typed wrappers for all contract interactions.
 *
 * Uses a public client for read operations and a wallet client (backed by the
 * backend's private key from .env) for write operations triggered server-side.
 * Student-initiated writes (acknowledge) are handled by the frontend via MetaMask.
 */

import {
  createPublicClient,
  createWalletClient,
  http,
  getContract,
  parseEventLogs,
  encodeAbiParameters,
  keccak256,
  toBytes,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";

import {
  ROLE_MANAGER_ADDRESS,
  ANNOUNCEMENT_LOG_ADDRESS,
  DOCUMENT_REGISTRY_ADDRESS,
  ACKNOWLEDGMENT_LOG_ADDRESS,
  RoleManagerAbi,
  AnnouncementLogAbi,
  DocumentRegistryAbi,
  AcknowledgmentLogAbi,
} from "../config/contracts";

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const BACKEND_PRIVATE_KEY = process.env.BACKEND_PRIVATE_KEY as
  | `0x${string}`
  | undefined;

// ── Clients ────────────────────────────────────────────────────────────────

export const publicClient = createPublicClient({
  chain: hardhat,
  transport: http(RPC_URL),
});

export const walletClient = BACKEND_PRIVATE_KEY
  ? createWalletClient({
      account: privateKeyToAccount(BACKEND_PRIVATE_KEY),
      chain: hardhat,
      transport: http(RPC_URL),
    })
  : null;

// ── Contract instances (read) ──────────────────────────────────────────────

export const roleManagerContract = getContract({
  address: ROLE_MANAGER_ADDRESS,
  abi: RoleManagerAbi,
  client: publicClient,
});

export const announcementLogContract = getContract({
  address: ANNOUNCEMENT_LOG_ADDRESS,
  abi: AnnouncementLogAbi,
  client: publicClient,
});

export const documentRegistryContract = getContract({
  address: DOCUMENT_REGISTRY_ADDRESS,
  abi: DocumentRegistryAbi,
  client: publicClient,
});

export const acknowledgmentLogContract = getContract({
  address: ACKNOWLEDGMENT_LOG_ADDRESS,
  abi: AcknowledgmentLogAbi,
  client: publicClient,
});

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Compute SHA-256 hash of a string and return it as a 0x bytes32 hex string.
 * Uses Node.js crypto — same algorithm as the document verifier in the frontend
 * (Web Crypto API SHA-256).
 */
export function sha256ToBytes32(input: Buffer | string): `0x${string}` {
  const { createHash } = require("crypto") as typeof import("crypto");
  const hash = createHash("sha256")
    .update(typeof input === "string" ? Buffer.from(input, "utf-8") : input)
    .digest("hex");
  return `0x${hash}` as `0x${string}`;
}

// ── Role / group reads ─────────────────────────────────────────────────────

export async function getRole(address: `0x${string}`): Promise<string> {
  const PROFESSOR_ROLE = keccak256(toBytes("PROFESSOR_ROLE"));
  const STUDENT_ROLE = keccak256(toBytes("STUDENT_ROLE"));

  const isProfessor = await publicClient.readContract({
    address: ROLE_MANAGER_ADDRESS,
    abi: RoleManagerAbi,
    functionName: "isProfessor",
    args: [address],
  });
  if (isProfessor) return "professor";

  const isStudent = await publicClient.readContract({
    address: ROLE_MANAGER_ADDRESS,
    abi: RoleManagerAbi,
    functionName: "isStudent",
    args: [address],
  });
  if (isStudent) return "student";

  return "unknown";
}

export async function getGroup(address: `0x${string}`): Promise<string> {
  return publicClient.readContract({
    address: ROLE_MANAGER_ADDRESS,
    abi: RoleManagerAbi,
    functionName: "getGroup",
    args: [address],
  }) as Promise<string>;
}

// ── Announcement writes ────────────────────────────────────────────────────

export async function publishAnnouncement(
  contentHash: `0x${string}`,
  category: string,
  targetGroup: string,
): Promise<`0x${string}`> {
  if (!walletClient) throw new Error("Backend wallet not configured");
  return walletClient.writeContract({
    address: ANNOUNCEMENT_LOG_ADDRESS,
    abi: AnnouncementLogAbi,
    functionName: "publish",
    args: [contentHash, category, targetGroup],
  });
}

// ── Announcement reads ─────────────────────────────────────────────────────

export async function getAnnouncementCount(): Promise<bigint> {
  return publicClient.readContract({
    address: ANNOUNCEMENT_LOG_ADDRESS,
    abi: AnnouncementLogAbi,
    functionName: "announcementCount",
  }) as Promise<bigint>;
}

export async function getAnnouncement(id: bigint): Promise<{
  contentHash: `0x${string}`;
  category: string;
  targetGroup: string;
  timestamp: bigint;
  publisher: `0x${string}`;
}> {
  return publicClient.readContract({
    address: ANNOUNCEMENT_LOG_ADDRESS,
    abi: AnnouncementLogAbi,
    functionName: "getAnnouncement",
    args: [id],
  }) as Promise<{
    contentHash: `0x${string}`;
    category: string;
    targetGroup: string;
    timestamp: bigint;
    publisher: `0x${string}`;
  }>;
}

export async function verifyAnnouncement(
  id: bigint,
  contentHash: `0x${string}`,
): Promise<boolean> {
  return publicClient.readContract({
    address: ANNOUNCEMENT_LOG_ADDRESS,
    abi: AnnouncementLogAbi,
    functionName: "verify",
    args: [id, contentHash],
  }) as Promise<boolean>;
}

// ── Document writes ────────────────────────────────────────────────────────

export async function registerDocument(
  fileHash: `0x${string}`,
  fileName: string,
  targetGroup: string,
): Promise<`0x${string}`> {
  if (!walletClient) throw new Error("Backend wallet not configured");
  return walletClient.writeContract({
    address: DOCUMENT_REGISTRY_ADDRESS,
    abi: DocumentRegistryAbi,
    functionName: "register",
    args: [fileHash, fileName, targetGroup],
  });
}

// ── Acknowledgment reads ───────────────────────────────────────────────────

export async function getAcknowledgmentStatus(
  announcementId: bigint,
  studentAddress: `0x${string}`,
): Promise<{ acknowledged: boolean; timestamp: bigint }> {
  const acknowledged = (await publicClient.readContract({
    address: ACKNOWLEDGMENT_LOG_ADDRESS,
    abi: AcknowledgmentLogAbi,
    functionName: "hasAcknowledged",
    args: [announcementId, studentAddress],
  })) as boolean;

  const timestamp = acknowledged
    ? ((await publicClient.readContract({
        address: ACKNOWLEDGMENT_LOG_ADDRESS,
        abi: AcknowledgmentLogAbi,
        functionName: "getAcknowledgmentTimestamp",
        args: [announcementId, studentAddress],
      })) as bigint)
    : 0n;

  return { acknowledged, timestamp };
}

// ── Event log queries ──────────────────────────────────────────────────────

export async function fetchAllAnnouncementEvents(): Promise<
  Array<{
    id: bigint;
    contentHash: `0x${string}`;
    category: string;
    targetGroup: string;
    publisher: `0x${string}`;
    timestamp: bigint;
    blockNumber: bigint;
  }>
> {
  const logs = await publicClient.getLogs({
    address: ANNOUNCEMENT_LOG_ADDRESS,
    fromBlock: 0n,
    toBlock: "latest",
  });

  const parsed = (parseEventLogs({
    abi: AnnouncementLogAbi,
    logs,
    eventName: "AnnouncementPublished",
  }) as unknown) as Array<{
    args: {
      id: bigint;
      contentHash: `0x${string}`;
      category: string;
      targetGroup: string;
      publisher: `0x${string}`;
      timestamp: bigint;
    };
    blockNumber: bigint;
  }>;

  return parsed.map((log) => ({
    ...log.args,
    blockNumber: log.blockNumber,
  }));
}

// ── Document reads ─────────────────────────────────────────────────────────

export async function getDocumentCount(): Promise<bigint> {
  return publicClient.readContract({
    address: DOCUMENT_REGISTRY_ADDRESS,
    abi: DocumentRegistryAbi,
    functionName: "documentCount",
  }) as Promise<bigint>;
}

export async function getDocumentById(id: bigint): Promise<{
  fileHash: `0x${string}`;
  fileName: string;
  targetGroup: string;
  timestamp: bigint;
  publisher: `0x${string}`;
}> {
  return publicClient.readContract({
    address: DOCUMENT_REGISTRY_ADDRESS,
    abi: DocumentRegistryAbi,
    functionName: "getDocument",
    args: [id],
  }) as Promise<{
    fileHash: `0x${string}`;
    fileName: string;
    targetGroup: string;
    timestamp: bigint;
    publisher: `0x${string}`;
  }>;
}

export async function verifyDocumentById(
  id: bigint,
  fileHash: `0x${string}`,
): Promise<boolean> {
  return publicClient.readContract({
    address: DOCUMENT_REGISTRY_ADDRESS,
    abi: DocumentRegistryAbi,
    functionName: "verifyDocument",
    args: [id, fileHash],
  }) as Promise<boolean>;
}

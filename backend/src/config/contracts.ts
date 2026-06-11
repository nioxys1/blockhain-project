/**
 * Contract addresses and ABIs loaded after deployment.
 *
 * After running `npx hardhat node` and deploying contracts, populate
 * ROLE_MANAGER_ADDRESS, ANNOUNCEMENT_LOG_ADDRESS, etc. in `.env`.
 * ABIs are loaded from the Hardhat artifacts directory.
 */

import { readFileSync } from "fs";
import { join } from "path";

function loadAbi(contractName: string): readonly object[] {
  const artifactsDir =
    process.env.ARTIFACTS_DIR ??
    join(__dirname, "../../../artifacts/contracts");
  const filePath = join(
    artifactsDir,
    `${contractName}.sol`,
    `${contractName}.json`,
  );
  const artifact = JSON.parse(readFileSync(filePath, "utf-8")) as {
    abi: readonly object[];
  };
  return artifact.abi;
}

export const ROLE_MANAGER_ADDRESS =
  (process.env.ROLE_MANAGER_ADDRESS as `0x${string}`) ?? "0x";
export const ANNOUNCEMENT_LOG_ADDRESS =
  (process.env.ANNOUNCEMENT_LOG_ADDRESS as `0x${string}`) ?? "0x";
export const DOCUMENT_REGISTRY_ADDRESS =
  (process.env.DOCUMENT_REGISTRY_ADDRESS as `0x${string}`) ?? "0x";
export const ACKNOWLEDGMENT_LOG_ADDRESS =
  (process.env.ACKNOWLEDGMENT_LOG_ADDRESS as `0x${string}`) ?? "0x";

export const RoleManagerAbi = loadAbi("RoleManager");
export const AnnouncementLogAbi = loadAbi("AnnouncementLog");
export const DocumentRegistryAbi = loadAbi("DocumentRegistry");
export const AcknowledgmentLogAbi = loadAbi("AcknowledgmentLog");

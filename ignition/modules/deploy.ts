import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Hardhat Ignition deployment module for all four Academic Assistant contracts.
 *
 * Deployment order matters — RoleManager must be deployed first because
 * AnnouncementLog and DocumentRegistry depend on its address, and
 * AcknowledgmentLog depends on both RoleManager and AnnouncementLog.
 */
const AcademicAssistantModule = buildModule("AcademicAssistant", (m) => {
  // ── 1. RoleManager ────────────────────────────────────────────────────────
  // The deployer account becomes the initial admin (DEFAULT_ADMIN_ROLE).
  const deployer = m.getAccount(0);

  const roleManager = m.contract("RoleManager", [deployer]);

  // ── 2. AnnouncementLog ────────────────────────────────────────────────────
  const announcementLog = m.contract("AnnouncementLog", [roleManager]);

  // ── 3. DocumentRegistry ───────────────────────────────────────────────────
  const documentRegistry = m.contract("DocumentRegistry", [roleManager]);

  // ── 4. AcknowledgmentLog ──────────────────────────────────────────────────
  const acknowledgmentLog = m.contract("AcknowledgmentLog", [
    roleManager,
    announcementLog,
  ]);

  return { roleManager, announcementLog, documentRegistry, acknowledgmentLog };
});

export default AcademicAssistantModule;

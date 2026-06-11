import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import hre from "hardhat";
import { keccak256, stringToBytes } from "viem";
import { anyValue } from "@nomicfoundation/hardhat-viem-assertions/predicates";

const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));
const STUDENT_ROLE = keccak256(stringToBytes("STUDENT_ROLE"));

function hash(text: string): `0x${string}` {
  return keccak256(stringToBytes(text));
}

describe("AcknowledgmentLog", () => {
  let viem: Awaited<ReturnType<typeof hre.network.connect>>["viem"];
  let walletClients: Awaited<ReturnType<typeof viem.getWalletClients>>;
  let admin: (typeof walletClients)[0];
  let professor: (typeof walletClients)[0];
  let studentMF1: (typeof walletClients)[0];
  let studentMF2: (typeof walletClients)[0];

  let roleManager: Awaited<ReturnType<typeof viem.deployContract<"RoleManager">>>;
  let announcementLog: Awaited<ReturnType<typeof viem.deployContract<"AnnouncementLog">>>;
  let acknowledgmentLog: Awaited<ReturnType<typeof viem.deployContract<"AcknowledgmentLog">>>;

  // IDs published during setup
  let announcementIdAll: bigint;       // targetGroup "all"
  let announcementIdMF1: bigint;       // targetGroup "MF1"

  before(async () => {
    const conn = await hre.network.connect();
    viem = conn.viem;
    walletClients = await viem.getWalletClients();
    [admin, professor, studentMF1, studentMF2] = walletClients;

    roleManager = await viem.deployContract("RoleManager", [
      admin.account.address,
    ]);

    // Roles
    await roleManager.write.grantRole(
      [PROFESSOR_ROLE, professor.account.address],
      { account: admin.account },
    );
    await roleManager.write.grantRole(
      [STUDENT_ROLE, studentMF1.account.address],
      { account: admin.account },
    );
    await roleManager.write.grantRole(
      [STUDENT_ROLE, studentMF2.account.address],
      { account: admin.account },
    );

    // Groups
    await roleManager.write.assignGroup(
      [studentMF1.account.address, "MF1"],
      { account: admin.account },
    );
    await roleManager.write.assignGroup(
      [studentMF2.account.address, "MF2"],
      { account: admin.account },
    );

    announcementLog = await viem.deployContract("AnnouncementLog", [
      roleManager.address,
    ]);

    acknowledgmentLog = await viem.deployContract("AcknowledgmentLog", [
      roleManager.address,
      announcementLog.address,
    ]);

    // Publish two announcements for testing
    await announcementLog.write.publish(
      [hash("For everyone"), "general", "all"],
      { account: professor.account },
    );
    announcementIdAll = await announcementLog.read.announcementCount();

    await announcementLog.write.publish(
      [hash("Only MF1"), "exam", "MF1"],
      { account: professor.account },
    );
    announcementIdMF1 = await announcementLog.read.announcementCount();
  });

  describe("acknowledge()", () => {
    it("student in correct group can acknowledge an 'all' announcement", async () => {
      await acknowledgmentLog.write.acknowledge([announcementIdAll], {
        account: studentMF1.account,
      });

      const acknowledged = await acknowledgmentLog.read.hasAcknowledged([
        announcementIdAll,
        studentMF1.account.address,
      ]);
      assert.equal(acknowledged, true);
    });

    it("acknowledge() emits Acknowledged event", async () => {
      await viem.assertions.emitWithArgs(
        acknowledgmentLog.write.acknowledge([announcementIdAll], {
          account: studentMF2.account,
        }),
        acknowledgmentLog,
        "Acknowledged",
        [
          announcementIdAll,
          (addr: string) => addr.toLowerCase() === studentMF2.account.address.toLowerCase(),
          anyValue,
        ],
      );
    });

    it("student in MF1 can acknowledge MF1-only announcement", async () => {
      await acknowledgmentLog.write.acknowledge([announcementIdMF1], {
        account: studentMF1.account,
      });

      const acknowledged = await acknowledgmentLog.read.hasAcknowledged([
        announcementIdMF1,
        studentMF1.account.address,
      ]);
      assert.equal(acknowledged, true);
    });

    it("student in MF2 cannot acknowledge MF1-only announcement (GroupMismatch)", async () => {
      await viem.assertions.revertWithCustomError(
        acknowledgmentLog.write.acknowledge([announcementIdMF1], {
          account: studentMF2.account,
        }),
        acknowledgmentLog,
        "GroupMismatch",
      );
    });

    it("non-student cannot acknowledge (NotStudent)", async () => {
      await viem.assertions.revertWithCustomError(
        acknowledgmentLog.write.acknowledge([announcementIdAll], {
          account: professor.account,
        }),
        acknowledgmentLog,
        "NotStudent",
      );
    });

    it("double acknowledgment reverts (AlreadyAcknowledged)", async () => {
      // studentMF1 already acknowledged announcementIdAll in earlier test
      await viem.assertions.revertWithCustomError(
        acknowledgmentLog.write.acknowledge([announcementIdAll], {
          account: studentMF1.account,
        }),
        acknowledgmentLog,
        "AlreadyAcknowledged",
      );
    });

    it("acknowledging non-existent announcement reverts (AnnouncementNotFound)", async () => {
      await viem.assertions.revertWithCustomError(
        acknowledgmentLog.write.acknowledge([9999n], {
          account: studentMF1.account,
        }),
        acknowledgmentLog,
        "AnnouncementNotFound",
      );
    });
  });

  describe("hasAcknowledged()", () => {
    it("returns false before acknowledgment", async () => {
      const stranger = walletClients[5];

      // Give stranger student role + group for this read test
      await roleManager.write.grantRole(
        [STUDENT_ROLE, stranger.account.address],
        { account: admin.account },
      );
      await roleManager.write.assignGroup(
        [stranger.account.address, "all"],
        { account: admin.account },
      );

      const result = await acknowledgmentLog.read.hasAcknowledged([
        announcementIdAll,
        stranger.account.address,
      ]);
      assert.equal(result, false);
    });
  });

  describe("getAcknowledgmentTimestamp()", () => {
    it("returns non-zero timestamp after acknowledgment", async () => {
      const ts = await acknowledgmentLog.read.getAcknowledgmentTimestamp([
        announcementIdAll,
        studentMF1.account.address,
      ]);
      assert.ok(ts > 0n, "timestamp should be positive after acknowledgment");
    });

    it("returns 0 for unacknowledged student", async () => {
      const fresh = walletClients[6];
      const ts = await acknowledgmentLog.read.getAcknowledgmentTimestamp([
        announcementIdAll,
        fresh.account.address,
      ]);
      assert.equal(ts, 0n);
    });
  });
});

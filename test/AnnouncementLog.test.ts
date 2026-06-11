import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import hre from "hardhat";
import { keccak256, stringToBytes } from "viem";
import { anyValue } from "@nomicfoundation/hardhat-viem-assertions/predicates";

const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));
const STUDENT_ROLE = keccak256(stringToBytes("STUDENT_ROLE"));

/**
 * Helper: compute a SHA-256-like content hash using keccak256 for test purposes.
 * In production the backend computes crypto.createHash("sha256") and passes a bytes32.
 */
function contentHash(text: string): `0x${string}` {
  return keccak256(stringToBytes(text));
}

describe("AnnouncementLog", () => {
  let viem: Awaited<ReturnType<typeof hre.network.connect>>["viem"];
  let walletClients: Awaited<ReturnType<typeof viem.getWalletClients>>;
  let admin: (typeof walletClients)[0];
  let professor: (typeof walletClients)[0];
  let student: (typeof walletClients)[0];

  let roleManager: Awaited<ReturnType<typeof viem.deployContract<"RoleManager">>>;
  let announcementLog: Awaited<ReturnType<typeof viem.deployContract<"AnnouncementLog">>>;

  before(async () => {
    const conn = await hre.network.connect();
    viem = conn.viem;
    walletClients = await viem.getWalletClients();
    [admin, professor, student] = walletClients;

    roleManager = await viem.deployContract("RoleManager", [
      admin.account.address,
    ]);

    // Grant professor role
    await roleManager.write.grantRole(
      [PROFESSOR_ROLE, professor.account.address],
      { account: admin.account },
    );

    // Grant student role
    await roleManager.write.grantRole(
      [STUDENT_ROLE, student.account.address],
      { account: admin.account },
    );

    announcementLog = await viem.deployContract("AnnouncementLog", [
      roleManager.address,
    ]);
  });

  describe("publish()", () => {
    it("professor can publish an announcement", async () => {
      const hash = contentHash("Exam on April 15th, 9am.");
      const id = await announcementLog.write.publish(
        [hash, "exam", "all"],
        { account: professor.account },
      );
      assert.ok(id, "publish should return a transaction hash");

      const count = await announcementLog.read.announcementCount();
      assert.equal(count, 1n);
    });

    it("publish emits AnnouncementPublished event", async () => {
      const hash = contentHash("Homework deadline Friday.");
      await viem.assertions.emitWithArgs(
        announcementLog.write.publish([hash, "deadline", "MF1"], {
          account: professor.account,
        }),
        announcementLog,
        "AnnouncementPublished",
        [
          2n,
          hash,
          "deadline",
          "MF1",
          (addr: string) => addr.toLowerCase() === professor.account.address.toLowerCase(),
          anyValue,
        ],
      );
    });

    it("student cannot publish (revert NotProfessor)", async () => {
      const hash = contentHash("Fake announcement.");
      await viem.assertions.revertWithCustomError(
        announcementLog.write.publish([hash, "general", "all"], {
          account: student.account,
        }),
        announcementLog,
        "NotProfessor",
      );
    });

    it("non-role address cannot publish (revert NotProfessor)", async () => {
      const stranger = walletClients[4];
      const hash = contentHash("Fake announcement by stranger.");
      await viem.assertions.revertWithCustomError(
        announcementLog.write.publish([hash, "general", "all"], {
          account: stranger.account,
        }),
        announcementLog,
        "NotProfessor",
      );
    });

    it("publishing with empty hash reverts", async () => {
      const zeroHash = "0x" + "00".repeat(32) as `0x${string}`;
      await viem.assertions.revertWithCustomError(
        announcementLog.write.publish([zeroHash, "general", "all"], {
          account: professor.account,
        }),
        announcementLog,
        "EmptyHash",
      );
    });

    it("announcement count increments with each publish", async () => {
      const before = await announcementLog.read.announcementCount();

      await announcementLog.write.publish(
        [contentHash("Another one."), "general", "all"],
        { account: professor.account },
      );

      const after = await announcementLog.read.announcementCount();
      assert.equal(after - before, 1n);
    });
  });

  describe("verify()", () => {
    it("verify() returns true for the correct content hash", async () => {
      const text = "Verify me correctly.";
      const hash = contentHash(text);
      await announcementLog.write.publish([hash, "general", "all"], {
        account: professor.account,
      });

      const count = await announcementLog.read.announcementCount();
      const result = await announcementLog.read.verify([count, hash]);
      assert.equal(result, true);
    });

    it("verify() returns false for a tampered hash", async () => {
      const text = "Original content.";
      const hash = contentHash(text);
      await announcementLog.write.publish([hash, "general", "all"], {
        account: professor.account,
      });

      const count = await announcementLog.read.announcementCount();
      const tamperedHash = contentHash("Tampered content!");
      const result = await announcementLog.read.verify([count, tamperedHash]);
      assert.equal(result, false);
    });

    it("verify() reverts for non-existent ID", async () => {
      await viem.assertions.revertWithCustomError(
        announcementLog.read.verify([9999n, contentHash("fake")]),
        announcementLog,
        "AnnouncementNotFound",
      );
    });
  });

  describe("getAnnouncement()", () => {
    it("returns correct announcement data", async () => {
      const text = "Get me by ID.";
      const hash = contentHash(text);
      await announcementLog.write.publish([hash, "schedule", "MF2"], {
        account: professor.account,
      });

      const count = await announcementLog.read.announcementCount();
      const ann = await announcementLog.read.getAnnouncement([count]);

      assert.equal(ann.contentHash, hash);
      assert.equal(ann.category, "schedule");
      assert.equal(ann.targetGroup, "MF2");
      assert.equal(ann.publisher.toLowerCase(), professor.account.address.toLowerCase());
    });

    it("reverts for ID 0", async () => {
      await viem.assertions.revertWithCustomError(
        announcementLog.read.getAnnouncement([0n]),
        announcementLog,
        "AnnouncementNotFound",
      );
    });
  });
});

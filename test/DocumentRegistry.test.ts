import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import hre from "hardhat";
import { keccak256, stringToBytes } from "viem";
import { anyValue } from "@nomicfoundation/hardhat-viem-assertions/predicates";

const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));
const STUDENT_ROLE = keccak256(stringToBytes("STUDENT_ROLE"));

function fileHash(content: string): `0x${string}` {
  return keccak256(stringToBytes(content));
}

describe("DocumentRegistry", () => {
  let viem: Awaited<ReturnType<typeof hre.network.connect>>["viem"];
  let walletClients: Awaited<ReturnType<typeof viem.getWalletClients>>;
  let admin: (typeof walletClients)[0];
  let professor: (typeof walletClients)[0];
  let student: (typeof walletClients)[0];

  let roleManager: Awaited<ReturnType<typeof viem.deployContract<"RoleManager">>>;
  let documentRegistry: Awaited<ReturnType<typeof viem.deployContract<"DocumentRegistry">>>;

  before(async () => {
    const conn = await hre.network.connect();
    viem = conn.viem;
    walletClients = await viem.getWalletClients();
    [admin, professor, student] = walletClients;

    roleManager = await viem.deployContract("RoleManager", [
      admin.account.address,
    ]);

    await roleManager.write.grantRole(
      [PROFESSOR_ROLE, professor.account.address],
      { account: admin.account },
    );

    await roleManager.write.grantRole(
      [STUDENT_ROLE, student.account.address],
      { account: admin.account },
    );

    documentRegistry = await viem.deployContract("DocumentRegistry", [
      roleManager.address,
    ]);
  });

  describe("register()", () => {
    it("professor can register a document hash", async () => {
      const hash = fileHash("PDF content of exercises sheet 1");
      await documentRegistry.write.register(
        [hash, "exercises-sheet-1.pdf", "all"],
        { account: professor.account },
      );

      const count = await documentRegistry.read.documentCount();
      assert.equal(count, 1n);
    });

    it("register() emits DocumentRegistered event", async () => {
      const hash = fileHash("Lecture slides week 2");
      await viem.assertions.emitWithArgs(
        documentRegistry.write.register(
          [hash, "slides-week2.pdf", "MF1"],
          { account: professor.account },
        ),
        documentRegistry,
        "DocumentRegistered",
        [
          2n,
          hash,
          "slides-week2.pdf",
          "MF1",
          (addr: string) => addr.toLowerCase() === professor.account.address.toLowerCase(),
          anyValue,
        ],
      );
    });

    it("student cannot register a document (revert NotProfessor)", async () => {
      const hash = fileHash("Student fake file");
      await viem.assertions.revertWithCustomError(
        documentRegistry.write.register(
          [hash, "fake.pdf", "all"],
          { account: student.account },
        ),
        documentRegistry,
        "NotProfessor",
      );
    });

    it("registering with zero hash reverts", async () => {
      const zeroHash = "0x" + "00".repeat(32) as `0x${string}`;
      await viem.assertions.revertWithCustomError(
        documentRegistry.write.register(
          [zeroHash, "file.pdf", "all"],
          { account: professor.account },
        ),
        documentRegistry,
        "EmptyHash",
      );
    });

    it("document count increments with each registration", async () => {
      const before = await documentRegistry.read.documentCount();

      await documentRegistry.write.register(
        [fileHash("Another file"), "another.pdf", "MF2"],
        { account: professor.account },
      );

      const after = await documentRegistry.read.documentCount();
      assert.equal(after - before, 1n);
    });
  });

  describe("verifyDocument()", () => {
    it("verifyDocument() returns true for correct hash", async () => {
      const content = "Verified document content";
      const hash = fileHash(content);
      await documentRegistry.write.register(
        [hash, "verified.pdf", "all"],
        { account: professor.account },
      );

      const count = await documentRegistry.read.documentCount();
      const result = await documentRegistry.read.verifyDocument([count, hash]);
      assert.equal(result, true);
    });

    it("verifyDocument() returns false for tampered hash", async () => {
      const content = "Original document content";
      const hash = fileHash(content);
      await documentRegistry.write.register(
        [hash, "original.pdf", "all"],
        { account: professor.account },
      );

      const count = await documentRegistry.read.documentCount();
      const tamperedHash = fileHash("Tampered content");
      const result = await documentRegistry.read.verifyDocument([count, tamperedHash]);
      assert.equal(result, false);
    });

    it("verifyDocument() reverts for non-existent ID", async () => {
      await viem.assertions.revertWithCustomError(
        documentRegistry.read.verifyDocument([9999n, fileHash("fake")]),
        documentRegistry,
        "DocumentNotFound",
      );
    });
  });

  describe("getDocument()", () => {
    it("returns correct document metadata", async () => {
      const content = "Metadata test file";
      const hash = fileHash(content);
      await documentRegistry.write.register(
        [hash, "metadata-test.pdf", "MF1"],
        { account: professor.account },
      );

      const count = await documentRegistry.read.documentCount();
      const doc = await documentRegistry.read.getDocument([count]);

      assert.equal(doc.fileHash, hash);
      assert.equal(doc.fileName, "metadata-test.pdf");
      assert.equal(doc.targetGroup, "MF1");
      assert.equal(doc.publisher.toLowerCase(), professor.account.address.toLowerCase());
    });

    it("reverts for ID 0", async () => {
      await viem.assertions.revertWithCustomError(
        documentRegistry.read.getDocument([0n]),
        documentRegistry,
        "DocumentNotFound",
      );
    });
  });
});

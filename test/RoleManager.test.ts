import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import hre from "hardhat";
import { keccak256, stringToBytes } from "viem";

// Compute role constants matching keccak256("ROLE_NAME") used in RoleManager.sol
const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));
const STUDENT_ROLE = keccak256(stringToBytes("STUDENT_ROLE"));

describe("RoleManager", () => {
  let viem: Awaited<ReturnType<typeof hre.network.connect>>["viem"];
  let walletClients: Awaited<ReturnType<typeof viem.getWalletClients>>;
  let admin: (typeof walletClients)[0];
  let professor: (typeof walletClients)[0];
  let student: (typeof walletClients)[0];
  let stranger: (typeof walletClients)[0];

  let roleManager: Awaited<ReturnType<typeof viem.deployContract<"RoleManager">>>;

  before(async () => {
    const conn = await hre.network.connect();
    viem = conn.viem;

    walletClients = await viem.getWalletClients();
    [admin, professor, student, stranger] = walletClients;

    // Deploy fresh contract — deployer[0] becomes admin
    roleManager = await viem.deployContract("RoleManager", [
      admin.account.address,
    ]);
  });

  describe("Role assignment by admin", () => {
    it("admin can grant PROFESSOR_ROLE", async () => {
      await roleManager.write.grantRole(
        [PROFESSOR_ROLE, professor.account.address],
        { account: admin.account },
      );

      const result = await roleManager.read.isProfessor([
        professor.account.address,
      ]);
      assert.equal(result, true);
    });

    it("admin can grant STUDENT_ROLE", async () => {
      await roleManager.write.grantRole(
        [STUDENT_ROLE, student.account.address],
        { account: admin.account },
      );

      const result = await roleManager.read.isStudent([
        student.account.address,
      ]);
      assert.equal(result, true);
    });

    it("admin can assign a group to a student", async () => {
      await roleManager.write.assignGroup(
        [student.account.address, "MF1"],
        { account: admin.account },
      );

      const group = await roleManager.read.getGroup([student.account.address]);
      assert.equal(group, "MF1");
    });

    it("admin can assign a group to a professor", async () => {
      await roleManager.write.assignGroup(
        [professor.account.address, "all"],
        { account: admin.account },
      );

      const group = await roleManager.read.getGroup([
        professor.account.address,
      ]);
      assert.equal(group, "all");
    });
  });

  describe("Access control enforcement", () => {
    it("non-admin cannot grant PROFESSOR_ROLE (revert)", async () => {
      await viem.assertions.revertWithCustomError(
        roleManager.write.grantRole(
          [PROFESSOR_ROLE, stranger.account.address],
          { account: stranger.account },
        ),
        roleManager,
        "AccessControlUnauthorizedAccount",
      );
    });

    it("non-admin cannot assign group (revert)", async () => {
      await viem.assertions.revertWithCustomError(
        roleManager.write.assignGroup(
          [stranger.account.address, "MF2"],
          { account: stranger.account },
        ),
        roleManager,
        "AccessControlUnauthorizedAccount",
      );
    });
  });

  describe("Read functions", () => {
    it("isProfessor returns false for unassigned address", async () => {
      const result = await roleManager.read.isProfessor([
        stranger.account.address,
      ]);
      assert.equal(result, false);
    });

    it("isStudent returns false for unassigned address", async () => {
      const result = await roleManager.read.isStudent([
        stranger.account.address,
      ]);
      assert.equal(result, false);
    });

    it("getGroup returns empty string for unassigned address", async () => {
      const result = await roleManager.read.getGroup([
        stranger.account.address,
      ]);
      assert.equal(result, "");
    });
  });
});

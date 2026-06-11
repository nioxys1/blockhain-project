import hre from "hardhat";
import { keccak256, stringToBytes } from "viem";

async function main() {
  const roleManagerAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const roleManager = await hre.viem.getContractAt(
    "RoleManager",
    roleManagerAddress
  );

  const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));
  const STUDENT_ROLE = keccak256(stringToBytes("STUDENT_ROLE"));

  console.log("Granting professor role to Account #1...");
  await roleManager.write.grantRole([
    PROFESSOR_ROLE,
    "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
  ]);
  await roleManager.write.assignGroup([
    "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    "all"
  ]);

  console.log("Granting student role to Account #2 (group MF1)...");
  await roleManager.write.grantRole([
    STUDENT_ROLE,
    "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
  ]);
  await roleManager.write.assignGroup([
    "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    "MF1"
  ]);

  console.log("Granting student role to Account #3 (group MF2)...");
  await roleManager.write.grantRole([
    STUDENT_ROLE,
    "0x90F79bf6EB2c4f870365E785982E1f101E93b906"
  ]);
  await roleManager.write.assignGroup([
    "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    "MF2"
  ]);

  console.log("Roles assigned successfully!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

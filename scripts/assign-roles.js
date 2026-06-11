async function main() {
  const { ethers } = require("hardhat");

  // Hardcoded RoleManager address from the deployment step (localhost)
  const ROLE_MANAGER_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const roleManager = await ethers.getContractAt("RoleManager", ROLE_MANAGER_ADDRESS);

  // Define the role IDs (same as in the Solidity contract)
  const { keccak256 } = require("ethers");
  const PROFESSOR_ROLE = keccak256(ethers.toUtf8Bytes("PROFESSOR_ROLE"));
  const STUDENT_ROLE = keccak256(ethers.toUtf8Bytes("STUDENT_ROLE"));

  // Accounts from the default Hardhat local node (20 accounts, first few are used)
  const [deployer, professor, studentA, studentB] = await ethers.getSigners();

  // Grant PROFESSOR_ROLE to the professor account and assign them to the "all" group
  const grantProfessorTx = await roleManager.grantRole(PROFESSOR_ROLE, professor.address);
  await grantProfessorTx.wait();
  const assignProfessorGroupTx = await roleManager.assignGroup(professor.address, "all");
  await assignProfessorGroupTx.wait();

  // Grant STUDENT_ROLE to the first student account and assign them to the "MF1" group
  const grantStudentATx = await roleManager.grantRole(STUDENT_ROLE, studentA.address);
  await grantStudentATx.wait();
  const assignStudentAGroupTx = await roleManager.assignGroup(studentA.address, "MF1");
  await assignStudentAGroupTx.wait();

  // (Optional) Grant STUDENT_ROLE to a second student and assign them to the "MF2" group
  const grantStudentBTx = await roleManager.grantRole(STUDENT_ROLE, studentB.address);
  await grantStudentBTx.wait();
  const assignStudentBGroupTx = await roleManager.assignGroup(studentB.address, "MF2");
  await assignStudentBGroupTx.wait();

  console.log("✅ Roles assigned successfully");
}

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error("❌ Error during role assignment:", error);
    process.exit(1);
  });
</parameter>
<task_progress>
- [x] Fix TypeScript syntax error in scripts/assign-roles.js by ensuring proper line breaks and separation of comments and code
</task_progress>
</write_to_file>
</tool_call>
import { createWalletClient, http, getContract, keccak256, stringToBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";

async function main() {
  const account = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
  const walletClient = createWalletClient({
    account,
    chain: hardhat,
    transport: http("http://127.0.0.1:8545")
  });

  const roleManagerAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const abi = [
    { type: "function", name: "grantRole", inputs: [{ name: "role", type: "bytes32" }, { name: "account", type: "address" }], outputs: [] }
  ];

  const roleManager = getContract({
    address: roleManagerAddress,
    abi,
    client: walletClient
  });

  const PROFESSOR_ROLE = keccak256(stringToBytes("PROFESSOR_ROLE"));

  console.log("Granting professor role to the Backend Wallet (Account #0)...");
  // Account 0 address
  await roleManager.write.grantRole([PROFESSOR_ROLE, "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"]);

  console.log("Role assigned to backend wallet successfully!");
}

main().catch(console.error);

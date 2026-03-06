import hre from "hardhat";
import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {

  console.log("Starting NFT deployment...");

  const contractArtifact = await hre.artifacts.readArtifact("CertificateNFT");

  const rpcUrl = process.env.CHAIN_RPC_URL;
  const privateKey = process.env.WALLET_PRIVATE_KEY;

  if (!privateKey) {
    throw new Error("WALLET_PRIVATE_KEY not set in .env");
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);

  console.log("Deploying with account:", wallet.address);

  const Contract = new ethers.ContractFactory(
    contractArtifact.abi,
    contractArtifact.bytecode,
    wallet
  );

  console.log("Deploying CertificateNFT...");

  const contract = await Contract.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();

  console.log("CertificateNFT deployed to:", address);

  // Save ABI to backend
  const abiDir = path.join(__dirname, "../backend/abi");

  if (!fs.existsSync(abiDir)) {
    fs.mkdirSync(abiDir, { recursive: true });
  }

  fs.writeFileSync(
    path.join(abiDir, "CertificateNFT.json"),
    JSON.stringify(
      {
        abi: contractArtifact.abi,
        contractAddress: address,
        network: "sepolia",
        deployedAt: new Date().toISOString()
      },
      null,
      2
    )
  );

  console.log("ABI saved to backend/abi/CertificateNFT.json");

  console.log("\nAdd this to your .env file:");
  console.log(`NFT_CONTRACT_ADDRESS=${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
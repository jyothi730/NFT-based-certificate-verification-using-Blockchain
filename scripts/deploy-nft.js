const hre = require("hardhat");

async function main() {
  console.log("Deploying CertificateNFT contract...");

  const CertificateNFT = await hre.ethers.getContractFactory("CertificateNFT");
  const certificateNFT = await CertificateNFT.deploy();

  await certificateNFT.waitForDeployment();

  const address = await certificateNFT.getAddress();
  console.log("CertificateNFT deployed to:", address);

  // Save deployment info
  const fs = require("fs");
  const path = require("path");

  const deploymentInfo = {
    contractAddress: address,
    network: hre.network.name,
    deployedAt: new Date().toISOString(),
  };

  // Save to backend abi folder
  const abiDir = path.join(__dirname, "../backend/abi");
  if (!fs.existsSync(abiDir)) {
    fs.mkdirSync(abiDir, { recursive: true });
  }

  // Copy ABI
  const artifactPath = path.join(
    __dirname,
    "../artifacts/contracts/CertificateNFT.sol/CertificateNFT.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));

  fs.writeFileSync(
    path.join(abiDir, "CertificateNFT.json"),
    JSON.stringify({ abi: artifact.abi, ...deploymentInfo }, null, 2)
  );

  console.log("ABI saved to backend/abi/CertificateNFT.json");
  console.log("");
  console.log("Add to your .env file:");
  console.log(`NFT_CONTRACT_ADDRESS=${address}`);

  return address;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

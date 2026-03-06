import { ethers } from 'ethers';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Sepolia network configuration
function getNetworkConfig() {
  return {
    rpcUrl: process.env.CHAIN_RPC_URL || 'https://rpc.sepolia.org',
    contractAddress: process.env.NFT_CONTRACT_ADDRESS || process.env.CONTRACT_ADDRESS || '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    privateKey: process.env.WALLET_PRIVATE_KEY
  };
}

function getContractABI() {
  const abiPath = path.resolve(__dirname, '../../abi/CertificateNFT.json');
  try {
    if (fs.existsSync(abiPath)) {
      const abiFile = JSON.parse(fs.readFileSync(abiPath, 'utf-8'));
      return abiFile.abi || abiFile;
    }
    // Fallback to the standard Hardhat path if requested by user
    const hardhatPath = path.resolve(__dirname, '../../../artifacts/contracts/CertificateNFT.sol/CertificateNFT.json');
    if (fs.existsSync(hardhatPath)) {
      const abiFile = JSON.parse(fs.readFileSync(hardhatPath, 'utf-8'));
      return abiFile.abi || abiFile;
    }
    throw new Error('ABI file not found');
  } catch (error) {
    console.error('Error loading ABI:', error.message);
    const legacyPath = path.resolve(__dirname, '../../abi/Certificate.json');
    const abiFile = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
    return abiFile.abi || abiFile;
  }
}

export function getContract() {
  const config = getNetworkConfig();

  try {
    const provider = new ethers.JsonRpcProvider(config.rpcUrl);
    const abi = getContractABI();
    console.log('Connecting to Sepolia testnet:', config.rpcUrl);
    console.log('NFT Contract address:', config.contractAddress);
    console.log('Network: Sepolia Testnet');
    return new ethers.Contract(config.contractAddress, abi, provider);
  } catch (error) {
    console.warn('Blockchain configuration issue:', error.message);
    console.warn('Using fallback configuration for development');
    return null;
  }
}

function getSignerContract() {
  const config = getNetworkConfig();
  if (!config.rpcUrl || !config.privateKey) throw new Error('Missing signer configuration');
  const provider = new ethers.JsonRpcProvider(config.rpcUrl);
  const wallet = new ethers.Wallet(config.privateKey, provider);
  const abi = getContractABI();
  return new ethers.Contract(config.contractAddress, abi, wallet);
}

// Mint certificate as NFT
export async function mintCertificateNFT(studentAddress, ipfsHash, holderName, courseName, validUntil) {
  try {
    const contract = getSignerContract();

    // Validate recipient wallet
    if (!studentAddress || !ethers.isAddress(studentAddress)) {
      throw new Error("Invalid student wallet address");
    }

    // Validate IPFS hash
    if (!ipfsHash || ipfsHash.trim() === "") {
      throw new Error("IPFS hash is required to mint certificate NFT");
    }

    console.log("Minting NFT Certificate to:", studentAddress);

    // Ensure validUntil is a Unix timestamp
    const expiry =
      typeof validUntil === "number"
        ? validUntil
        : Math.floor(new Date(validUntil).getTime() / 1000);

    const tx = await contract.mintCertificate(
      studentAddress,
      ipfsHash,
      holderName,
      courseName,
      expiry
    );

    console.log("Transaction sent:", tx.hash);

    const receipt = await tx.wait();

    if (receipt.status === 0) {
      throw new Error("Transaction failed on-chain");
    }

    // Extract tokenId from logs
    let tokenId = null;

    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);

        if (parsed.name === "CertificateMinted") {
          tokenId = parsed.args.tokenId.toString();
          break;
        }

        if (parsed.name === "Transfer") {
          tokenId = parsed.args.tokenId.toString();
        }

      } catch (e) {}
    }

    if (!tokenId) {
      throw new Error("Unable to determine tokenId from transaction logs");
    }

    return {
      success: true,
      tokenId,
      transactionHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      contractAddress: await contract.getAddress()
    };

  } catch (e) {
    console.error("CRITICAL: Mint NFT failure:", e.message);

    return {
      success: false,
      error: e.message
    };
  }
}

// Legacy function - now calls mintCertificateNFT
export async function issueOnChain(holderName, courseName, validUntil, ipfsHash) {
  console.log('issueOnChain called - redirecting to mintCertificateNFT');
  return await mintCertificateNFT(null, ipfsHash, holderName, courseName, validUntil);
}

// Verify certificate by tokenId
export async function verifyNFTOnChain(tokenId) {
  const contract = getContract();
  if (!contract) {
    console.warn('Blockchain contract not available, skipping NFT verification');
    return { valid: false, exists: false };
  }
  try {
    const isValid = await contract.isValid(tokenId);
    return { valid: isValid, exists: true };
  } catch (e) {
    console.error('NFT verification error:', e.message);
    return { valid: false, exists: false };
  }
}

// Get certificate details from NFT
export async function getCertificateNFT(tokenId) {
  const contract = getContract();
  if (!contract) {
    console.warn('Blockchain contract not available, cannot get NFT certificate');
    return null;
  }
  try {
    const result = await contract.getCertificate(tokenId);
    return {
      ipfsHash: result[0],
      revoked: result[1],
      validFrom: Number(result[2]),
      validUntil: Number(result[3]),
      holderName: result[4],
      courseName: result[5],
      revokeReason: result[6],
      owner: result[7]
    };
  } catch (e) {
    console.error('Get NFT certificate error:', e.message);
    return null;
  }
}

// Revoke NFT certificate
export async function revokeNFTOnChain(tokenId, reason) {
  try {
    const contract = getSignerContract();
    const tx = await contract.revokeCertificate(tokenId, reason || 'No reason provided');
    const receipt = await tx.wait();
    console.log('NFT Certificate revoked, tx:', receipt.hash || tx.hash);
    return receipt.hash || tx.hash;
  } catch (e) {
    console.error('Revoke NFT certificate error:', e.message);
    return null;
  }
}

// Legacy verify function - now checks by tokenId if available
// Unified verification function
export async function verifyOnChain(certificateIdOrTokenId) {

  const contract = getContract();
  if (!contract) {
    console.warn('Blockchain contract not available');
    return false;
  }

  try {

    // If numeric → treat as NFT tokenId
    const tokenIdNum = Number(certificateIdOrTokenId);

    if (!isNaN(tokenIdNum) && tokenIdNum > 0) {
      const isValid = await contract.isValid(tokenIdNum);
      return Boolean(isValid);
    }

    // If not numeric → cannot verify with NFT contract
    console.warn(
      'Certificate verification requires tokenId. Provided value is not numeric:',
      certificateIdOrTokenId
    );

    return false;

  } catch (error) {
    console.error('Blockchain verification failed:', error.message);
    return false;
  }
}

// Legacy revoke function
export async function revokeCertificateOnChain(certificateIdOrTokenId, reason) {
  // If it's a number, treat as tokenId
  const tokenIdNum = parseInt(certificateIdOrTokenId);
  if (!isNaN(tokenIdNum) && tokenIdNum > 0) {
    return await revokeNFTOnChain(tokenIdNum, reason);
  }

  // Legacy revoke
  try {
    const contract = getSignerContract();
    const certIdBytes32 = ethers.keccak256(ethers.toUtf8Bytes(certificateIdOrTokenId));
    const tx = await contract.revokeCertificate(certIdBytes32, reason || 'No reason provided');
    const receipt = await tx.wait();
    return receipt?.hash || tx.hash;
  } catch (e) {
    console.error('Revoke certificate error:', e.message);
    return null;
  }
}

// Get certificate on chain (legacy + NFT support)
export async function getCertificateOnChain(certificateIdOrTokenId) {
  // If it's a number, treat as tokenId
  const tokenIdNum = parseInt(certificateIdOrTokenId);
  if (!isNaN(tokenIdNum) && tokenIdNum > 0) {
    return await getCertificateNFT(tokenIdNum);
  }

  const contract = getContract();
  if (!contract) {
    console.warn('Blockchain contract not available, cannot get certificate from chain');
    return null;
  }
  try {
    const certIdBytes32 = ethers.keccak256(ethers.toUtf8Bytes(certificateIdOrTokenId));
    const result = await contract.getCertificate(certIdBytes32);
    return {
      holderName: result[0],
      course: result[1],
      issuedAt: result[2],
      validUntil: result[3],
      ipfsHash: result[4],
      issuer: result[5],
      revoked: result[6],
      revokeReason: result[7]
    };
  } catch (e) {
    console.error('Get certificate error:', e.message);
    return null;
  }
}

export async function getCertificateHashOnChain(certificateId) {
  const contract = getContract();
  if (!contract) {
    console.warn('Blockchain contract not available, cannot get certificate hash from chain');
    return null;
  }
  try {
    const certIdBytes32 = ethers.keccak256(ethers.toUtf8Bytes(certificateId));
    const hash = await contract.getCertificateHash(certIdBytes32);
    return hash;
  } catch (e) {
    console.error('Get certificate hash error:', e.message);
    return null;
  }
}

// Issue batch certificate (Merkle tree) - legacy
export async function issueBatchOnChain(merkleRoot) {
  try {
    const contract = getSignerContract();
    const tx = await contract.issueBatch(merkleRoot);
    const receipt = await tx.wait();
    return receipt?.hash || tx.hash;
  } catch (e) {
    console.error('Issue batch error:', e.message);
    return null;
  }
}

// Verify batch certificate with Merkle proof - legacy
export async function verifyBatchCertificateOnChain(merkleRoot, leaf, proof) {
  try {
    const contract = getContract();
    if (!contract) {
      console.warn('Blockchain contract not available, skipping batch verification');
      return { valid: false, revoked: false };
    }
    const result = await contract.verifyBatchCertificate(merkleRoot, leaf, proof);
    return {
      valid: result[0],
      revoked: result[1]
    };
  } catch (e) {
    console.error('Verify batch certificate error:', e.message);
    return { valid: false, revoked: false };
  }
}

// Get contract address
export function getContractAddress() {
  return getNetworkConfig().contractAddress;
}

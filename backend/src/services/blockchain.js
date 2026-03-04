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
  const abiPath = process.env.NFT_CONTRACT_ABI_PATH || path.resolve(__dirname, '../../abi/CertificateNFT.json');
  try {
    const abiFile = JSON.parse(fs.readFileSync(abiPath, 'utf-8'));
    return abiFile.abi || abiFile;
  } catch (error) {
    console.warn('NFT ABI not found, trying legacy ABI path');
    const legacyPath = process.env.CONTRACT_ABI_JSON_PATH || path.resolve(__dirname, '../../abi/Certificate.json');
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

    // If no student address provided, use a default or the contract owner
    const recipientAddress = studentAddress || process.env.DEFAULT_RECIPIENT_ADDRESS || '0x0000000000000000000000000000000000000000';

    console.log('Minting NFT Certificate:');
    console.log('  Recipient:', recipientAddress);
    console.log('  IPFS Hash:', ipfsHash);
    console.log('  Holder Name:', holderName);
    console.log('  Course Name:', courseName);
    console.log('  Valid Until:', validUntil);

    const tx = await contract.mintCertificate(
      recipientAddress,
      ipfsHash || '',
      holderName,
      courseName,
      validUntil
    );

    console.log('Transaction sent:', tx.hash);
    const receipt = await tx.wait();
    console.log('Transaction confirmed in block:', receipt.blockNumber);

    // Extract tokenId from event logs
    let tokenId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === 'CertificateMinted') {
          tokenId = parsed.args.tokenId.toString();
          console.log('NFT Token ID:', tokenId);
          break;
        }
      } catch (e) {
        // Skip logs that can't be parsed
      }
    }

    // Fallback: try to get tokenId from Transfer event
    if (!tokenId) {
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'Transfer') {
            tokenId = parsed.args.tokenId.toString();
            console.log('NFT Token ID (from Transfer):', tokenId);
            break;
          }
        } catch (e) {
          // Skip logs that can't be parsed
        }
      }
    }

    return {
      hash: receipt.hash || tx.hash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed.toString(),
      tokenId: tokenId,
      contractAddress: getNetworkConfig().contractAddress
    };
  } catch (e) {
    console.error('Mint NFT certificate error:', e.message);
    console.error('Error code:', e.code);
    console.error('Full error:', e);
    return null;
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
export async function verifyOnChain(certificateIdOrTokenId) {
  // If it's a number, treat as tokenId
  const tokenIdNum = parseInt(certificateIdOrTokenId);
  if (!isNaN(tokenIdNum) && tokenIdNum > 0) {
    const result = await verifyNFTOnChain(tokenIdNum);
    return result.valid;
  }

  // Legacy: Try to verify by certificate hash (for backwards compatibility)
  const contract = getContract();
  if (!contract) {
    console.warn('Blockchain contract not available, skipping blockchain verification');
    return true;
  }
  try {
    const certIdBytes32 = ethers.keccak256(ethers.toUtf8Bytes(certificateIdOrTokenId));
    const result = await contract.isValid(certIdBytes32);
    return Boolean(result);
  } catch (e) {
    // If legacy method fails, try NFT method
    console.warn('Legacy verification failed, certificate may be NFT-based');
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

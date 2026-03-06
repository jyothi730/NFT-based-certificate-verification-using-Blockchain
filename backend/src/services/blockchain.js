import { ethers } from 'ethers';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getNetworkConfig() {
  return {
    rpcUrl: process.env.CHAIN_RPC_URL || 'https://rpc.sepolia.org',
    contractAddress: process.env.NFT_CONTRACT_ADDRESS || process.env.CONTRACT_ADDRESS || '',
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
    const hardhatPath = path.resolve(__dirname, '../../../artifacts/contracts/CertificateNFT.sol/CertificateNFT.json');
    if (fs.existsSync(hardhatPath)) {
      const abiFile = JSON.parse(fs.readFileSync(hardhatPath, 'utf-8'));
      return abiFile.abi || abiFile;
    }
    throw new Error('ABI file not found');
  } catch (error) {
    const legacyPath = path.resolve(__dirname, '../../abi/Certificate.json');
    if (fs.existsSync(legacyPath)) {
      const abiFile = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
      return abiFile.abi || abiFile;
    }
    throw error;
  }
}

export function getContract() {
  const config = getNetworkConfig();
  if (!config.contractAddress) return null;
  try {
    const provider = new ethers.JsonRpcProvider(config.rpcUrl);
    const abi = getContractABI();
    return new ethers.Contract(config.contractAddress, abi, provider);
  } catch (error) {
    console.warn('Blockchain config:', error.message);
    return null;
  }
}

export async function checkIssuerStatus(walletAddress) {
  const contract = getContract();
  if (!contract) {
    return { isIssuer: false, isOwner: false };
  }
  try {
    const [isIssuer, owner] = await Promise.all([
      contract.authorizedIssuers(walletAddress),
      contract.owner()
    ]);
    return {
      isIssuer: Boolean(isIssuer),
      isOwner: owner && owner.toLowerCase() === walletAddress.toLowerCase()
    };
  } catch (e) {
    console.error('checkIssuerStatus:', e.message);
    return { isIssuer: false, isOwner: false };
  }
}

export async function verifyNFTOnChain(tokenId) {
  const contract = getContract();
  if (!contract) return { valid: false, exists: false };
  try {
    const isValid = await contract.isValid(tokenId);
    return { valid: Boolean(isValid), exists: true };
  } catch (e) {
    return { valid: false, exists: false };
  }
}

export async function getCertificateNFT(tokenId) {
  const contract = getContract();
  if (!contract) return null;
  try {
    const result = await contract.getCertificate(tokenId);
    return {
      certificateHash: result[0],
      ipfsCID: result[1],
      student: result[2],
      issuer: result[3],
      issueDate: Number(result[4]),
      revoked: result[5]
    };
  } catch (e) {
    console.error('getCertificateNFT:', e.message);
    return null;
  }
}

export function getContractAddress() {
  return getNetworkConfig().contractAddress || '';
}

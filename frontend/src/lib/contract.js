import { ethers } from 'ethers';

let cachedAbi = null;
let cachedAddress = null;

export async function getContractConfig() {
  if (cachedAbi && cachedAddress) return { abi: cachedAbi, address: cachedAddress };
  const base = import.meta.env.VITE_API_URL || 'http://localhost:4000';
  const [abiRes, infoRes] = await Promise.all([
    fetch(`${base}/api/cert/contract/abi`),
    fetch(`${base}/api/cert/contract/info`),
  ]);
  if (!abiRes.ok || !infoRes.ok) throw new Error('Failed to load contract config');
  const abi = await abiRes.json();
  const info = await infoRes.json();
  cachedAbi = abi;
  cachedAddress = info.contractAddress;
  return { abi, address: cachedAddress };
}

export async function getCertificateByTokenId(tokenId, provider) {
  const { abi, address } = await getContractConfig();
  if (!address || !ethers.isAddress(address)) return null;
  const contract = new ethers.Contract(address, abi, provider);
  try {
    const [certificateHash, ipfsCID, student, issuer, issueDate, revoked] = await contract.getCertificate(tokenId);
    return {
      certificateHash,
      ipfsCID,
      student,
      issuer,
      issueDate: Number(issueDate),
      revoked,
    };
  } catch (e) {
    return null;
  }
}

export async function isValidTokenId(tokenId, provider) {
  const { abi, address } = await getContractConfig();
  if (!address) return false;
  const contract = new ethers.Contract(address, abi, provider);
  try {
    return await contract.isValid(tokenId);
  } catch {
    return false;
  }
}

export async function issueCertificateTx(signer, studentAddress, certificateHashBytes32, ipfsCID) {
  const { abi, address } = await getContractConfig();
  if (!address) throw new Error('Contract not configured');
  const contract = new ethers.Contract(address, abi, signer);
  const tx = await contract.issueCertificate(studentAddress, certificateHashBytes32, ipfsCID);
  const receipt = await tx.wait();
  const tokenId = receipt?.logs?.length
    ? (() => {
        try {
          const iface = new ethers.Interface(abi);
          for (const log of receipt.logs) {
            const parsed = iface.parseLog({ topics: log.topics, data: log.data });
            if (parsed && parsed.name === 'CertificateIssued') return String(parsed.args.tokenId ?? parsed.args[0]);
          }
        } catch (_) {}
        return null;
      })()
    : null;
  if (!tokenId && receipt?.logs?.length) {
    const transferTopic = ethers.id('Transfer(address,address,uint256)');
    const log = receipt.logs.find((l) => l.topics[0] === transferTopic && l.topics.length >= 3);
    if (log) {
      const tokenIdFromLog = BigInt(log.topics[3]);
      return String(tokenIdFromLog);
    }
  }
  return tokenId;
}

export async function revokeCertificateTx(signer, tokenId) {
  const { abi, address } = await getContractConfig();
  if (!address) throw new Error('Contract not configured');
  const contract = new ethers.Contract(address, abi, signer);
  const tx = await contract.revokeCertificate(tokenId);
  await tx.wait();
  return tx.hash;
}

export function hashToBytes32(hexHash) {
  if (hexHash.startsWith('0x')) hexHash = hexHash.slice(2);
  if (hexHash.length !== 64) throw new Error('Hash must be 32 bytes (64 hex chars)');
  return '0x' + hexHash.padStart(64, '0');
}

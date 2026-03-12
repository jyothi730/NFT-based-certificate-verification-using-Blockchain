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
    const raw = await contract.getCertificate(tokenId);

    // Normalize fields to support both older and newer ABIs.
    const certificateHash =
      raw.certificateHash ??
      raw.hash ??
      null;

    const ipfsCID =
      raw.ipfsCID ??
      raw.ipfsHash ??
      raw[0] ??
      null;

    const revoked =
      typeof raw.revoked === 'boolean'
        ? raw.revoked
        : Boolean(raw[1]);

    const validFrom =
      raw.validFrom ??
      raw.issuedAt ??
      raw.issueDate ??
      raw[2] ??
      0;

    const validUntil =
      raw.validUntil ??
      raw.expiry ??
      raw.expiresAt ??
      raw[3] ??
      0;

    const student =
      raw.holderName ??
      raw.studentName ??
      raw.student ??
      raw[4] ??
      null;

    const issuer =
      raw.institutionName ??
      raw.issuerName ??
      raw.issuer ??
      raw.ownerAddress ??
      raw[7] ??
      null;

    return {
      certificateHash,
      ipfsCID,
      student,
      issuer,
      issueDate: Number(validFrom || 0),
      validUntil: Number(validUntil || 0),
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

export async function issueCertificateTx(
  signer,
  studentAddress,
  certificateHashBytes32,
  ipfsCID,
  studentName,
  courseName,
  validUntil,
) {
  const { abi, address } = await getContractConfig();
  if (!address) throw new Error('Contract not configured');
  const contract = new ethers.Contract(address, abi, signer);
  let tx;
  if (typeof contract.issueCertificate === 'function') {
    // Legacy contract: student, hash, cid
    tx = await contract.issueCertificate(studentAddress, certificateHashBytes32, ipfsCID);
  } else if (typeof contract.mintCertificate === 'function') {
    // Newer NFT contract: student, ipfsHash, holderName, courseName, validUntil
    const safeName = studentName || '';
    const safeCourse = courseName || '';
    const safeValidUntil = Number(validUntil || 0);
    tx = await contract.mintCertificate(
      studentAddress,
      ipfsCID,
      safeName,
      safeCourse,
      safeValidUntil,
    );
  } else {
    throw new Error('Contract does not support issuing certificates');
  }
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

import pinataSDK from '@pinata/sdk';
import { Readable } from 'stream';

let client;

function getClient() {
  if (client) return client;
  const key = process.env.PINATA_API_KEY;
  const secret = process.env.PINATA_SECRET_API_KEY;
  client = new pinataSDK({ pinataApiKey: key, pinataSecretApiKey: secret });
  return client;
}

export async function pinJSON(name, json) {
  try {
    const key = process.env.PINATA_API_KEY;
    const secret = process.env.PINATA_SECRET_API_KEY;
    if (!key || !secret) {
      console.warn('⚠️ IPFS not configured. Skipping IPFS pinning.');
      return { cid: null, url: null };
    }
    const res = await getClient().pinJSONToIPFS(json, { pinataMetadata: { name } });
    return { cid: res.IpfsHash, url: `https://gateway.pinata.cloud/ipfs/${res.IpfsHash}` };
  } catch (error) {
    console.error('❌ IPFS pinning failed:', error.message);
    return { cid: null, url: null };
  }
}

export async function pinFile(buffer, fileName) {
  try {
    const key = process.env.PINATA_API_KEY;
    const secret = process.env.PINATA_SECRET_API_KEY;
    if (!key || !secret) return { cid: null, url: null };
    const c = getClient();
    if (typeof c.pinFileToIPFS === 'function') {
      const stream = Readable.from(buffer);
      const res = await c.pinFileToIPFS(stream, { pinataMetadata: { name: fileName } });
      return { cid: res.IpfsHash, url: `https://gateway.pinata.cloud/ipfs/${res.IpfsHash}` };
    }
    if (typeof c.upload?.private?.file === 'function') {
      const file = new File([buffer], fileName, { type: 'application/octet-stream' });
      const res = await c.upload.private.file(file);
      return { cid: res.cid, url: `https://gateway.pinata.cloud/ipfs/${res.cid}` };
    }
    return { cid: null, url: null };
  } catch (error) {
    console.error('IPFS file pinning failed:', error.message);
    return { cid: null, url: null };
  }
}
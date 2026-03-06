import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const artifactPath = path.join(__dirname, '../artifacts/contracts/CertificateNFT.sol/CertificateNFT.json');
const outDir = path.join(__dirname, '../backend/abi');
const outPath = path.join(outDir, 'CertificateNFT.json');

if (!fs.existsSync(artifactPath)) {
  console.warn('Run "npm run compile" first. Artifact not found:', artifactPath);
  process.exit(0);
}

const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({ abi: artifact.abi, contractAddress: '' }, null, 2));
console.log('ABI copied to backend/abi/CertificateNFT.json');

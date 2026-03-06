import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getContractAddress } from '../services/blockchain.js';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

router.get('/contract/abi', (req, res, next) => {
  try {
    let abiPath = path.resolve(__dirname, '../../abi/CertificateNFT.json');
    if (!fs.existsSync(abiPath)) {
      abiPath = path.resolve(__dirname, '../../abi/Certificate.json');
    }
    const content = JSON.parse(fs.readFileSync(abiPath, 'utf-8'));
    const abi = content.abi || content;
    res.json(abi);
  } catch (err) {
    console.error('Error loading contract ABI:', err);
    res.status(500).json({ message: 'Failed to load contract ABI' });
  }
});

router.get('/contract/info', (req, res) => {
  try {
    res.json({
      contractAddress: getContractAddress(),
      network: process.env.CHAIN_ID || 'sepolia'
    });
  } catch (err) {
    console.error('Error getting contract info:', err);
    res.status(500).json({ message: 'Failed to get contract info' });
  }
});

export default router;

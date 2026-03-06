import express from 'express';
import { checkIssuerStatus } from '../services/blockchain.js';

const router = express.Router();

router.get('/issuer-status', async (req, res, next) => {
  try {
    const wallet = (req.query.wallet || '').trim();
    if (!wallet || !/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
      return res.status(400).json({ message: 'Valid wallet address (query param: wallet) required' });
    }
    const status = await checkIssuerStatus(wallet);
    res.json(status);
  } catch (err) {
    next(err);
  }
});

export default router;

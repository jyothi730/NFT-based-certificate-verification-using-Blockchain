import express from 'express';
import multer from 'multer';
import { pinFile } from '../services/ipfs.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ message: 'No file uploaded' });
    }
    const fileName = req.file.originalname || 'certificate';
    const result = await pinFile(req.file.buffer, fileName);
    if (!result.cid) {
      return res.status(500).json({ message: 'IPFS upload failed. Check Pinata configuration.' });
    }
    res.json({ cid: result.cid, url: result.url });
  } catch (err) {
    next(err);
  }
});

export default router;

import express from 'express';
import multer from 'multer';
import { sendCertificateEmail } from '../services/email.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/issue-email', upload.single('file'), async (req, res, next) => {
  try {
    const { studentEmail, studentWallet, tokenId, verifyUrl } = req.body;
    if (!studentEmail || !tokenId || !verifyUrl) {
      return res.status(400).json({ message: 'studentEmail, tokenId and verifyUrl are required' });
    }

    const basicDetails = {
      studentWallet: studentWallet || null,
      tokenId,
      verifyUrl,
    };

    const html = `
      <h2>Your certificate is ready</h2>
      <p>Dear student,</p>
      <p>A new blockchain-backed certificate has been issued to you.</p>
      <ul>
        <li><strong>Token ID:</strong> ${tokenId}</li>
        ${studentWallet ? `<li><strong>Student wallet:</strong> ${studentWallet}</li>` : ''}
      </ul>
      <p>You can verify it any time using this link:</p>
      <p><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p>If a PDF copy was attached, you can also download it from this email.</p>
    `;

    const attachments = [];
    if (req.file && req.file.buffer) {
      attachments.push({
        filename: req.file.originalname || 'certificate.pdf',
        content: req.file.buffer,
      });
    }

    await sendCertificateEmail(
      studentEmail,
      'Your blockchain certificate',
      html,
      attachments,
    );

    res.json({ ok: true, details: basicDetails });
  } catch (err) {
    next(err);
  }
});

export default router;


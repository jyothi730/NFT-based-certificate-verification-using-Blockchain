import express from 'express';
import multer from 'multer';
import { sendCertificateEmail } from '../services/email.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/issue-email', upload.single('file'), async (req, res, next) => {
  try {
    const {
      studentEmail,
      studentWallet,
      tokenId,
      verifyUrl,
      studentName,
      courseName,
      certificateId,
      issuedOn,
      expiryDate,
      qrDataUrl,
    } = req.body;
    if (!studentEmail || !tokenId || !verifyUrl) {
      return res.status(400).json({ message: 'studentEmail, tokenId and verifyUrl are required' });
    }

    const basicDetails = {
      studentWallet: studentWallet || null,
      tokenId,
      verifyUrl,
      studentName: studentName || null,
      courseName: courseName || null,
      certificateId: certificateId || null,
      issuedOn: issuedOn || null,
      expiryDate: expiryDate || null,
    };

    const attachments = [];
    if (req.file && req.file.buffer) {
      attachments.push({
        filename: req.file.originalname || 'certificate.pdf',
        content: req.file.buffer,
      });
    }

    // Convert embedded data URL QR into an inline attachment (cid)
    let qrImgHtml = '';
    if (qrDataUrl && typeof qrDataUrl === 'string' && qrDataUrl.startsWith('data:image')) {
      const commaIndex = qrDataUrl.indexOf(',');
      const base64 = commaIndex !== -1 ? qrDataUrl.slice(commaIndex + 1) : null;
      if (base64) {
        attachments.push({
          filename: 'qr-code.png',
          content: Buffer.from(base64, 'base64'),
          cid: 'certificate-qr-code',
        });
        qrImgHtml = `
          <div style="background:#f9fafb; border-radius:14px; padding:18px; text-align:center; border:1px dashed rgba(148,163,184,0.7); margin-bottom:10px;">
            <div style="font-size:13px; text-transform:uppercase; letter-spacing:0.18em; color:#6b7280; margin-bottom:6px;">
              QR Code for Verification
            </div>
            <div style="font-size:12px; color:#6b7280; margin-bottom:14px;">
              Scan this QR code to verify the certificate on-chain.
            </div>
            <img src="cid:certificate-qr-code" alt="Certificate QR Code" style="border-radius:10px; width:180px; height:180px; display:block; margin:0 auto; background:#ffffff;" />
          </div>
        `;
      }
    }

    const html = `
      <div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#f3f4f6; padding:32px 0;">
        <table align="center" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:16px; padding:32px; color:#111827; box-shadow:0 18px 45px rgba(15,23,42,0.15);">
          <tr>
            <td align="center" style="padding-bottom:24px; border-bottom:1px solid rgba(148,163,184,0.3);">
              <div style="font-size:24px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#2563eb;">CertChain</div>
              <div style="margin-top:8px; font-size:13px; color:#6b7280;">NFT-based Certificate Verification</div>
            </td>
          </tr>
          <tr>
            <td style="padding-top:24px;">
              <div style="font-size:18px; font-weight:600; margin-bottom:8px; color:#111827;">
                Certificate Issued Successfully!
              </div>
              <div style="font-size:14px; color:#4b5563; margin-bottom:20px;">
                ${studentName ? `Dear <strong style="color:#111827;">${studentName}</strong>,` : 'Dear Student,'}
                &nbsp;a new blockchain-backed certificate has been issued to you.
              </div>

              <div style="background:linear-gradient(135deg, rgba(59,130,246,0.06), rgba(56,189,248,0.08)); border-radius:12px; padding:18px 18px 14px 18px; margin-bottom:20px; border:1px solid rgba(59,130,246,0.18);">
                <div style="font-size:13px; text-transform:uppercase; letter-spacing:0.12em; color:#2563eb; margin-bottom:8px;">
                  Certificate Details
                </div>
                <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px; color:#111827;">
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">Recipient</td>
                    <td style="padding:2px 0; text-align:right; font-weight:500;">
                      ${studentName || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">Course</td>
                    <td style="padding:2px 0; text-align:right; font-weight:500;">
                      ${courseName || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">Certificate ID</td>
                    <td style="padding:2px 0; text-align:right; font-weight:500;">
                      ${certificateId || `CERT-${tokenId}`}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">NFT Token ID</td>
                    <td style="padding:2px 0; text-align:right; font-weight:500;">
                      ${tokenId}
                    </td>
                  </tr>
                  ${issuedOn ? `
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">Issued on</td>
                    <td style="padding:2px 0; text-align:right; font-weight:500;">
                      ${new Date(issuedOn).toLocaleString()}
                    </td>
                  </tr>` : ''}
                  ${expiryDate ? `
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">Expiry date</td>
                    <td style="padding:2px 0; text-align:right; font-weight:500;">
                      ${expiryDate}
                    </td>
                  </tr>` : ''}
                  ${studentWallet ? `
                  <tr>
                    <td style="padding:2px 0; color:#6b7280;">Wallet address</td>
                    <td style="padding:2px 0; text-align:right; font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; font-size:12px;">
                      ${studentWallet}
                    </td>
                  </tr>` : ''}
                </table>
              </div>

              <div style="text-align:center; margin-bottom:20px;">
                <a href="${verifyUrl}" style="display:inline-block; background-image:linear-gradient(135deg,#2563eb,#22c55e); color:#ffffff; font-weight:600; font-size:14px; text-decoration:none; padding:10px 22px; border-radius:999px; box-shadow:0 14px 40px rgba(37,99,235,0.35);">
                  Verify Certificate Online
                </a>
              </div>

              ${qrImgHtml}

              <div style="font-size:11px; color:#6b7280; margin-top:12px; line-height:1.5;">
                This email contains a link and QR code that point to the public verification page. 
                Anyone with this email can verify the authenticity of your certificate on the blockchain.
              </div>
            </td>
          </tr>
        </table>
      </div>
    `;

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


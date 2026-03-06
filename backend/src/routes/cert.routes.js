import express from 'express';
import { z, ZodError } from 'zod';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { authenticate, authorize } from '../middleware/auth.js';
import { USER_ROLES, User } from '../models/User.js';
import { Certificate } from '../models/Certificate.js';
import { generateQrDataUrl, generateCertificateQr, generateStudentHash } from '../services/qr.js';
import {
  verifyOnChain,
  verifyNFTOnChain,
  getCertificateNFT,
  mintCertificateNFT,
  revokeNFTOnChain,
  revokeCertificateOnChain,
  getContractAddress
} from '../services/blockchain.js';
import { pinJSON } from '../services/ipfs.js';
import { sendCertificateEmail } from '../services/email.js';
import PDFDocument from 'pdfkit';

const router = express.Router();

// Test endpoint to check email configuration (public endpoint)
router.get('/test-email-config', (req, res) => {
  console.log('Email config endpoint called');
  console.log('EMAIL_USER:', process.env.EMAIL_USER ? 'SET' : 'NOT SET');
  console.log('EMAIL_PASS:', process.env.EMAIL_PASS ? 'SET' : 'NOT SET');

  const emailConfig = {
    EMAIL_USER: process.env.EMAIL_USER ? 'SET' : 'NOT SET',
    EMAIL_PASS: process.env.EMAIL_PASS ? 'SET' : 'NOT SET',
    NODE_ENV: process.env.NODE_ENV,
    hasCredentials: !!(process.env.EMAIL_USER && process.env.EMAIL_PASS)
  };

  res.json({
    message: 'Email configuration check',
    config: emailConfig,
    timestamp: new Date().toISOString()
  });
});

const issueSchema = z.object({
  certificateId: z.string().min(6),
  recipientName: z.string().min(2),
  recipientEmail: z.string().email().optional(),
  recipientWalletAddress: z.string().optional(),
  courseName: z.string().min(2),
  issuedOn: z.preprocess(
    (val) => {
      if (!val) return new Date();
      if (typeof val === "string" || typeof val === "number") {
        return new Date(val);
      }
      return val;
    },
    z.date()
  ),
  validUntil: z.preprocess(
    (val) => {
      if (!val || val === '') return undefined;
      if (typeof val === "string" || typeof val === "number") {
        return new Date(val);
      }
      return val;
    },
    z.date().optional()
  ),
  metadata: z.record(z.any()).optional(),
});

router.post('/issue', authenticate, authorize(USER_ROLES.ISSUER, USER_ROLES.ADMIN), async (req, res, next) => {
  try {
    // issuer must be approved
    if (req.currentUser.role === USER_ROLES.ISSUER && req.currentUser.approvalStatus !== 'approved') {
      return res.status(403).json({ message: 'Issuer not approved' });
    }

    if (!req.currentUser.walletAddress) {
      console.log('User issuing certificate without linked wallet address');
    }

    const input = issueSchema.parse(req.body);
    const verificationToken = crypto.randomUUID();
    const exists = await Certificate.findOne({ certificateId: input.certificateId });
    if (exists) return res.status(409).json({ message: 'Certificate ID already exists' });

    // Pin to IPFS
    // Pin certificate metadata to IPFS
let pinned = { cid: null, url: null };

try {

  const metadata = {
    certificateId: input.certificateId,
    recipientName: input.recipientName,
    courseName: input.courseName,
    issuedOn: input.issuedOn,
    issuer: req.currentUser._id.toString(),
    metadata: input.metadata || {}
  };

  pinned = await pinJSON(`cert-${input.certificateId}`, metadata);

  if (!pinned.cid) {
    throw new Error("IPFS pinning failed");
  }

} catch (err) {

  console.error("IPFS error:", err.message);

  return res.status(500).json({
    message: "Failed to store certificate metadata on IPFS"
  });
}


// Create certificate in database
const cert = await Certificate.create({
  certificateId: input.certificateId,
  recipientName: input.recipientName,
  recipientEmail: input.recipientEmail,
  courseName: input.courseName,
  issuedOn: input.issuedOn,
  validUntil: input.validUntil,
  issuer: req.currentUser._id,

  verificationToken,

  metadata: input.metadata || {},

  ipfsHash: pinned.cid   // SINGLE SOURCE OF TRUTH
});
    // Mint NFT on blockchain
    let blockchainResult = null;
    const validUntilTimestamp = input.validUntil ? Math.floor(new Date(input.validUntil).getTime() / 1000) : 0;

    // Use recipient wallet address if provided, otherwise use a default
    const recipientWallet = input.recipientWalletAddress || process.env.DEFAULT_RECIPIENT_ADDRESS;

    if (!recipientWallet) {
      console.warn('WARNING: No recipient wallet address provided and no DEFAULT_RECIPIENT_ADDRESS set.');
    }

    console.log('Minting NFT Certificate:');
    console.log('  Recipient Wallet:', recipientWallet || 'NONE');

    blockchainResult = await mintCertificateNFT(
      recipientWallet,
      pinned.cid || '',
      input.recipientName,
      input.courseName,
      validUntilTimestamp
    );

    if (blockchainResult && blockchainResult.success) {
      cert.blockchainTxHash = blockchainResult.transactionHash || blockchainResult.hash;
      cert.blockchainBlockNumber = blockchainResult.blockNumber;
      cert.tokenId = blockchainResult.tokenId;
      cert.contractAddress = blockchainResult.contractAddress;
      cert.nftMinted = true;
      await cert.save();
      console.log('NFT minted successfully. Token ID:', blockchainResult.tokenId);
    } else {
      console.error('NFT Minting failed or returned no result');
    }

    const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
    const verifyUrl = cert.tokenId
      ? `${frontendOrigin}/verify?tokenId=${cert.tokenId}`
      : `${frontendOrigin}/verify?token=${verificationToken}`;

    // Generate QR with token ID if available
    const qrDataUrl = await generateCertificateQr(cert, verificationToken, frontendOrigin);
    
    // Extract base64 from data URL for email attachment
    const base64QR = qrDataUrl.split(',')[1];
    const qrAttachment = {
      filename: 'certificate-qr.png',
      content: Buffer.from(base64QR, 'base64'),
      cid: 'qrcode'
    };

    // Generate student hash
    const studentHash = generateStudentHash(input);
    cert.studentHash = studentHash;
    await cert.save();

    // Send email notification
    if (input.recipientEmail) {
      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333; text-align: center;">Certificate Issued Successfully!</h2>

          <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #495057; margin-top: 0;">Certificate Details</h3>
            <p><strong>Recipient:</strong> ${input.recipientName}</p>
            <p><strong>Course:</strong> ${input.courseName}</p>
            <p><strong>Certificate ID:</strong> ${input.certificateId}</p>
            ${cert.tokenId ? `<p><strong>NFT Token ID:</strong> ${cert.tokenId}</p>` : ''}
            <p><strong>Issued On:</strong> ${new Date(input.issuedOn).toLocaleDateString()}</p>
            ${input.validUntil ? `<p><strong>Valid Until:</strong> ${new Date(input.validUntil).toLocaleDateString()}</p>` : ''}
          </div>

          ${cert.tokenId ? `
          <div style="background: #e8f5e9; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #4caf50;">
            <h4 style="color: #2e7d32; margin-top: 0;">NFT Certificate</h4>
            <p style="margin: 0; color: #1b5e20;">
              Your certificate has been minted as an NFT (Token ID: ${cert.tokenId}) on the blockchain.
            </p>
          </div>
          ` : ''}

          <div style="background: #e3f2fd; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <h4 style="color: #1976d2; margin-top: 0;">Certificate Hash</h4>
            <p style="font-family: monospace; background: #fff; padding: 10px; border-radius: 4px; word-break: break-all; font-size: 12px;">
              ${studentHash}
            </p>
          </div>

          <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
            <h4 style="color: #495057; margin-top: 0;">QR Code for Verification</h4>
            <p style="color: #6c757d; margin-bottom: 15px;">Scan this QR code to verify the certificate:</p>
            <img src="cid:qrcode" alt="Certificate QR Code" style="max-width: 200px; height: auto; border: 2px solid #dee2e6; border-radius: 8px;">
          </div>

          <div style="text-align: center; margin: 30px 0;">
            <a href="${verifyUrl}" style="background: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
              Verify Certificate Online
            </a>
          </div>

          <div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ffc107;">
            <p style="margin: 0; color: #856404;">
              <strong>Note:</strong> This certificate is secured as an NFT on the blockchain and can be verified by:
              <br>• Scanning the QR code
              <br>• Using the verification link above
              ${cert.tokenId ? `<br>• Using Token ID: ${cert.tokenId}` : ''}
            </p>
          </div>

          <hr style="border: none; border-top: 1px solid #dee2e6; margin: 30px 0;">
          <p style="color: #6c757d; font-size: 12px; text-align: center;">
            This is an automated message from CertVerify System
          </p>
        </div>
      `;

      sendCertificateEmail(
        input.recipientEmail,
        `Your ${input.courseName} Certificate is Ready!`,
        emailHtml,
        [qrAttachment]
      ).catch((error) => {
        console.error('Failed to send email:', error.message);
      });
    }

    res.status(201).json({
      certificate: cert,
      qr: qrDataUrl,
      verifyUrl,
      studentHash,
      ipfsHash: pinned.cid,
      tokenId: blockchainResult?.tokenId,
      contractAddress: blockchainResult?.contractAddress,
      blockchainTxHash: blockchainResult?.hash,
      blockchainBlockNumber: blockchainResult?.blockNumber,
      blockchainGasUsed: blockchainResult?.gasUsed,
      nftMinted: !!blockchainResult?.tokenId
    });
  } catch (err) {
    if (err instanceof ZodError) {
      console.error("Validation error:", err.issues);
      return res.status(400).json({ message: 'Invalid input', issues: err.issues });
    }
    next(err);
  }
});

// Verify by token
router.get('/verify', async (req, res, next) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ message: 'Missing token' });

    const cert = await Certificate.findOne({ verificationToken: token });
    if (!cert) return res.status(404).json({ message: 'Invalid token' });

    let onChainValid = false;
    let nftData = null;

    // If NFT minted, verify using tokenId
    if (cert.tokenId) {
      try {
        const nftVerification = await verifyNFTOnChain(cert.tokenId);
        onChainValid = nftVerification.valid;
        nftData = await getCertificateNFT(cert.tokenId);
      } catch (blockchainError) {
        console.warn('NFT verification failed:', blockchainError.message);
        onChainValid = cert.nftMinted;
      }
    } else {
      // Legacy verification
      const wasIssuedOnChain = !!cert.blockchainTxHash;
      try {
        onChainValid = await verifyOnChain(cert.certificateId);
      } catch (blockchainError) {
        console.warn('Blockchain verification failed:', blockchainError.message);
        onChainValid = wasIssuedOnChain;
      }
    }

    const isValid = cert.status === 'valid' && (onChainValid || process.env.NODE_ENV === 'development');

    res.json({
      isValid,
      certificate: cert,
      blockchainVerification: onChainValid,
      nftData,
      tokenId: cert.tokenId,
      contractAddress: cert.contractAddress,
      ipfsHash: cert.ipfsHash || cert.ipfsHash || null
    });
  } catch (err) {
    next(err);
  }
});

// Verify by tokenId (NFT)
router.get('/verify/by-token-id/:tokenId', async (req, res, next) => {
  try {
    const { tokenId } = req.params;

    // First check database
    let cert = await Certificate.findOne({ tokenId: tokenId });

    // Verify on blockchain
    let nftData = null;
    let onChainValid = false;

    try {
      const nftVerification = await verifyNFTOnChain(tokenId);
      onChainValid = nftVerification.valid;
      nftData = await getCertificateNFT(tokenId);
    } catch (blockchainError) {
      console.warn('NFT verification failed:', blockchainError.message);
    }

    // If not in database but exists on chain, return chain data
    if (!cert && nftData) {
      return res.json({
        isValid: onChainValid && !nftData.revoked,
        certificate: null,
        nftData,
        tokenId,
        contractAddress: getContractAddress(),
        blockchainVerification: onChainValid,
        onChainOnly: true
      });
    }

    if (!cert) {
      return res.status(404).json({ isValid: false, message: 'Certificate not found' });
    }

    const isValid = cert.status === 'valid' && (onChainValid || process.env.NODE_ENV === 'development');

    res.json({
      isValid,
      certificate: cert,
      nftData,
      tokenId: cert.tokenId,
      contractAddress: cert.contractAddress,
      blockchainVerification: onChainValid,
      ipfsHash: cert.ipfsHash || cert.ipfsHash || null
    });
  } catch (err) {
    next(err);
  }
});

// Verify by certificate ID (legacy + NFT support)
router.get('/verify/by-id/:certificateId', async (req, res, next) => {
  try {
    const cert = await Certificate.findOne({ certificateId: req.params.certificateId });
    if (!cert) return res.status(404).json({ isValid: false, message: 'Not found' });

    let onChainValid = false;
    let nftData = null;

    // If NFT minted, verify using tokenId
    if (cert.tokenId) {
      try {
        const nftVerification = await verifyNFTOnChain(cert.tokenId);
        onChainValid = nftVerification.valid;
        nftData = await getCertificateNFT(cert.tokenId);
      } catch (blockchainError) {
        console.warn('NFT verification failed:', blockchainError.message);
        onChainValid = cert.nftMinted;
      }
    } else {
      // Legacy verification
      const wasIssuedOnChain = !!cert.blockchainTxHash;
      try {
        onChainValid = await verifyOnChain(cert.certificateId);
      } catch (blockchainError) {
        console.warn('Blockchain verification failed:', blockchainError.message);
        onChainValid = wasIssuedOnChain;
      }
    }

    const isValid = cert.status === 'valid' && (onChainValid || process.env.NODE_ENV === 'development');

    res.json({
      isValid,
      certificate: cert,
      nftData,
      tokenId: cert.tokenId,
      contractAddress: cert.contractAddress,
      blockchainVerification: onChainValid,
      ipfsHash: cert.ipfsHash || cert.ipfsHash || null
    });
  } catch (err) {
    next(err);
  }
});

// Verify by hash
router.post('/verify/hash', async (req, res, next) => {
  try {
    const { certificateId, providedHash } = req.body;
    if (!certificateId || !providedHash) {
      return res.status(400).json({ message: 'Certificate ID and hash are required' });
    }

    const cert = await Certificate.findOne({ certificateId });
    if (!cert) return res.status(404).json({ isValid: false, message: 'Certificate not found' });

    const storedHash = cert.ipfsHash;
    const hashMatch = storedHash === providedHash;

    let onChainValid = false;
    if (cert.tokenId) {
      const nftVerification = await verifyNFTOnChain(cert.tokenId);
      onChainValid = nftVerification.valid;
    } else {
      onChainValid = await verifyOnChain(cert.certificateId);
    }

    const isValid = cert.status === 'valid' && (onChainValid || process.env.NODE_ENV === 'development') && hashMatch;

    res.json({
      isValid,
      hashMatch,
      onChainValid,
      certificate: cert,
      tokenId: cert.tokenId,
      storedHash,
      providedHash
    });
  } catch (err) {
    next(err);
  }
});

// Verify QR data
router.post('/verify/qr', async (req, res, next) => {
  try {
    const { qrData } = req.body;
    if (!qrData) {
      return res.status(400).json({ message: 'QR data is required' });
    }

    let parsedData;
    try {
      parsedData = JSON.parse(qrData);
    } catch (e) {
      return res.status(400).json({ message: 'Invalid QR data format' });
    }

    if (parsedData.type === 'certificate') {
      const cert = await Certificate.findOne({ certificateId: parsedData.certificateId });
      if (!cert) return res.status(404).json({ isValid: false, message: 'Certificate not found' });

      const hashMatch = cert.ipfsHash === parsedData.hash;

      let onChainValid = false;
      let nftData = null;

      if (cert.tokenId) {
        const nftVerification = await verifyNFTOnChain(cert.tokenId);
        onChainValid = nftVerification.valid;
        nftData = await getCertificateNFT(cert.tokenId);
      } else {
        onChainValid = await verifyOnChain(cert.certificateId);
      }

      const isValid = cert.status === 'valid' && (onChainValid || process.env.NODE_ENV === 'development') && hashMatch;

      res.json({
        isValid,
        hashMatch,
        onChainValid,
        certificate: cert,
        nftData,
        tokenId: cert.tokenId,
        qrData: parsedData
      });
    } else {
      res.status(400).json({ message: 'Unsupported QR type' });
    }
  } catch (err) {
    next(err);
  }
});

// Get all certificates issued by the current issuer
router.get('/issuer-certificates', authenticate, authorize(USER_ROLES.ISSUER, USER_ROLES.ADMIN), async (req, res, next) => {
  try {
    const certificates = await Certificate.find({ issuer: req.currentUser._id })
      .sort({ createdAt: -1 })
      .populate('issuer', 'name email organization');

    res.json({ certificates });
  } catch (err) {
    next(err);
  }
});

// Revoke a certificate
router.post('/revoke/:certificateId', authenticate, authorize(USER_ROLES.ISSUER, USER_ROLES.ADMIN), async (req, res, next) => {
  try {
    const { reason } = req.body;
    const certificateId = req.params.certificateId;

    const cert = await Certificate.findOne({
      certificateId,
      issuer: req.currentUser._id
    });

    if (!cert) {
      return res.status(404).json({ message: 'Certificate not found or not authorized' });
    }

    if (cert.status === 'revoked') {
      return res.status(400).json({ message: 'Certificate already revoked' });
    }

    // Update database status
    cert.status = 'revoked';
    cert.revokeReason = reason || 'No reason provided';
    await cert.save();

    // Revoke on blockchain
    let txHash = null;
    if (cert.tokenId) {
      // Revoke NFT
      txHash = await revokeNFTOnChain(cert.tokenId, reason);
    } else {
      // Legacy revoke
      txHash = await revokeCertificateOnChain(certificateId, reason);
    }

    if (txHash) {
      cert.blockchainRevokeTxHash = txHash;
      await cert.save();
    }

    res.json({
      message: 'Certificate revoked successfully',
      certificate: cert
    });
  } catch (err) {
    next(err);
  }
});

// Get certificate by ID
router.get('/:certificateId', authenticate, async (req, res, next) => {
  try {
    const cert = await Certificate.findOne({ certificateId: req.params.certificateId }).populate('issuer', 'name email organization role');
    if (!cert) return res.status(404).json({ message: 'Not found' });
    const baseUrl = process.env.APP_BASE_URL || 'http://localhost:4000';
    const verifyUrl = cert.tokenId
      ? `${baseUrl}/api/cert/verify/by-token-id/${cert.tokenId}`
      : `${baseUrl}/api/cert/verify?token=${cert.verificationToken}`;
    const qr = await generateCertificateQr(cert, cert.verificationToken, baseUrl);
    res.json({ certificate: cert, qr, verifyUrl, tokenId: cert.tokenId });
  } catch (err) {
    next(err);
  }
});

// Download certificate PDF
router.get('/download/:certificateId', async (req, res, next) => {
  try {
    const cert = await Certificate.findOne({ certificateId: req.params.certificateId }).populate('issuer', 'name organization');
    if (!cert) return res.status(404).json({ message: 'Not found' });

    let onChainValid = false;
    if (cert.tokenId) {
      const nftVerification = await verifyNFTOnChain(cert.tokenId);
      onChainValid = nftVerification.valid;
    } else {
      onChainValid = await verifyOnChain(cert.certificateId);
    }

    const isValid = cert.status === 'valid' && (onChainValid || process.env.NODE_ENV === 'development');

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="certificate-${cert.certificateId}.pdf"`);
    doc.pipe(res);
    doc.fontSize(22).text('Certificate of Completion', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Recipient: ${cert.recipientName}`);
    doc.text(`Course: ${cert.courseName}`);
    doc.text(`Issued On: ${new Date(cert.issuedOn).toDateString()}`);
    doc.text(`Certificate ID: ${cert.certificateId}`);
    if (cert.tokenId) {
      doc.text(`NFT Token ID: ${cert.tokenId}`);
    }
    doc.text(`Issuer: ${cert.issuer?.name || ''} (${cert.issuer?.organization || ''})`);
    doc.moveDown();
    doc.text(`Status: ${isValid ? 'VALID' : 'INVALID'}`);
    doc.end();
  } catch (err) {
    next(err);
  }
});

// Get contract ABI for frontend
router.get('/contract/abi', async (req, res, next) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);

    // Try NFT ABI first
    let abiPath = path.resolve(__dirname, '../../abi/CertificateNFT.json');
    if (!fs.existsSync(abiPath)) {
      abiPath = path.resolve(__dirname, '../../abi/Certificate.json');
    }

    const abi = JSON.parse(fs.readFileSync(abiPath, 'utf-8')).abi || JSON.parse(fs.readFileSync(abiPath, 'utf-8'));
    res.json(abi);
  } catch (error) {
    console.error('Error loading contract ABI:', error);
    res.status(500).json({ message: 'Failed to load contract ABI' });
  }
});

// Get contract info
router.get('/contract/info', async (req, res, next) => {
  try {
    res.json({
      contractAddress: getContractAddress(),
      network: 'sepolia'
    });
  } catch (error) {
    console.error('Error getting contract info:', error);
    res.status(500).json({ message: 'Failed to get contract info' });
  }
});

// Link wallet address to user account
router.post('/link-wallet', authenticate, async (req, res, next) => {
  try {
    const { walletAddress } = req.body;

    if (!walletAddress) {
      return res.status(400).json({ message: 'Wallet address is required' });
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return res.status(400).json({ message: 'Invalid wallet address format' });
    }

    const existingUser = await User.findOne({ walletAddress });
    if (existingUser && existingUser._id.toString() !== req.user.sub) {
      return res.status(400).json({ message: 'Wallet address is already linked to another account' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.sub,
      { walletAddress },
      { new: true }
    );

    res.json({
      message: 'Wallet linked successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress
      }
    });
  } catch (error) {
    console.error('Error linking wallet:', error);
    res.status(500).json({ message: 'Failed to link wallet' });
  }
});

// Unlink wallet address from user account
router.delete('/unlink-wallet', authenticate, async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user.sub,
      { $unset: { walletAddress: 1 } },
      { new: true }
    );

    res.json({
      message: 'Wallet unlinked successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress
      }
    });
  } catch (error) {
    console.error('Error unlinking wallet:', error);
    res.status(500).json({ message: 'Failed to unlink wallet' });
  }
});

// Get user's wallet status
router.get('/wallet-status', authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub);
    res.json({
      hasWallet: !!user.walletAddress,
      walletAddress: user.walletAddress,
      canIssue: user.canIssue()
    });
  } catch (error) {
    console.error('Error getting wallet status:', error);
    res.status(500).json({ message: 'Failed to get wallet status' });
  }
});

export default router;

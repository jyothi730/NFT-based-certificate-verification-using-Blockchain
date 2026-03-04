import QRCode from 'qrcode';
import crypto from 'crypto';

export async function generateQrDataUrl(data) {
  return QRCode.toDataURL(data, { errorCorrectionLevel: 'M', margin: 1, width: 320 });
}

export async function generateCertificateQr(certificateData, verificationToken, baseUrlOrFrontend) {
  // Create a URL that opens the frontend verification page
  // Prefer tokenId for NFT certificates
  let verifyUrl;
  if (certificateData.tokenId) {
    verifyUrl = `${baseUrlOrFrontend}/verify?tokenId=${certificateData.tokenId}`;
  } else {
    verifyUrl = `${baseUrlOrFrontend}/verify?token=${verificationToken}`;
  }

  console.log('Generated verification URL:', verifyUrl);

  // Generate QR code with direct URL for universal scanner compatibility
  return QRCode.toDataURL(verifyUrl, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 400
  });
}

export async function generateVerificationQr(verifyUrl) {
  return QRCode.toDataURL(verifyUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 320
  });
}

export async function generateBatchQr(merkleRoot, proof, leaf, baseUrl) {
  const qrData = {
    type: 'batch_certificate',
    merkleRoot: merkleRoot,
    proof: proof,
    leaf: leaf,
    verifyUrl: `${baseUrl}/api/cert/verify/batch`,
    timestamp: Date.now()
  };

  return QRCode.toDataURL(JSON.stringify(qrData), {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 400
  });
}

export function generateStudentHash(studentDetails) {
  const hashData = {
    name: studentDetails.recipientName,
    course: studentDetails.courseName,
    issuedOn: studentDetails.issuedOn,
    certificateId: studentDetails.certificateId
  };

  return crypto.createHash('sha256')
    .update(JSON.stringify(hashData))
    .digest('hex');
}

import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000',
});

export const AuthApi = {
  async getIssuerStatus(walletAddress) {
    const { data } = await api.get('/api/auth/issuer-status', {
      params: { wallet: walletAddress },
    });
    return data;
  },
};

export const CertApi = {
  async getContractABI() {
    const { data } = await api.get('/api/cert/contract/abi');
    return data;
  },
  async getContractInfo() {
    const { data } = await api.get('/api/cert/contract/info');
    return data;
  },
};

export const NotifyApi = {
  async sendIssueEmail({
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
    file,
  }) {
    const formData = new FormData();
    formData.append('studentEmail', studentEmail);
    if (studentWallet) formData.append('studentWallet', studentWallet);
    formData.append('tokenId', tokenId);
    formData.append('verifyUrl', verifyUrl);
    if (studentName) formData.append('studentName', studentName);
    if (courseName) formData.append('courseName', courseName);
    if (certificateId) formData.append('certificateId', certificateId);
    if (issuedOn) formData.append('issuedOn', issuedOn);
    if (expiryDate) formData.append('expiryDate', expiryDate);
    if (qrDataUrl) formData.append('qrDataUrl', qrDataUrl);
    if (file) {
      formData.append('file', file);
    }
    const { data } = await api.post('/api/notify/issue-email', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
};

export async function ipfsUploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post('/api/ipfs/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export default api;

import mongoose from 'mongoose';

const certificateSchema = new mongoose.Schema(
  {
    certificateId: { type: String, required: true, unique: true, index: true },
    recipientName: { type: String, required: true },
    recipientEmail: { type: String },
    courseName: { type: String, required: true },
    issuedOn: { type: Date, required: true },
    validUntil: { type: Date },
    issuer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    metadata: { type: Object },
    blockchainTxHash: { type: String },
    blockchainBlockNumber: { type: Number },
    blockchainGasUsed: { type: String },
    blockchainRevokeTxHash: { type: String },
    status: { type: String, enum: ['valid', 'revoked'], default: 'valid' },
    revokeReason: { type: String },
    verificationToken: { type: String, index: true },
    studentHash: { type: String, index: true },
    ipfsHash: { type: String, index: true },
    // NFT-specific fields
    tokenId: { type: String, index: true },
    contractAddress: { type: String },
    nftMinted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Certificate = mongoose.model('Certificate', certificateSchema);

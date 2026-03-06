import { Link } from 'react-router-dom'

export default function HomePage() {
  return (
    <div className="page-enter">
      <h1 className="title">CertChain</h1>
      <p className="subtitle">
        Issue and verify tamper-proof certificates on the blockchain. Soulbound NFTs + IPFS.
      </p>

      <div className="grid two" style={{ marginTop: 32 }}>
        <Link to="/login" className="card card-stagger-1" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="badge">Issue</span>
          <h2 style={{ margin: '12px 0 10px', fontSize: '1.35rem', fontWeight: 700 }}>
            Issue certificates
          </h2>
          <p style={{ color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
            Connect MetaMask, upload a certificate file, and mint a Soulbound NFT to the student wallet.
          </p>
          <span className="btn secondary" style={{ marginTop: 20, display: 'inline-block' }}>
            Go to dashboard →
          </span>
        </Link>

        <Link to="/verify" className="card card-stagger-2" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="badge" style={{ background: 'var(--success-dim)', color: 'var(--success)' }}>Verify</span>
          <h2 style={{ margin: '12px 0 10px', fontSize: '1.35rem', fontWeight: 700 }}>
            Verify certificates
          </h2>
          <p style={{ color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
            Enter a token ID or scan the QR code. Verification is done on-chain and via IPFS hash.
          </p>
          <span className="btn" style={{ marginTop: 20, display: 'inline-block' }}>
            Open verifier →
          </span>
        </Link>
      </div>
    </div>
  )
}

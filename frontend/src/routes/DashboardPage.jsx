import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ethers } from 'ethers'
import useAuth from '../state/useAuth.js'
import useWallet from '../state/useWallet.js'
import { ipfsUploadFile, NotifyApi } from '../lib/api.js'
import { sha256Hex } from '../lib/hash.js'
import { issueCertificateTx, revokeCertificateTx, hashToBytes32 } from '../lib/contract.js'
import QRCode from 'qrcode'

export default function DashboardPage() {
  const { address, isIssuer, isOwner } = useAuth()
  const { isConnected, connectWallet, switchToSepolia } = useWallet()
  const navigate = useNavigate()

  const [studentWallet, setStudentWallet] = useState('')
  const [studentEmail, setStudentEmail] = useState('')
  const [studentName, setStudentName] = useState('')
  const [courseName, setCourseName] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [certFile, setCertFile] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [revokeTokenId, setRevokeTokenId] = useState('')
  const [revoking, setRevoking] = useState(false)
  const [revokeMsg, setRevokeMsg] = useState('')

  useEffect(() => {
    if (!address) {
      navigate('/login')
      return
    }
    if (!isIssuer && !isOwner) {
      navigate('/login')
      return
    }
  }, [address, isIssuer, isOwner, navigate])

  useEffect(() => {
    if (address && !isConnected) {
      connectWallet().catch(console.error)
    }
  }, [address, isConnected, connectWallet])

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    setResult(null)
    try {
      if (!certFile) throw new Error('Please select a certificate file')
      if (!studentEmail) throw new Error('Please enter a student email')
      if (!studentWallet || !ethers.isAddress(studentWallet)) throw new Error('Please enter a valid student wallet address')
      if (!studentName) throw new Error('Please enter a student name')
      if (!courseName) throw new Error('Please enter a course name')
      await switchToSepolia()
      const hashHex = await sha256Hex(certFile)
      const certificateHashBytes32 = hashToBytes32(hashHex)
      const { cid } = await ipfsUploadFile(certFile)
      if (!cid) throw new Error('IPFS upload failed')
      const provider = new ethers.BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const validUntilSeconds = expiryDate ? Math.floor(new Date(expiryDate).getTime() / 1000) : 0
      const tokenId = await issueCertificateTx(
        signer,
        studentWallet,
        certificateHashBytes32,
        cid,
        studentName,
        courseName,
        validUntilSeconds,
      )
      if (!tokenId) throw new Error('Issue succeeded but token ID not found')
      const origin = window.location.origin
      const verifyUrl = `${origin}/verify?tokenId=${tokenId}`
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, { errorCorrectionLevel: 'H', margin: 2, width: 280 })
      setResult({ tokenId, verifyUrl, qrDataUrl, cid })

      // Fire-and-forget email notification; failure shouldn't block UI.
      try {
        const certificateId = `CERT-${String(tokenId).padStart(3, '0')}`
        const issuedOn = new Date().toISOString()
        await NotifyApi.sendIssueEmail({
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
          file: certFile,
        })
      } catch (emailErr) {
        console.warn('Failed to send certificate email:', emailErr?.message || emailErr)
      }
    } catch (err) {
      setError(err.message || 'Failed to issue certificate')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRevoke(e) {
    e.preventDefault()
    const id = revokeTokenId.trim()
    if (!id) return
    setRevoking(true)
    setRevokeMsg('')
    setError('')
    try {
      await switchToSepolia()
      const provider = new ethers.BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      await revokeCertificateTx(signer, id)
      setRevokeMsg(`Certificate #${id} revoked.`)
      setRevokeTokenId('')
    } catch (err) {
      setError(err.message || 'Revoke failed')
    } finally {
      setRevoking(false)
    }
  }

  if (!address) return null

  return (
    <div className="page-enter">
      <h1 className="title">Issuer Dashboard</h1>
      <p className="subtitle">Issue Soulbound NFT certificates (blockchain + IPFS only)</p>

      <div className="grid two">
        <div className="card card-stagger-1">
          <h3>Issue certificate</h3>
          <div
            className="badge"
            style={{
              marginBottom: 18,
              background: isConnected ? 'var(--success-dim)' : 'var(--warn-dim)',
              color: isConnected ? 'var(--success)' : 'var(--warn)',
            }}
          >
            {isConnected && address ? `Connected: ${address.slice(0, 6)}…${address.slice(-4)}` : 'MetaMask not connected'}
          </div>

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label>Student wallet address</label>
              <input
                value={studentWallet}
                onChange={(e) => setStudentWallet(e.target.value.trim())}
                placeholder="0x..."
                required
              />
            </div>
            <div className="field">
              <label>Student name</label>
              <input
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Full name on certificate"
                required
              />
            </div>
            <div className="field">
              <label>Course / program name</label>
              <input
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="e.g. B.Tech Computer Science"
                required
              />
            </div>
            <div className="field">
              <label>Student email</label>
              <input
                type="email"
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value.trim())}
                placeholder="student@example.com"
                required
              />
            </div>
            <div className="field">
              <label>Expiry date (optional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Certificate file (PDF, image, etc.)</label>
              <input
                type="file"
                accept="*/*"
                onChange={(e) => setCertFile(e.target.files?.[0] || null)}
                required
              />
            </div>
            {error && <div className="badge status invalid" style={{ marginBottom: 12 }}>{error}</div>}
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? <span className="loading-dots">Issuing…</span> : 'Issue certificate'}
            </button>
          </form>

          <div style={{ marginTop: 28, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            <h4>Revoke certificate</h4>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 12 }}>
              Only the issuer who issued the certificate can revoke it.
            </p>
            <form onSubmit={handleRevoke} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                value={revokeTokenId}
                onChange={(e) => setRevokeTokenId(e.target.value)}
                placeholder="Token ID"
                style={{ width: 120 }}
              />
              <button type="submit" className="btn btn-danger" disabled={revoking}>
                {revoking ? 'Revoking…' : 'Revoke'}
              </button>
            </form>
            {revokeMsg && <div className="badge status valid" style={{ marginTop: 10 }}>{revokeMsg}</div>}
          </div>
        </div>

        <div className="card card-stagger-2">
          <h3>Result</h3>
          {!result && (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              Upload a certificate file and enter the student wallet. The QR code will appear here after issuing.
            </p>
          )}
          {result && (
            <div className="result-status">
              <div className="badge status valid" style={{ marginBottom: 16 }}>Issued</div>
              <div style={{ marginBottom: 8 }}><strong>Token ID</strong> {result.tokenId}</div>
              <div style={{ marginBottom: 12, wordBreak: 'break-all' }}><strong>IPFS CID</strong> {result.cid}</div>
              <a href={result.verifyUrl} target="_blank" rel="noreferrer" className="result-link">
                Open verification link →
              </a>
              {result.qrDataUrl && (
                <div className="qr-wrap">
                  <img src={result.qrDataUrl} alt="QR Code" width={200} height={200} />
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10, marginBottom: 0 }}>Scan to verify</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

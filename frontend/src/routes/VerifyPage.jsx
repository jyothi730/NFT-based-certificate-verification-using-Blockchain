import { useEffect, useState } from 'react'
import { Scanner } from '@yudiel/react-qr-scanner'
import { ethers } from 'ethers'
import { getCertificateByTokenId } from '../lib/contract.js'
import { sha256Hex } from '../lib/hash.js'
import { hashToBytes32 } from '../lib/contract.js'

const IPFS_GATEWAY = 'https://gateway.pinata.cloud/ipfs'

function getReadProvider() {
  return new ethers.JsonRpcProvider(import.meta.env.VITE_RPC_URL || 'https://rpc.sepolia.org')
}

export default function VerifyPage() {
  const [tokenId, setTokenId] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [showScanner, setShowScanner] = useState(false)

  async function verify(tokenIdStr) {
    const id = String(tokenIdStr).trim()
    if (!id) return
    setVerifying(true)
    setError('')
    setResult(null)
    try {
      const useProvider = getReadProvider()
      const cert = await getCertificateByTokenId(id, useProvider)
      if (!cert) {
        setResult({ status: 'INVALID', message: 'Certificate not found on blockchain', tokenId: id })
        return
      }
      const nowSeconds = Math.floor(Date.now() / 1000)
      const hasExpiry = !!cert.validUntil && Number(cert.validUntil) > 0
      const isExpired = hasExpiry && nowSeconds > Number(cert.validUntil)

      if (cert.revoked) {
        setResult({
          status: 'REVOKED',
          message: 'This certificate has been revoked',
          tokenId: id,
          certificateHash: cert.certificateHash,
          ipfsCID: cert.ipfsCID,
          student: cert.student,
          issuer: cert.issuer,
          issueDate: cert.issueDate,
        })
        return
      }
      // If the on-chain contract does not store a certificate hash, skip hash verification.
      let hashMatch = true
      if (cert.certificateHash) {
        hashMatch = false
        try {
          const url = `${IPFS_GATEWAY}/${cert.ipfsCID}`
          const res = await fetch(url)
          if (!res.ok) throw new Error('IPFS fetch failed')
          const blob = await res.blob()
          const computedHex = await sha256Hex(blob)
          const computedBytes32 = hashToBytes32(computedHex)
          let onChainHash = cert.certificateHash
          if (onChainHash != null && typeof onChainHash !== 'string') onChainHash = '0x' + BigInt(onChainHash).toString(16).padStart(64, '0')
          if (typeof onChainHash === 'string' && !onChainHash.startsWith('0x')) onChainHash = '0x' + onChainHash
          hashMatch = (computedBytes32.toLowerCase() === String(onChainHash).toLowerCase())
        } catch (e) {
          console.warn('IPFS/hash check:', e.message)
        }
        if (!hashMatch) {
          setResult({
            status: 'INVALID',
            message: 'Certificate file hash does not match blockchain record',
            tokenId: id,
            student: cert.student,
            issuer: cert.issuer,
            issueDate: cert.issueDate,
          })
          return
        }
      }
      setResult({
        status: isExpired ? 'EXPIRED' : 'VALID',
        message: isExpired ? 'Certificate validity period has ended' : 'Certificate is valid',
        tokenId: id,
        certificateHash: cert.certificateHash,
        ipfsCID: cert.ipfsCID,
        student: cert.student,
        issuer: cert.issuer,
        issueDate: cert.issueDate,
        validUntil: cert.validUntil,
        revoked: false,
      })
    } catch (err) {
      setError(err.message || 'Verification failed')
    } finally {
      setVerifying(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const urlTokenId = params.get('tokenId')
    if (urlTokenId) {
      setTokenId(urlTokenId)
      verify(urlTokenId)
    }
  }, [])

  function onScan(data) {
    if (!data) return
    let id = typeof data === 'string' ? data : ''
    try {
      const url = new URL(id)
      id = url.searchParams.get('tokenId') || id
    } catch (_) {}
    if (id) {
      setTokenId(id)
      verify(id)
      setShowScanner(false)
    }
  }

  return (
    <div className="page-enter" style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1 className="title">Verify certificate</h1>
      <p className="subtitle">Enter a token ID or scan the QR code (blockchain + IPFS)</p>

      <div className="grid two">
        <div className="card card-stagger-1">
          <div className="field" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Token ID (e.g. 1)"
              value={tokenId}
              onChange={(e) => setTokenId(e.target.value)}
              style={{ flex: 1 }}
            />
            <button type="button" className="btn" onClick={() => verify(tokenId)} disabled={verifying || !tokenId}>
              {verifying ? <span className="loading-dots">Verifying…</span> : 'Verify'}
            </button>
          </div>
          <div className="divider">or</div>
          <div className="card" style={{ background: 'var(--bg-elevated)', padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Scan QR</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>QR contains token ID</div>
              </div>
              <button type="button" className="btn secondary" onClick={() => setShowScanner((v) => !v)}>
                {showScanner ? 'Close' : 'Open camera'}
              </button>
            </div>
            {showScanner && (
              <div style={{ marginTop: 14 }}>
                <Scanner onDecode={onScan} onError={() => {}} style={{ width: '100%' }} />
              </div>
            )}
          </div>
        </div>

        <div className="card card-stagger-2">
          <h3>Result</h3>
          {!result && !error && (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>Enter a token ID or scan a QR code to verify.</p>
          )}
          {error && (
            <div className="badge status invalid" style={{ marginBottom: 12 }}>{error}</div>
          )}
          {result && (
            <div className="result-status">
              <div
                className={`badge status ${
                  result.status === 'VALID'
                    ? 'valid'
                    : result.status === 'REVOKED'
                    ? 'revoked'
                    : result.status === 'EXPIRED'
                    ? 'revoked'
                    : 'invalid'
                }`}
                style={{ fontSize: 15, padding: '10px 18px', marginBottom: 14 }}
              >
                {result.status}
              </div>
              <p style={{ marginBottom: 14, color: 'var(--text-muted)' }}>{result.message}</p>
              {result.student && (
                <div style={{ marginBottom: 8 }}>
                  <strong>
                    {/^0x[a-fA-F0-9]{40}$/.test(String(result.student))
                      ? 'Student address'
                      : 'Student name'}
                  </strong>{' '}
                  {result.student}
                </div>
              )}
              {result.issuer && (
                <div style={{ marginBottom: 8 }}><strong>Institution</strong> {result.issuer}</div>
              )}
              {result.issueDate != null && (
                <div style={{ marginBottom: 8 }}><strong>Issue date</strong> {new Date(result.issueDate * 1000).toLocaleString()}</div>
              )}
              {result.validUntil != null && Number(result.validUntil) > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <strong>Expiry date</strong>{' '}
                  {new Date(Number(result.validUntil) * 1000).toLocaleString()}
                </div>
              )}
              {result.revoked != null && (
                <div style={{ marginBottom: 8 }}><strong>Revoked</strong> {result.revoked ? 'Yes' : 'No'}</div>
              )}
              {result.tokenId && (
                <div style={{ marginBottom: 8 }}><strong>Token ID</strong> {result.tokenId}</div>
              )}
              {result.ipfsCID && (
                <div style={{ marginBottom: 8, wordBreak: 'break-all', fontSize: 13 }}><strong>IPFS CID</strong> {result.ipfsCID}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

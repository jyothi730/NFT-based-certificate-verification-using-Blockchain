import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ethers } from 'ethers'
import useAuth from '../state/useAuth.js'
import useWallet from '../state/useWallet.js'
import { getContractConfig } from '../lib/contract.js'

export default function AdminPage() {
  const { address, isOwner } = useAuth()
  const { isConnected, connectWallet, switchToSepolia } = useWallet()
  const navigate = useNavigate()
  const [issuerAddress, setIssuerAddress] = useState('')
  const [revokeAddress, setRevokeAddress] = useState('')
  const [institutionName, setInstitutionName] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!address) {
      navigate('/login')
      return
    }
    if (!isOwner) {
      navigate('/dashboard')
      return
    }
  }, [address, isOwner, navigate])

  useEffect(() => {
    if (address && !isConnected) {
      connectWallet().catch(console.error)
    }
  }, [address, isConnected, connectWallet])

  async function handleAuthorize(e) {
    e.preventDefault()
    if (!issuerAddress || !ethers.isAddress(issuerAddress)) {
      setError('Enter a valid wallet address')
      return
    }
    setLoading(true)
    setError('')
    setMessage('')
    try {
      await switchToSepolia()
      const { abi, address: contractAddress } = await getContractConfig()
      const provider = new ethers.BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const contract = new ethers.Contract(contractAddress, abi, signer)
      // Institution name is currently not stored on-chain, but we keep it in UI for future use.
      const tx = await contract.authorizeIssuer(issuerAddress)
      await tx.wait()
      setMessage(`Issuer ${issuerAddress.slice(0, 10)}… authorized.`)
      setIssuerAddress('')
      setInstitutionName('')
    } catch (err) {
      setError(err.message || 'Transaction failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleRevoke(e) {
    e.preventDefault()
    if (!revokeAddress || !ethers.isAddress(revokeAddress)) {
      setError('Enter a valid wallet address')
      return
    }
    setLoading(true)
    setError('')
    setMessage('')
    try {
      await switchToSepolia()
      const { abi, address: contractAddress } = await getContractConfig()
      const provider = new ethers.BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const contract = new ethers.Contract(contractAddress, abi, signer)
      const tx = await contract.revokeIssuer(revokeAddress)
      await tx.wait()
      setMessage(`Issuer ${revokeAddress.slice(0, 10)}… revoked.`)
      setRevokeAddress('')
    } catch (err) {
      setError(err.message || 'Transaction failed')
    } finally {
      setLoading(false)
    }
  }

  if (!address) return null

  return (
    <div className="page-enter" style={{ maxWidth: 560, margin: '0 auto' }}>
      <h1 className="title">Admin</h1>
      <p className="subtitle">Contract owner: manage authorized issuers on-chain</p>

      <div className="card card-stagger-1">
        <h3>Authorize issuer</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: 14, fontSize: 14 }}>
          Add a wallet address as an authorized issuer. They will be able to issue certificates.
        </p>
        <form onSubmit={handleAuthorize} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="field">
            <label>Issuer address</label>
            <input
              value={issuerAddress}
              onChange={(e) => setIssuerAddress(e.target.value.trim())}
              placeholder="0x..."
            />
          </div>
          <div className="field">
            <label>Institution name</label>
            <input
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder="e.g. XYZ University"
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn secondary" disabled={loading}>
              {loading ? <span className="loading-dots">…</span> : 'Authorize'}
            </button>
          </div>
        </form>
      </div>

      <div className="card card-stagger-2" style={{ marginTop: 20 }}>
        <h3>Revoke issuer</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: 14, fontSize: 14 }}>
          Remove a wallet from authorized issuers.
        </p>
        <form onSubmit={handleRevoke} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            value={revokeAddress}
            onChange={(e) => setRevokeAddress(e.target.value.trim())}
            placeholder="0x..."
            style={{ flex: 1, minWidth: 200 }}
          />
          <button type="submit" className="btn btn-danger" disabled={loading}>
            {loading ? <span className="loading-dots">…</span> : 'Revoke'}
          </button>
        </form>
      </div>

      {message && <div className="badge status valid result-status" style={{ marginTop: 16 }}>{message}</div>}
      {error && <div className="badge status invalid" style={{ marginTop: 16 }}>{error}</div>}
    </div>
  )
}

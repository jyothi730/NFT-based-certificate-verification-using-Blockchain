import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useAuth from '../state/useAuth.js'
import useWallet from '../state/useWallet.js'
import { AuthApi } from '../lib/api.js'

export default function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { setAuth } = useAuth()
  const { connectWallet, address, isConnected, switchToSepolia } = useWallet()

  async function handleConnectAndLogin() {
    setLoading(true)
    setError('')
    try {
      await connectWallet()
      await switchToSepolia()
    } catch (err) {
      setError(err.message || 'Failed to connect wallet')
      setLoading(false)
      return
    }
    setLoading(false)
  }

  async function handleCheckAndLogin() {
    if (!isConnected || !address) {
      setError('Please connect MetaMask first')
      return
    }
    setLoading(true)
    setError('')
    try {
      const status = await AuthApi.getIssuerStatus(address)
      if (status.isIssuer || status.isOwner) {
        setAuth({
          address,
          isIssuer: status.isIssuer,
          isOwner: status.isOwner,
        })
        if (status.isOwner) navigate('/admin')
        else navigate('/dashboard')
      } else {
        setError('This wallet is not an authorized issuer. Contact the contract owner to get authorized.')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to verify issuer status')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-enter" style={{ maxWidth: 480, margin: '0 auto' }}>
      <h1 className="title">Sign in</h1>
      <p className="subtitle">Connect MetaMask to sign in as an issuer or admin</p>

      <div className="card card-stagger-1">
        {!isConnected ? (
          <>
            <p style={{ marginBottom: 20, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Connect your wallet. Only authorized issuers and the contract owner can access the dashboard.
            </p>
            <button type="button" className="btn" onClick={handleConnectAndLogin} disabled={loading}>
              {loading ? <span className="loading-dots">Connecting…</span> : 'Connect MetaMask'}
            </button>
          </>
        ) : (
          <>
            <p style={{ marginBottom: 20 }}>
              Connected: <strong style={{ color: 'var(--accent)' }}>{address?.slice(0, 6)}…{address?.slice(-4)}</strong>
            </p>
            <button type="button" className="btn secondary" onClick={handleCheckAndLogin} disabled={loading}>
              {loading ? <span className="loading-dots">Checking…</span> : 'Sign in as Issuer / Admin'}
            </button>
          </>
        )}
        {error && (
          <div className="badge status invalid" style={{ marginTop: 16 }}>
            {error}
          </div>
        )}
      </div>
    </div>
  )
}

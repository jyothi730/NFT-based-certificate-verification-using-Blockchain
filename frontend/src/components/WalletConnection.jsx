import { useState } from 'react'
import useWallet from '../state/useWallet'

const WalletConnection = () => {
  const {
    isConnected,
    address,
    chainId,
    balance,
    isConnecting,
    error,
    connectWallet,
    disconnectWallet,
    switchToSepolia,
  } = useWallet()
  const [showDetails, setShowDetails] = useState(false)

  const formatAddress = (addr) => (addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '')
  const isLocalhost = chainId === 31337

  const handleConnect = async () => {
    try {
      await connectWallet()
    } catch (err) {
      console.error(err)
    }
  }

  if (!isConnected) {
    return (
      <div className="wallet-connection">
        <button
          type="button"
          className="btn"
          onClick={handleConnect}
          disabled={isConnecting}
        >
          {isConnecting ? (
            <span className="loading-dots">Connecting…</span>
          ) : (
            'Connect MetaMask'
          )}
        </button>
        {error && (
          <span className="badge status invalid" style={{ marginLeft: 8 }}>{error}</span>
        )}
      </div>
    )
  }

  return (
    <div className="wallet-connection" style={{ position: 'relative' }}>
      <div className="wallet-dot" title="Connected" />
      <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{formatAddress(address)}</span>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ padding: '6px 10px', fontSize: '0.8rem' }}
        onClick={() => setShowDetails(!showDetails)}
        aria-expanded={showDetails}
      >
        {showDetails ? '▼' : '▶'}
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ padding: '6px 10px', fontSize: '0.8rem', color: 'var(--danger)' }}
        onClick={disconnectWallet}
      >
        Disconnect
      </button>
      {showDetails && (
        <div className="wallet-details" style={{ position: 'absolute', top: '100%', right: 0, marginTop: 8, minWidth: 260, zIndex: 30 }}>
          <div><strong>Address</strong><br /><span style={{ fontFamily: 'monospace', fontSize: '0.75rem', wordBreak: 'break-all' }}>{address}</span></div>
          <div><strong>Network</strong> {isLocalhost ? 'Localhost' : `Chain ID ${chainId}`}</div>
          <div><strong>Balance</strong> {balance != null ? `${balance.toFixed(4)} ETH` : '—'}</div>
          {!isLocalhost && (
            <div style={{ marginTop: 10 }}>
              <button type="button" className="btn secondary" style={{ padding: '8px 14px', fontSize: '0.8rem' }} onClick={switchToSepolia}>
                Switch to Sepolia
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default WalletConnection

import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import useAuth from '../state/useAuth.js'
import WalletConnection from '../components/WalletConnection.jsx'

export default function RootLayout() {
  const { user, address, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <div className="app-wrap">
      <nav className="nav">
        <Link to="/" className="brand">CertChain</Link>
        <div className="navlinks">
          <Link to="/" className={location.pathname === '/' ? 'active' : ''}>Home</Link>
          <Link to="/login" className={location.pathname === '/login' ? 'active' : ''}>Login</Link>
          <Link to="/verify" className={location.pathname === '/verify' ? 'active' : ''}>Verify</Link>
          {address && (
            <>
              {user?.role === 'admin' && (
                <Link to="/admin" className={location.pathname === '/admin' ? 'active' : ''}>Admin</Link>
              )}
              <Link to="/dashboard" className={location.pathname === '/dashboard' ? 'active' : ''}>Dashboard</Link>
              <span className="nav-welcome">Welcome, {user?.name || address?.slice(0, 6) + '…' + address?.slice(-4)}</span>
              <button type="button" className="btn btn-ghost" onClick={() => { logout(); navigate('/') }}>
                Logout
              </button>
            </>
          )}
          <div className="wallet-section">
            <WalletConnection />
          </div>
        </div>
      </nav>
      <main className="container">
        <Outlet />
      </main>
    </div>
  )
}

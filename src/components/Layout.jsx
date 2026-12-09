import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import logoPeteng from '../assets/logo-peteng.png'
import { clearAuth, getAuth, subscribeLogoutBroadcast } from '../utils/authStorage'
import { clearCaptchaToken } from '../utils/captchaStorage'
import { logoutDinas } from '../services/authService'
import { supabase } from '../services/supabaseClient'
import '../css/Layout.css'

function Layout({ children, onSearch, searchPlaceholder = 'Cari ruas jalan / ID tiket...' }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [auth, setAuth] = useState(() => getAuth())
  const user = auth?.user || {}

  useEffect(() => {
    const syncAuth = () => setAuth(getAuth())
    window.addEventListener('peteng:auth-updated', syncAuth)
    const unsubscribeLogout = subscribeLogoutBroadcast(() => {
      clearAuth()
      clearCaptchaToken()
      if (supabase) {
        supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      }
      navigate('/login', { replace: true })
    })
    return () => {
      window.removeEventListener('peteng:auth-updated', syncAuth)
      unsubscribeLogout()
    }
  }, [navigate])

  // Live WIB/GMT+7 clock
  const [timeStr, setTimeStr] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      const options = {
        timeZone: 'Asia/Jakarta',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }
      setTimeStr(new Intl.DateTimeFormat('id-ID', options).format(now))
    }
    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  const handleLogout = async () => {
    try {
      await logoutDinas()
      navigate('/login', { replace: true })
    } catch (err) {
      navigate('/login', {
        replace: true,
        state: {
          logoutError:
            err?.message || 'Logout lokal berhasil, namun pencabutan sesi di server gagal.',
        },
      })
    }
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    if (onSearch) {
      onSearch(searchQuery)
    }
  }

  // Hasil pencarian ikut berubah saat mengetik, tanpa perlu menekan Enter
  const handleSearchChange = (e) => {
    const value = e.target.value
    setSearchQuery(value)
    if (onSearch) {
      onSearch(value)
    }
  }

  const currentPath = location.pathname

  const displayName = user.nama_dinas_perhubungan || user.email?.split('@')[0] || 'Petugas DISHUB'
  const displayRole = 'ADMIN DISHUB INDRAMAYU'

  const menuItems = [
    {
      to: '/dashboard',
      paths: ['/dashboard', '/monitoring-peta'],
      label: 'Monitoring Peta',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="m16 12-4-4-4 4" />
          <path d="M12 16V8" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ),
    },
    {
      to: '/laporan-warga',
      paths: ['/laporan-warga'],
      label: 'Laporan Warga',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      ),
    },
    {
      to: '/publikasi-progres',
      paths: ['/publikasi-progres'],
      label: 'Publikasi Progres',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3 11 18-5v12L3 13v-2z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      ),
    },
    {
      to: '/pengaturan',
      paths: ['/pengaturan-satgas', '/pengaturan'],
      label: 'Pengaturan',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ),
    },
  ]

  return (
    <div className="peteng-app">
      {/* ===================== TOP HEADER ===================== */}
      <header className="peteng-topbar">
        {/* Left: Brand Identity & Live WIB Clock */}
        <div className="topbar-left">
          <div className="topbar-brand">
            <Link to="/dashboard" className="brand-link" aria-label="PETENG Indramayu — Dashboard Monitoring Peta">
              <img src={logoPeteng} alt="Logo PETENG Indramayu" className="brand-logo-img" />
            </Link>
          </div>

          <div className="clock-widget" title="Waktu Indonesia Barat (GMT+7)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <div className="clock-details">
              <span className="clock-label">WIB</span>
              <span className="clock-time">{timeStr || '--:--:--'}</span>
            </div>
          </div>
        </div>

        {/* Center: Quick Search */}
        {onSearch && (
          <div className="topbar-center">
            <form onSubmit={handleSearchSubmit} className="topbar-search-form">
              <svg className="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="topbar-search-input"
                placeholder={searchPlaceholder}
                value={searchQuery}
                onChange={handleSearchChange}
                aria-label={searchPlaceholder}
              />
            </form>
          </div>
        )}

        {/* Right: Officer Profile & Logout */}
        <div className="topbar-user">

          <button
            type="button"
            className="officer-profile"
            onClick={() => navigate('/pengaturan')}
            title={`${displayName} — Buka Pengaturan Profil`}
          >
            <div className="officer-meta">
              <span className="officer-name">{displayName}</span>
              <span className="officer-role">{displayRole}</span>
            </div>
            <div className="officer-avatar" aria-hidden="true">
              {displayName.charAt(0).toUpperCase()}
            </div>
          </button>

          <button
            type="button"
            className="btn-topbar-logout"
            onClick={handleLogout}
            title="Keluar / Logout dari Aplikasi PETENG"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* ===================== BODY: SIDEBAR + CONTENT ===================== */}
      <div className="peteng-main-body">
        <aside className="peteng-sidebar" aria-label="Menu navigasi utama">
          <div className="sidebar-group">
            <span className="sidebar-section-label">NAVIGASI UTAMA</span>
            <nav className="sidebar-nav">
              {menuItems.map((item) => {
                const isActive = item.paths.includes(currentPath)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`nav-card ${isActive ? 'nav-card-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="nav-card-icon" aria-hidden="true">{item.icon}</span>
                    <span className="nav-card-text">
                      <span className="nav-card-title">{item.label}</span>
                    </span>
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="sidebar-footer">
            <span className="sidebar-footer-title">PETENG-DISHUB</span>
            <span className="sidebar-footer-sub">Monitoring PJU · Kab. Indramayu</span>
          </div>
        </aside>

        {/* Dynamic Page Content */}
        <main className="peteng-page-viewport">
          {children}
        </main>
      </div>
    </div>
  )
}

export default Layout

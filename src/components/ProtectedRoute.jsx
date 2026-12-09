import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { clearAuth, hasValidAuth, subscribeLogoutBroadcast } from '../utils/authStorage'
import { clearCaptchaToken } from '../utils/captchaStorage'
import { verifyPortalSession } from '../services/authService'
import { supabase } from '../services/supabaseClient'

function ProtectedRoute({ children }) {
  const [status, setStatus] = useState(() => (hasValidAuth() ? 'checking' : 'unauthorized'))
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    let active = true

    const unsubscribe = subscribeLogoutBroadcast(() => {
      clearAuth()
      clearCaptchaToken()
      if (supabase) {
        supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      }
      if (active) {
        setAuthError('')
        setStatus('unauthorized')
      }
    })

    if (!hasValidAuth()) {
      clearAuth()
      clearCaptchaToken()
      return () => {
        active = false
        unsubscribe()
      }
    }

    verifyPortalSession().then((result) => {
      if (!active) return
      if (result.valid) {
        setAuthError('')
        setStatus('authorized')
      } else {
        setAuthError(result.reason || '')
        setStatus('unauthorized')
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  if (status === 'checking') {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0f172a',
          color: '#e2e8f0',
          fontSize: '0.95rem',
          fontWeight: 500,
        }}
      >
        Memverifikasi sesi portal PETENG-DISHUB...
      </div>
    )
  }

  if (status === 'unauthorized') {
    return (
      <Navigate
        to="/login"
        replace
        state={authError ? { logoutError: authError } : undefined}
      />
    )
  }

  return children || <Outlet />
}

export default ProtectedRoute

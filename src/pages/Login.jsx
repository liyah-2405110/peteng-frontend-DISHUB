import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import logoPeteng from '../assets/logo-peteng.png'
import RecaptchaWidget from '../components/RecaptchaWidget'
import { loginDinas } from '../services/authService'
import { saveAuth } from '../utils/authStorage'
import { clearCaptchaToken } from '../utils/captchaStorage'
import '../css/Login.css'

const RECAPTCHA_SITE_KEY = (import.meta.env.VITE_RECAPTCHA_SITE_KEY || '').trim()

function Login() {
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(() => location.state?.logoutError || '')
  const [loading, setLoading] = useState(false)

  const [recaptchaToken, setRecaptchaToken] = useState('')
  const [captchaError, setCaptchaError] = useState('')
  const recaptchaRef = useRef(null)

  useEffect(() => {
    clearCaptchaToken()
  }, [])

  useEffect(() => {
    if (!location.state?.logoutError) return
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  useEffect(() => {
    if (!error) return undefined

    const timeoutId = window.setTimeout(() => {
      setError('')
    }, 5000)

    return () => window.clearTimeout(timeoutId)
  }, [error])

  const handleRecaptchaVerify = useCallback((token) => {
    setRecaptchaToken(token || '')
    setCaptchaError('')
  }, [])

  const handleRecaptchaExpired = useCallback(() => {
    setRecaptchaToken('')
    setCaptchaError('Verifikasi Google reCAPTCHA sudah kedaluwarsa. Silakan centang ulang.')
  }, [])

  const handleRecaptchaError = useCallback((msg) => {
    setRecaptchaToken('')
    setCaptchaError(msg || 'Gagal memuat Google reCAPTCHA.')
  }, [])

  const handleLogin = async (event) => {
    event.preventDefault()
    setError('')
    setCaptchaError('')

    if (!RECAPTCHA_SITE_KEY) {
      const msg = 'Konfigurasi Google reCAPTCHA (VITE_RECAPTCHA_SITE_KEY) belum tersedia.'
      setCaptchaError(msg)
      setError(msg)
      return
    }

    if (!recaptchaToken) {
      const msg = 'Harap selesaikan verifikasi Google reCAPTCHA terlebih dahulu sebelum login.'
      setCaptchaError(msg)
      setError(msg)
      return
    }

    setLoading(true)

    try {
      const { token, portalCaptchaToken, user } = await loginDinas(email.trim(), password, {
        recaptchaToken,
      })
      saveAuth({ token, portalCaptchaToken, user })
      navigate('/monitoring-peta', { replace: true })
    } catch (err) {
      const message = err.message || 'Login gagal. Periksa kembali email dan password Anda.'
      setError(
        message.includes('Tidak dapat terhubung')
          ? 'Tidak dapat terhubung ke server. Periksa koneksi Anda.'
          : message,
      )
      if (err.isCaptchaError) {
        setCaptchaError(message)
      }
    } finally {
      setRecaptchaToken('')
      recaptchaRef.current?.reset()
      setLoading(false)
    }
  }

  const dismissError = () => {
    setError('')
  }

  return (
    <div className="login-page">
      {error && (
        <div className="login-toast" role="alert">
          <p>{error}</p>
          <button type="button" onClick={dismissError} aria-label="Tutup notifikasi">
            ×
          </button>
        </div>
      )}

      <div className="login-container">
        <img
          src={logoPeteng}
          alt="Logo PETENG Indramayu"
          className="login-logo"
        />

        <h1>SELAMAT DATANG</h1>
        <p className="login-subtitle">Masuk ke Portal Operasional PETENG-DISHUB</p>

        <form onSubmit={handleLogin} className="login-form">
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
          />

          <div className="login-password-field">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              autoComplete="current-password"
            />
            <button
              type="button"
              className="password-visibility-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              aria-pressed={showPassword}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {showPassword && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>

          <div className="login-captcha-group">
            <RecaptchaWidget
              ref={recaptchaRef}
              siteKey={RECAPTCHA_SITE_KEY}
              onVerify={handleRecaptchaVerify}
              onExpired={handleRecaptchaExpired}
              onError={handleRecaptchaError}
            />

            {captchaError && (
              <p className="login-captcha-error" role="alert">
                {captchaError}
              </p>
            )}
          </div>

          <button type="submit" disabled={loading || !recaptchaToken} className="btn-login-submit">
            {loading ? 'Memproses...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default Login
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import logoPeteng from '../assets/logo-peteng.png'
import { loginDinas } from '../services/authService'
import { fetchCaptchaChallenge } from '../services/captchaService'
import { saveAuth } from '../utils/authStorage'
import { clearCaptchaToken } from '../utils/captchaStorage'
import '../css/Login.css'

function Login() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [captchaChallenge, setCaptchaChallenge] = useState(null)
  const [captchaExpiresAt, setCaptchaExpiresAt] = useState(0)
  const [captchaAnswer, setCaptchaAnswer] = useState('')
  const [loadingCaptcha, setLoadingCaptcha] = useState(true)
  const [captchaError, setCaptchaError] = useState('')
  const captchaInputRef = useRef(null)

  const loadCaptchaChallenge = useCallback(async ({ preserveError = false } = {}) => {
    setLoadingCaptcha(true)
    if (!preserveError) {
      setCaptchaError('')
    }
    try {
      const data = await fetchCaptchaChallenge()
      setCaptchaChallenge(data)
      setCaptchaExpiresAt(Date.now() + (Number(data?.expires_in) || 300) * 1000)
      setCaptchaAnswer('')
    } catch (err) {
      setCaptchaChallenge(null)
      setCaptchaExpiresAt(0)
      const message = err.message || 'Gagal memuat tantangan CAPTCHA dari server.'
      if (!preserveError) {
        setCaptchaError(message)
      }
    } finally {
      setLoadingCaptcha(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    clearCaptchaToken()
    fetchCaptchaChallenge()
      .then((data) => {
        if (!active) return
        setCaptchaChallenge(data)
        setCaptchaExpiresAt(Date.now() + (Number(data?.expires_in) || 300) * 1000)
        setCaptchaAnswer('')
      })
      .catch((err) => {
        if (!active) return
        setCaptchaChallenge(null)
        setCaptchaExpiresAt(0)
        const message = err.message || 'Gagal memuat tantangan CAPTCHA dari server.'
        setCaptchaError(message)
      })
      .finally(() => {
        if (active) setLoadingCaptcha(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!error) return undefined

    const timeoutId = window.setTimeout(() => {
      setError('')
    }, 5000)

    return () => window.clearTimeout(timeoutId)
  }, [error])

  const handleLogin = async (event) => {
    event.preventDefault()
    setError('')
    setCaptchaError('')

    if (!captchaChallenge?.challenge_token) {
      const msg = 'Tantangan CAPTCHA belum tersedia. Klik Muat Ulang terlebih dahulu.'
      setCaptchaError(msg)
      setError(msg)
      return
    }

    if (captchaExpiresAt && Date.now() >= captchaExpiresAt) {
      const msg = 'Kode CAPTCHA sudah kedaluwarsa. Silakan masukkan kode CAPTCHA yang baru.'
      setCaptchaError(msg)
      setError(msg)
      await loadCaptchaChallenge({ preserveError: true })
      captchaInputRef.current?.focus()
      return
    }

    const trimmedAnswer = captchaAnswer.trim()
    if (!trimmedAnswer) {
      const msg = 'Harap masukkan kode CAPTCHA terlebih dahulu sebelum login.'
      setCaptchaError(msg)
      setError(msg)
      captchaInputRef.current?.focus()
      return
    }

    setLoading(true)

    try {
      const { token, user } = await loginDinas(email.trim(), password, {
        challengeToken: captchaChallenge.challenge_token,
        captchaAnswer: trimmedAnswer,
      })
      saveAuth({ token, user })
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
      if (!message.includes('Tidak dapat terhubung')) {
        // Tantangan CAPTCHA bersifat sekali pakai pada backend; muat ulang untuk percobaan berikutnya
        await loadCaptchaChallenge({ preserveError: true })
      }
    } finally {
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
            <div className="login-captcha-header">
              <span className="login-captcha-title">Verifikasi Keamanan</span>
              <span className="login-captcha-hint">Masukkan 5 karakter kode</span>
            </div>

            <div className="login-captcha-box">
              {loadingCaptcha ? (
                <div className="login-captcha-placeholder">Memuat CAPTCHA…</div>
              ) : captchaChallenge?.image_data_url ? (
                <img
                  src={captchaChallenge.image_data_url}
                  alt="Kode keamanan CAPTCHA"
                  className="login-captcha-img"
                />
              ) : (
                <div className="login-captcha-placeholder">CAPTCHA tidak tersedia</div>
              )}

              <button
                type="button"
                className="login-captcha-refresh"
                onClick={() => loadCaptchaChallenge()}
                disabled={loadingCaptcha || loading}
              >
                {loadingCaptcha ? 'Memuat…' : 'Muat Ulang'}
              </button>
            </div>

            <input
              ref={captchaInputRef}
              id="login-captcha-input"
              type="text"
              className="login-captcha-input"
              placeholder="Ketik kode CAPTCHA"
              value={captchaAnswer}
              onChange={(event) => {
                setCaptchaAnswer(event.target.value.toUpperCase())
                if (captchaError) setCaptchaError('')
              }}
              maxLength={10}
              autoComplete="off"
              aria-label="Kode keamanan CAPTCHA"
              disabled={loadingCaptcha || loading}
            />

            {captchaError && (
              <p className="login-captcha-error" role="alert">
                {captchaError}
              </p>
            )}
          </div>

          <button type="submit" disabled={loading || loadingCaptcha} className="btn-login-submit">
            {loading ? 'Memproses...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default Login
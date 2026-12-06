import { useCallback, useEffect, useState } from 'react'
import logoPeteng from '../assets/logo-peteng.png'
import {
  checkCaptchaStatus,
  fetchCaptchaChallenge,
  verifyCaptchaAnswer,
} from '../services/captchaService'
import {
  clearCaptchaToken,
  getCaptchaToken,
  saveCaptchaToken,
} from '../utils/captchaStorage'
import '../css/CaptchaGate.css'

function CaptchaGate({ children }) {
  const [status, setStatus] = useState('checking') // checking | required | verified
  const [challenge, setChallenge] = useState(null)
  const [answer, setAnswer] = useState('')
  const [loadingChallenge, setLoadingChallenge] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const loadChallenge = useCallback(async () => {
    setLoadingChallenge(true)
    setError('')
    try {
      const data = await fetchCaptchaChallenge()
      setChallenge(data)
      setAnswer('')
    } catch (err) {
      setError(err.message || 'Gagal memuat tantangan CAPTCHA dari server.')
    } finally {
      setLoadingChallenge(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const init = async () => {
      const existingToken = getCaptchaToken()
      if (existingToken) {
        try {
          const valid = await checkCaptchaStatus(existingToken)
          if (!active) return
          if (valid) {
            setStatus('verified')
            return
          }
          clearCaptchaToken()
        } catch (err) {
          if (!active) return
          setStatus('required')
          setError(err.message || 'Gagal memverifikasi sesi CAPTCHA.')
          return
        }
      }

      if (!active) return
      setStatus('required')
      loadChallenge()
    }
    init()
    return () => { active = false }
  }, [loadChallenge])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!challenge?.challenge_token || submitting) return
    const trimmed = answer.trim()
    if (!trimmed) {
      setError('Masukkan kode CAPTCHA terlebih dahulu.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const res = await verifyCaptchaAnswer(challenge.challenge_token, trimmed)
      if (!res?.captcha_token) {
        throw new Error('Server tidak mengembalikan token verifikasi CAPTCHA.')
      }
      saveCaptchaToken(res.captcha_token)
      setStatus('verified')
    } catch (err) {
      setError(err.message || 'Kode CAPTCHA tidak sesuai.')
      // Tantangan bersifat sekali pakai: muat tantangan baru setelah percobaan gagal.
      try {
        const nextChallenge = await fetchCaptchaChallenge()
        setChallenge(nextChallenge)
        setAnswer('')
      } catch (refreshErr) {
        setError(refreshErr.message || err.message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (status === 'verified') {
    return children
  }

  return (
    <div className="cg-page">
      <div className="cg-card" role="region" aria-labelledby="cg-heading">
        <div className="cg-header">
          <img src={logoPeteng} alt="Logo PETENG-DISHUB" className="cg-logo" />
          <div>
            <span className="cg-eyebrow">VERIFIKASI KEAMANAN</span>
            <h1 id="cg-heading" className="cg-title">Portal PETENG-DISHUB</h1>
          </div>
        </div>

        {status === 'checking' ? (
          <p className="cg-desc">Memeriksa sesi verifikasi keamanan dengan server…</p>
        ) : (
          <>
            <p className="cg-desc">
              Selesaikan verifikasi CAPTCHA berikut sebelum mengakses website PETENG-DISHUB.
              Verifikasi hanya diperlukan satu kali selama sesi browser ini aktif.
            </p>

            <div className="cg-challenge-box">
              {loadingChallenge ? (
                <div className="cg-captcha-placeholder">Memuat gambar CAPTCHA…</div>
              ) : challenge?.image_data_url ? (
                <img
                  src={challenge.image_data_url}
                  alt="Kode keamanan CAPTCHA"
                  className="cg-captcha-img"
                />
              ) : (
                <div className="cg-captcha-placeholder">CAPTCHA belum tersedia</div>
              )}

              <button
                type="button"
                className="cg-btn-refresh"
                onClick={loadChallenge}
                disabled={loadingChallenge || submitting}
              >
                {loadingChallenge ? 'Memuat…' : 'Muat Ulang'}
              </button>
            </div>

            {error && (
              <p className="cg-error" role="alert">
                {error}
              </p>
            )}

            <form className="cg-form" onSubmit={handleSubmit}>
              <label htmlFor="cg-answer-input" className="cg-label">
                Masukkan 5 karakter kode di atas
              </label>
              <input
                id="cg-answer-input"
                type="text"
                className="cg-input"
                value={answer}
                onChange={(e) => setAnswer(e.target.value.toUpperCase())}
                placeholder="Ketik kode CAPTCHA"
                maxLength={10}
                autoComplete="off"
                autoFocus
                disabled={loadingChallenge || submitting || !challenge?.challenge_token}
              />
              <button
                type="submit"
                className="cg-btn-submit"
                disabled={loadingChallenge || submitting || !challenge?.challenge_token}
              >
                {submitting ? 'Memverifikasi…' : 'Verifikasi & Lanjutkan'}
              </button>
            </form>

            <p className="cg-footer-note">
              Verifikasi divalidasi langsung oleh server backend PETENG-DISHUB.
            </p>
          </>
        )}
      </div>
    </div>
  )
}

export default CaptchaGate

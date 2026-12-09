import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

const RECAPTCHA_SCRIPT_ID = 'google-recaptcha-v2-script'
const RECAPTCHA_SCRIPT_SRC = 'https://www.google.com/recaptcha/api.js?render=explicit'

let recaptchaLoadPromise = null

function loadRecaptchaApi() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google reCAPTCHA hanya tersedia di browser.'))
  }
  if (window.grecaptcha && typeof window.grecaptcha.render === 'function') {
    return Promise.resolve(window.grecaptcha)
  }
  if (recaptchaLoadPromise) {
    return recaptchaLoadPromise
  }

  recaptchaLoadPromise = new Promise((resolve, reject) => {
    const waitReady = () => {
      if (window.grecaptcha && typeof window.grecaptcha.ready === 'function') {
        window.grecaptcha.ready(() => resolve(window.grecaptcha))
      } else {
        recaptchaLoadPromise = null
        reject(new Error('Gagal menginisialisasi Google reCAPTCHA.'))
      }
    }

    const existing = document.getElementById(RECAPTCHA_SCRIPT_ID)
    if (existing) {
      if (window.grecaptcha && typeof window.grecaptcha.ready === 'function') {
        waitReady()
      } else {
        existing.addEventListener('load', waitReady, { once: true })
        existing.addEventListener('error', () => {
          recaptchaLoadPromise = null
          reject(new Error('Gagal memuat skrip Google reCAPTCHA. Periksa koneksi internet Anda.'))
        }, { once: true })
      }
      return
    }

    const script = document.createElement('script')
    script.id = RECAPTCHA_SCRIPT_ID
    script.src = RECAPTCHA_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = waitReady
    script.onerror = () => {
      recaptchaLoadPromise = null
      reject(new Error('Gagal memuat skrip Google reCAPTCHA. Periksa koneksi internet Anda.'))
    }
    document.head.appendChild(script)
  })

  return recaptchaLoadPromise
}

const RecaptchaWidget = forwardRef(function RecaptchaWidget(
  { siteKey, onVerify, onExpired, onError },
  ref,
) {
  const containerRef = useRef(null)
  const widgetIdRef = useRef(null)
  const callbacksRef = useRef({ onVerify, onExpired, onError })
  const [widgetReady, setWidgetReady] = useState(false)

  useEffect(() => {
    callbacksRef.current = { onVerify, onExpired, onError }
  }, [onVerify, onExpired, onError])

  useImperativeHandle(ref, () => ({
    reset() {
      if (
        widgetIdRef.current !== null
        && typeof window !== 'undefined'
        && window.grecaptcha
        && typeof window.grecaptcha.reset === 'function'
      ) {
        try {
          window.grecaptcha.reset(widgetIdRef.current)
        } catch {
          // Abaikan bila widget sudah di-unmount
        }
      }
    },
  }), [])

  useEffect(() => {
    let active = true
    const container = containerRef.current
    const trimmedKey = String(siteKey || '').trim()

    if (!trimmedKey) {
      callbacksRef.current.onError?.('Site Key Google reCAPTCHA (VITE_RECAPTCHA_SITE_KEY) belum dikonfigurasi.')
      return undefined
    }

    loadRecaptchaApi()
      .then((grecaptcha) => {
        if (!active || !container) return
        if (widgetIdRef.current !== null) return

        container.innerHTML = ''
        widgetIdRef.current = grecaptcha.render(container, {
          sitekey: trimmedKey,
          theme: 'light',
          callback: (token) => {
            callbacksRef.current.onVerify?.(token)
          },
          'expired-callback': () => {
            callbacksRef.current.onExpired?.()
          },
          'error-callback': () => {
            callbacksRef.current.onError?.('Terjadi kesalahan pada widget Google reCAPTCHA. Silakan muat ulang halaman.')
          },
        })
        setWidgetReady(true)
      })
      .catch((err) => {
        if (!active) return
        callbacksRef.current.onError?.(err?.message || 'Gagal memuat Google reCAPTCHA.')
      })

    return () => {
      active = false
      widgetIdRef.current = null
      if (container) {
        container.innerHTML = ''
      }
    }
  }, [siteKey])

  return (
    <div className="login-recaptcha-host">
      {!widgetReady && siteKey && (
        <div className="login-captcha-loading">Memuat Google reCAPTCHA…</div>
      )}
      <div ref={containerRef} />
    </div>
  )
})

export default RecaptchaWidget

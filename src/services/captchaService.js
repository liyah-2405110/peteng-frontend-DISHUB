import { API_URL } from './apiClient'

async function parseJson(res, fallback) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message || fallback)
  }
  return data
}

export async function verifyRecaptchaToken(recaptchaToken) {
  let res
  try {
    res = await fetch(`${API_URL}/api/captcha/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recaptcha_token: recaptchaToken,
      }),
    })
  } catch (err) {
    throw new Error(`Tidak dapat terhubung ke server backend (${API_URL}) untuk verifikasi CAPTCHA.`, { cause: err })
  }
  return parseJson(res, 'Verifikasi Google reCAPTCHA gagal')
}

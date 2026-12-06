import { API_URL } from './apiClient'

async function parseJson(res, fallback) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message || fallback)
  }
  return data
}

export async function fetchCaptchaChallenge() {
  let res
  try {
    res = await fetch(`${API_URL}/api/captcha/challenge`, {
      method: 'GET',
      cache: 'no-store',
    })
  } catch (err) {
    throw new Error(`Tidak dapat terhubung ke server backend (${API_URL}) untuk memuat CAPTCHA.`, { cause: err })
  }
  const json = await parseJson(res, 'Gagal memuat tantangan CAPTCHA')
  return json.data
}

export async function verifyCaptchaAnswer(challengeToken, answer) {
  let res
  try {
    res = await fetch(`${API_URL}/api/captcha/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challenge_token: challengeToken,
        answer,
      }),
    })
  } catch (err) {
    throw new Error(`Tidak dapat terhubung ke server backend (${API_URL}) untuk verifikasi CAPTCHA.`, { cause: err })
  }
  return parseJson(res, 'Verifikasi CAPTCHA gagal')
}

export async function checkCaptchaStatus(token) {
  if (!token) return false
  let res
  try {
    res = await fetch(`${API_URL}/api/captcha/status`, {
      method: 'GET',
      headers: {
        'X-Captcha-Token': token,
      },
      cache: 'no-store',
    })
  } catch (err) {
    throw new Error(`Tidak dapat terhubung ke server backend (${API_URL}) untuk memeriksa sesi CAPTCHA.`, { cause: err })
  }
  if (res.status === 401) {
    return false
  }
  const json = await parseJson(res, 'Gagal memeriksa status CAPTCHA')
  return Boolean(json.verified)
}

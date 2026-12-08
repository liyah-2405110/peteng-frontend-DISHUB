import { authFetch, API_URL } from './apiClient'
import { supabase, isSupabaseConfigured } from './supabaseClient'
import { clearAuth, getAuth, saveAuth } from '../utils/authStorage'
import { checkCaptchaStatus, verifyCaptchaAnswer } from './captchaService'
import { clearCaptchaToken, saveCaptchaToken } from '../utils/captchaStorage'

async function parseResponseOrError(res, fallbackMessage) {
  const text = await res.text().catch(() => '')
  let body = {}
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = {}
    }
  }
  if (!res.ok) {
    const detail = body?.message || (text ? `HTTP ${res.status}: ${text.trim()}` : `HTTP ${res.status}`)
    throw new Error(detail || fallbackMessage)
  }
  return body
}

export async function loginDinas(email, password, { challengeToken, captchaAnswer } = {}) {
  const trimmedAnswer = typeof captchaAnswer === 'string' ? captchaAnswer.trim() : ''
  if (!challengeToken || !trimmedAnswer) {
    const err = new Error('Harap masukkan kode CAPTCHA terlebih dahulu sebelum login.')
    err.isCaptchaError = true
    throw err
  }

  let captchaToken
  try {
    const captchaResult = await verifyCaptchaAnswer(challengeToken, trimmedAnswer)
    captchaToken = captchaResult?.captcha_token || ''
    if (!captchaToken) {
      throw new Error('Server tidak mengembalikan token verifikasi CAPTCHA.')
    }

    const captchaValid = await checkCaptchaStatus(captchaToken)
    if (!captchaValid) {
      clearCaptchaToken()
      throw new Error('Token CAPTCHA tidak valid atau sudah kedaluwarsa. Silakan muat ulang CAPTCHA.')
    }
    saveCaptchaToken(captchaToken)
  } catch (captchaErr) {
    clearCaptchaToken()
    captchaErr.isCaptchaError = true
    throw captchaErr
  }

  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Konfigurasi Supabase belum tersedia (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).')
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    if (error.message?.toLowerCase().includes('fetch')) {
      throw new Error('Tidak dapat terhubung ke layanan autentikasi Supabase.')
    }
    throw new Error('Login gagal. Periksa kembali email dan password Anda.')
  }

  const accessToken = data?.session?.access_token
  if (!accessToken) {
    throw new Error('Sesi autentikasi Supabase tidak menghasilkan access token.')
  }

  let res
  try {
    res = await fetch(`${API_URL}/api/dinas/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Captcha-Token': captchaToken,
        Accept: 'application/json',
      },
    })
  } catch (err) {
    throw new Error('Tidak dapat terhubung ke server backend. Pastikan server Go berjalan di ' + API_URL, { cause: err })
  }

  if (!res.ok) {
    await supabase.auth.signOut().catch(() => {})
  }

  const body = await parseResponseOrError(res, 'Akun tidak terdaftar sebagai petugas Dinas Perhubungan.')
  const rawUser = body.user ?? body.data ?? null
  const user = rawUser
    ? {
        ...rawUser,
        nomor_telepon: rawUser.nomor_telepon ?? '',
        role: rawUser.role || 'dishub',
      }
    : null

  return { token: accessToken, user }
}

export async function getDinasProfile() {
  const res = await authFetch('/api/dinas/me')
  const body = await parseResponseOrError(res, 'Gagal mengambil profil dinas')
  const profile = body.user ?? body.data ?? body

  const merged = {
    ...profile,
    nomor_telepon: profile?.nomor_telepon ?? '',
    role: profile?.role || 'dishub',
  }

  const currentAuth = getAuth()
  if (currentAuth) {
    saveAuth({ token: currentAuth.token, user: merged })
  }

  return merged
}

export async function updateDinasProfile({ nama_dinas_perhubungan, nomor_telepon }) {
  const cleanPhone = typeof nomor_telepon === 'string' ? nomor_telepon.trim() : ''
  const res = await authFetch('/api/dinas/me', {
    method: 'PATCH',
    body: JSON.stringify({
      nama_dinas_perhubungan,
      nomor_telepon: cleanPhone,
    }),
  })
  const body = await parseResponseOrError(res, 'Gagal menyimpan perubahan profil')

  const updatedUser = body.user ?? body.data ?? null
  if (!updatedUser) {
    throw new Error('Respons backend tidak menyertakan data profil terbaru')
  }

  const merged = {
    ...updatedUser,
    nomor_telepon: updatedUser.nomor_telepon ?? '',
    role: updatedUser.role || 'dishub',
  }

  const currentAuth = getAuth()
  if (currentAuth) {
    saveAuth({ token: currentAuth.token, user: merged })
  }

  return merged
}

export async function logoutDinas() {
  clearAuth()
  clearCaptchaToken()
  if (supabase) {
    await supabase.auth.signOut().catch(() => {})
  }
}

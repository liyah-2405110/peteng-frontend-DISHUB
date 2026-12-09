import { authFetch, API_URL } from './apiClient'
import { supabase, isSupabaseConfigured } from './supabaseClient'
import {
  clearAuth,
  getAuth,
  getPortalCaptchaToken,
  hasValidAuth,
  isJwtExpired,
  saveAuth,
} from '../utils/authStorage'
import { verifyRecaptchaToken } from './captchaService'
import { clearCaptchaToken, getCaptchaToken, saveCaptchaToken } from '../utils/captchaStorage'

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

export async function loginDinas(email, password, { recaptchaToken } = {}) {
  const cleanRecaptcha = typeof recaptchaToken === 'string' ? recaptchaToken.trim() : ''
  if (!cleanRecaptcha) {
    const err = new Error('Harap selesaikan verifikasi Google reCAPTCHA terlebih dahulu sebelum login.')
    err.isCaptchaError = true
    throw err
  }

  let preCaptchaToken
  try {
    const captchaResult = await verifyRecaptchaToken(cleanRecaptcha)
    preCaptchaToken = captchaResult?.captcha_token || ''
    if (!preCaptchaToken) {
      throw new Error('Server tidak mengembalikan token verifikasi CAPTCHA.')
    }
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
    res = await fetch(`${API_URL}/api/dinas/session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Captcha-Token': preCaptchaToken,
        Accept: 'application/json',
      },
    })
  } catch (err) {
    await supabase.auth.signOut().catch(() => {})
    throw new Error('Tidak dapat terhubung ke server backend. Pastikan server Go berjalan di ' + API_URL, { cause: err })
  }

  if (!res.ok) {
    await supabase.auth.signOut().catch(() => {})
  }

  const body = await parseResponseOrError(res, 'Akun tidak terdaftar sebagai petugas Dinas Perhubungan.')
  const portalCaptchaToken = body.portal_captcha_token || ''
  if (!portalCaptchaToken) {
    await supabase.auth.signOut().catch(() => {})
    throw new Error('Server tidak menerbitkan token sesi portal yang terverifikasi.')
  }
  saveCaptchaToken(portalCaptchaToken)

  const rawUser = body.user ?? body.data ?? null
  const user = rawUser
    ? {
        ...rawUser,
        nomor_telepon: rawUser.nomor_telepon ?? '',
        role: rawUser.role || 'dishub',
      }
    : null

  return { token: accessToken, portalCaptchaToken, user }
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
    saveAuth({
      token: currentAuth.token,
      portalCaptchaToken: currentAuth.portalCaptchaToken ?? null,
      user: merged,
    })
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
    saveAuth({
      token: currentAuth.token,
      portalCaptchaToken: currentAuth.portalCaptchaToken ?? null,
      user: merged,
    })
  }

  return merged
}

export async function verifyPortalSession() {
  if (!hasValidAuth()) {
    clearAuth()
    clearCaptchaToken()
    return { valid: false, reason: 'Sesi portal tidak ditemukan atau telah berakhir.' }
  }

  const currentAuth = getAuth()
  let accessToken = currentAuth?.token || ''
  const portalCaptchaToken = getPortalCaptchaToken() || getCaptchaToken() || ''

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.auth.getSession()
      const sessionToken = data?.session?.access_token
      if (error || !sessionToken) {
        clearAuth()
        clearCaptchaToken()
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
        return { valid: false, reason: 'Sesi Supabase sudah tidak aktif. Silakan login kembali.' }
      }
      if (sessionToken !== accessToken) {
        accessToken = sessionToken
        saveAuth({
          token: sessionToken,
          portalCaptchaToken,
          user: currentAuth.user,
        })
      }
    } catch {
      clearAuth()
      clearCaptchaToken()
      return { valid: false, reason: 'Gagal memverifikasi sesi Supabase aktif.' }
    }
  }

  if (!accessToken || !portalCaptchaToken) {
    clearAuth()
    clearCaptchaToken()
    return { valid: false, reason: 'Token sesi portal tidak lengkap.' }
  }

  let res
  try {
    res = await fetch(`${API_URL}/api/dinas/me`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Captcha-Token': portalCaptchaToken,
        Accept: 'application/json',
      },
    })
  } catch {
    clearAuth()
    clearCaptchaToken()
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    }
    return { valid: false, reason: `Tidak dapat memverifikasi sesi ke server backend (${API_URL}).` }
  }

  if (!res.ok) {
    clearAuth()
    clearCaptchaToken()
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    }
    return { valid: false, reason: 'Sesi portal sudah dicabut atau kedaluwarsa. Silakan login kembali.' }
  }

  return { valid: true }
}

export async function logoutDinas() {
  const currentAuth = getAuth()
  let accessToken = currentAuth?.token || ''
  const portalCaptchaToken = currentAuth?.portalCaptchaToken || getCaptchaToken() || ''

  const errors = []

  if (supabase) {
    const { data } = await supabase.auth.getSession().catch(() => ({ data: null }))
    if (data?.session?.access_token) {
      accessToken = data.session.access_token
    }

    if (!accessToken || isJwtExpired(accessToken, 30)) {
      try {
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession()
        if (!refreshError && refreshed?.session?.access_token) {
          accessToken = refreshed.session.access_token
        }
      } catch {
        // Biarkan pengecekan accessToken dan panggilan logout backend menangani kegagalannya.
      }
    }
  }

  if (portalCaptchaToken) {
    if (!accessToken) {
      errors.push('Token autentikasi tidak ditemukan untuk mencabut token portal di server.')
    } else {
      try {
        const res = await fetch(`${API_URL}/api/dinas/logout`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-Captcha-Token': portalCaptchaToken,
          },
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          errors.push(body?.message || `Pencabutan sesi server gagal (HTTP ${res.status}).`)
        }
      } catch (err) {
        errors.push(`Gagal menghubungi server saat mencabut token portal (${err?.message || 'jaringan terputus'}).`)
      }
    }
  }

  clearAuth({ broadcast: true })
  clearCaptchaToken()

  if (supabase) {
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) {
        errors.push(`Gagal membersihkan sesi Supabase lokal (${error.message}).`)
      }
    } catch (err) {
      errors.push(`Gagal membersihkan sesi Supabase lokal (${err?.message || 'jaringan terputus'}).`)
    }
  }

  if (errors.length > 0) {
    const logoutError = new Error(errors.join(' '))
    logoutError.partialLogout = true
    throw logoutError
  }
}

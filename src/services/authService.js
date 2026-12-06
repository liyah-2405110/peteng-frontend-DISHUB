import { authFetch, API_URL } from './apiClient'
import { supabase, isSupabaseConfigured } from './supabaseClient'
import { clearAuth } from '../utils/authStorage'

export async function loginDinas(email, password) {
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
        Accept: 'application/json',
      },
    })
  } catch (err) {
    throw new Error('Tidak dapat terhubung ke server backend. Pastikan server Go berjalan di ' + API_URL, { cause: err })
  }

  const body = await res.json().catch(() => ({}))

  if (!res.ok) {
    await supabase.auth.signOut().catch(() => {})
    throw new Error(body.message || 'Akun tidak terdaftar sebagai petugas Dinas Perhubungan.')
  }

  const rawUser = body.user ?? body.data ?? null
  const user = rawUser
    ? {
        ...rawUser,
        role: rawUser.role || 'dishub',
      }
    : null

  return { token: accessToken, user }
}

export async function getDinasProfile() {
  const res = await authFetch('/api/dinas/me')
  if (!res.ok) {
    throw new Error('Gagal mengambil profil dinas')
  }
  const body = await res.json().catch(() => ({}))
  return body.user ?? body.data ?? body
}

export async function logoutDinas() {
  clearAuth()
  if (supabase) {
    await supabase.auth.signOut().catch(() => {})
  }
}

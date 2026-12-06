import { getToken, getAuth, saveAuth, clearAuth } from '../utils/authStorage'
import { supabase } from './supabaseClient'

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export async function authFetch(path, options = {}) {
  let token = getToken()
  if (supabase) {
    const { data } = await supabase.auth.getSession().catch(() => ({ data: null }))
    const sessionToken = data?.session?.access_token
    if (sessionToken && sessionToken !== token) {
      token = sessionToken
      const currentAuth = getAuth()
      if (currentAuth) {
        saveAuth({ token: sessionToken, user: currentAuth.user })
      }
    }
  }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    })
  } catch (netErr) {
    throw new Error(`Tidak dapat terhubung ke server backend (${API_URL}). Pastikan backend aktif.`, { cause: netErr })
  }

  if (res.status === 401) {
    clearAuth()
    if (supabase) {
      supabase.auth.signOut().catch(() => { })
    }
    if (window.location.pathname !== '/login') {
      window.location.href = '/login'
    }
    throw new Error('Sesi berakhir atau tidak memiliki izin, silakan login kembali.')
  }

  return res
}

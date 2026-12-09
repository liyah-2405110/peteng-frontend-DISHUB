import { getToken, getPortalCaptchaToken, getAuth, saveAuth, clearAuth } from '../utils/authStorage'
import { clearCaptchaToken } from '../utils/captchaStorage'
import { supabase } from './supabaseClient'

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export async function authFetch(path, options = {}) {
  let token = getToken()
  const portalCaptchaToken = getPortalCaptchaToken()
  if (supabase) {
    const { data } = await supabase.auth.getSession().catch(() => ({ data: null }))
    const sessionToken = data?.session?.access_token
    if (sessionToken && sessionToken !== token) {
      token = sessionToken
      const currentAuth = getAuth()
      if (currentAuth) {
        saveAuth({
          token: sessionToken,
          portalCaptchaToken: currentAuth.portalCaptchaToken ?? null,
          user: currentAuth.user,
        })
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
  if (portalCaptchaToken && !headers['X-Captcha-Token']) {
    headers['X-Captcha-Token'] = portalCaptchaToken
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
    clearCaptchaToken()
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    }
    if (window.location.pathname !== '/login') {
      window.location.replace('/login')
    }
    throw new Error('Sesi berakhir atau tidak memiliki izin, silakan login kembali.')
  }

  return res
}

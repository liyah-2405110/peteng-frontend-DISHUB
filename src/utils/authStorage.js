const KEY = 'dinas_auth'

export function saveAuth({ token = null, user }) {
  localStorage.setItem(KEY, JSON.stringify({ token, user }))
  window.dispatchEvent(new Event('peteng:auth-updated'))
}

export function getAuth() {
  try {
    return JSON.parse(localStorage.getItem(KEY))
  } catch {
    return null
  }
}

export function getToken() {
  return getAuth()?.token ?? null
}

export function hasValidAuth() {
  const auth = getAuth()
  if (!auth?.token || !auth?.user) return false
  const role = auth.user.role || 'dishub'
  return role === 'dishub'
}

export function clearAuth() {
  localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('peteng:auth-updated'))
}
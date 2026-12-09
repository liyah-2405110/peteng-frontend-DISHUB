const KEY = 'dinas_auth'
const CAPTCHA_KEY = 'peteng_captcha_token'
const LOGOUT_CHANNEL = 'peteng_dishub_auth'
const LOGOUT_SIGNAL_KEY = 'peteng_dishub_logout_at'

function getSessionStore() {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage || null
  } catch {
    return null
  }
}

function getLocalStore() {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage || null
  } catch {
    return null
  }
}

export function clearLegacyLocalAuth() {
  const local = getLocalStore()
  if (!local) return
  try {
    local.removeItem(KEY)
    local.removeItem(CAPTCHA_KEY)
    const keysToRemove = []
    for (let i = 0; i < local.length; i += 1) {
      const k = local.key(i)
      if (k && k.startsWith('sb-') && k.includes('-auth-token')) {
        keysToRemove.push(k)
      }
    }
    keysToRemove.forEach((k) => local.removeItem(k))
  } catch {
    // Ignore storage access errors
  }
}

function decodeBase64UrlJson(segment) {
  if (!segment || typeof segment !== 'string') return null
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/')
    const pad = normalized.length % 4
    const padded = pad ? normalized + '='.repeat(4 - pad) : normalized
    const decoded = atob(padded)
    return JSON.parse(decoded)
  } catch {
    return null
  }
}

export function isJwtExpired(token, skewSeconds = 0) {
  if (!token || typeof token !== 'string') return true
  const parts = token.split('.')
  if (parts.length !== 3) return true
  const payload = decodeBase64UrlJson(parts[1])
  if (!payload || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return true
  }
  const nowSeconds = Math.floor(Date.now() / 1000)
  return nowSeconds >= payload.exp - skewSeconds
}

export function isPortalTokenExpired(portalToken, skewSeconds = 0) {
  if (!portalToken || typeof portalToken !== 'string') return true
  const parts = portalToken.trim().split('.')
  if (parts.length !== 5 || parts[0] !== 'portal') return true
  const expUnix = Number(parts[3])
  if (!Number.isFinite(expUnix) || expUnix <= 0) {
    return true
  }
  const nowSeconds = Math.floor(Date.now() / 1000)
  return nowSeconds >= expUnix - skewSeconds
}

export function broadcastLogout() {
  const timestamp = String(Date.now())
  if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
    try {
      const channel = new window.BroadcastChannel(LOGOUT_CHANNEL)
      channel.postMessage({ type: 'LOGOUT', at: timestamp })
      channel.close()
    } catch {
      // Fall back to localStorage signal below
    }
  }
  const local = getLocalStore()
  if (local) {
    try {
      local.setItem(LOGOUT_SIGNAL_KEY, timestamp)
    } catch {
      // Ignore storage write errors
    }
  }
}

export function subscribeLogoutBroadcast(onLogout) {
  if (typeof window === 'undefined' || typeof onLogout !== 'function') {
    return () => {}
  }

  let channel = null
  if (typeof window.BroadcastChannel === 'function') {
    try {
      channel = new window.BroadcastChannel(LOGOUT_CHANNEL)
      channel.onmessage = (event) => {
        if (event?.data?.type === 'LOGOUT') {
          onLogout()
        }
      }
    } catch {
      channel = null
    }
  }

  const handleStorage = (event) => {
    if (event.key === LOGOUT_SIGNAL_KEY && event.newValue) {
      onLogout()
    }
  }

  window.addEventListener('storage', handleStorage)

  return () => {
    window.removeEventListener('storage', handleStorage)
    if (channel) {
      try {
        channel.close()
      } catch {
        // Ignore close errors
      }
    }
  }
}

export function saveAuth({ token = null, portalCaptchaToken = null, user }) {
  clearLegacyLocalAuth()
  const session = getSessionStore()
  if (session) {
    session.setItem(KEY, JSON.stringify({ token, portalCaptchaToken, user }))
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('peteng:auth-updated'))
  }
}

export function getAuth() {
  clearLegacyLocalAuth()
  const session = getSessionStore()
  if (!session) return null
  const raw = session.getItem(KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    clearAuth()
    return null
  }
}

export function getToken() {
  return getAuth()?.token ?? null
}

export function getPortalCaptchaToken() {
  return getAuth()?.portalCaptchaToken ?? null
}

export function hasValidAuth() {
  const auth = getAuth()
  if (!auth?.token || !auth?.portalCaptchaToken || !auth?.user) return false
  const role = auth.user.role || 'dishub'
  if (role !== 'dishub') return false
  if (isJwtExpired(auth.token) || isPortalTokenExpired(auth.portalCaptchaToken)) {
    return false
  }
  return true
}

export function clearAuth({ broadcast = false } = {}) {
  const session = getSessionStore()
  if (session) {
    try {
      session.removeItem(KEY)
    } catch {
      // Ignore storage removal errors
    }
  }
  clearLegacyLocalAuth()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('peteng:auth-updated'))
  }
  if (broadcast) {
    broadcastLogout()
  }
}

const CAPTCHA_KEY = 'peteng_captcha_token'

export function saveCaptchaToken(token) {
  if (!token) return
  sessionStorage.setItem(CAPTCHA_KEY, token)
}

export function getCaptchaToken() {
  return sessionStorage.getItem(CAPTCHA_KEY) || ''
}

export function clearCaptchaToken() {
  sessionStorage.removeItem(CAPTCHA_KEY)
}

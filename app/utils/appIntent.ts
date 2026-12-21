export const APP_PACKAGE = 'com.virex.cbt' // 'com.virex.cbt.debug' when testing the debug build
export const APP_HOST = 'www.app.examtips.abanise.com'

// Only allow in-site paths (stops open redirects)
export function safeNext(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/'
}

export function buildAppIntentUrl(path: string) {
  // if the app isn't installed, Chrome stays on the download page
  const fallback = encodeURIComponent(`https://${APP_HOST}/download`)
  return (
    `intent://${APP_HOST}${path}` +
    `#Intent;scheme=https;package=${APP_PACKAGE};` +
    `S.browser_fallback_url=${fallback};end`
  )
}
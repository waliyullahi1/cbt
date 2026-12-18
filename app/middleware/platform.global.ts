// Pages that stay open on every device (add your admin area here)
const EXEMPT = ['/download']

// Set to true to let the installed PWA keep working on Android
const ALLOW_INSTALLED_PWA = false

export default defineNuxtRouteMiddleware((to) => {
  if (!import.meta.client) return

  // Skip on localhost. Add ?forceDownload=1 to a link to test it there.
  // if (import.meta.dev && !to.query.forceDownload) return

  if (EXEMPT.some(p => to.path === p || to.path.startsWith(p + '/'))) return

  // The Tauri app (Android and desktop)
  if ('__TAURI_INTERNALS__' in window) return

  const ua = navigator.userAgent

  // Search engines and link previews
  if (/bot|crawl|spider|googlebot|bingbot|facebookexternalhit|whatsapp|telegram/i.test(ua)) return

  // iPhone and iPad keep the website and dashboard
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  if (isIOS) return

  const installedPwa =
    window.matchMedia('(display-mode: standalone)').matches
  if (ALLOW_INSTALLED_PWA && installedPwa) return

  // Android browsers and laptops go to the download page
  return navigateTo({ path: '/download', query: { next: to.fullPath } })
})
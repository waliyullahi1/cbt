
// Routes that are exempt from the automatic redirect.
const EXEMPT = ['/download']

// Allow installed PWAs to continue using the website.
// true = Allow installed PWAs.
// false = Redirect installed PWAs to the download page.
const ALLOW_INSTALLED_PWA = false

// Global Nuxt route middleware.
export default defineNuxtRouteMiddleware((to) => {

  // Only run this middleware in the browser.
  //if (!import.meta.client) return

  // Skip redirects during local development.
  // Add ?forceDownload=1 to test the redirect locally.
  //if (import.meta.dev && !to.query.forceDownload) return

  // Allow exempt routes without redirecting.
  //if (EXEMPT.some(p => to.path === p || to.path.startsWith(p + '/'))) return

  // Allow the Tauri Android and desktop applications.
  //if ('__TAURI_INTERNALS__' in window) return

  // Get the browser's User-Agent.
  //const ua = navigator.userAgent

  // Allow search engines and social media link preview crawlers.
  //if (/bot|crawl|spider|googlebot|bingbot|facebookexternalhit|whatsapp|telegram/i.test(ua)) return

  // Detect iPhones, iPads and iPods.
  // Also detect iPads reporting themselves as desktop Macs.
  //const isIOS =
    ///iPhone|iPad|iPod/i.test(ua) ||
  //  (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)

  // Allow iOS users to access the website.
  //if (isIOS) return

  // Detect installed PWAs.
  //const installedPwa =
    //window.matchMedia('(display-mode: standalone)').matches

  // Allow installed PWAs only if the setting is enabled.
  //if (ALLOW_INSTALLED_PWA && installedPwa) return

  // Redirect Android browsers, Windows, Linux and other devices
  // to the download page.
  //return navigateTo({
    //path: '/download',
    //query: {
      //next: to.fullPath
    //}
  //})
})


// Routes that are exempt from the automatic redirect.
// These pages can be accessed normally on every device.
// Example: /download will never redirect to itself.
//const EXEMPT = ['/download']

// Controls whether an already-installed PWA is allowed to continue
// using the website instead of being redirected to the download page.
//
// false = Installed PWAs will also be redirected to /download.
// true  = Installed PWAs can continue using the website on Android.
//const ALLOW_INSTALLED_PWA = false

// Nuxt route middleware runs whenever a user navigates to a route.
//export default defineNuxtRouteMiddleware((to) => {

  // Run this middleware only in the browser.
  // Do not execute it during server-side rendering.
  //if (!import.meta.client) return

  // Skip automatic redirects during local development.
  // You can add ?forceDownload=1 to a URL to test the redirect locally.
  //
  // Example: http://localhost:3000/home?forceDownload=1
  //if (import.meta.dev && !to.query.forceDownload) return

  // Check whether the requested page is in the EXEMPT list.
  // Exempt pages remain accessible without being redirected.
  //
  // Example: /download and /download/apk
  //if (EXEMPT.some(p => to.path === p || to.path.startsWith(p + '/'))) return

  // Detect whether the website is running inside a Tauri application.
  // This allows the native Android and desktop applications
  // to access the website without being redirected.
  //if ('__TAURI_INTERNALS__' in window) return

  // Get the browser's User-Agent information.
  // This helps identify the device, browser and automated crawlers.
  //const ua = navigator.userAgent

  // Allow search engines, social media crawlers and link preview bots.
  // This ensures Google indexing and WhatsApp/Facebook link previews
  // can access the actual website instead of the download page.
  //if (/bot|crawl|spider|googlebot|bingbot|facebookexternalhit|whatsapp|telegram/i.test(ua)) return

  // Detect Apple mobile devices.
  // iPhones, iPads and iPods should continue using the website.
  //
  // The Macintosh + maxTouchPoints condition also detects
  // iPads that report themselves as desktop Macs.
  //const isIOS =
   // /iPhone|iPad|iPod/i.test(ua) ||
    //(/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)

  // Do not redirect iOS users.
  //if (isIOS) return

  // Detect whether the website is installed as a PWA.
  // A standalone display mode usually indicates an installed PWA
  // running outside the normal browser interface.
  //const installedPwa =
    //window.matchMedia('(display-mode: standalone)').matches

  // If installed PWAs are allowed, let them continue using the website.
  // Otherwise, they will be redirected like ordinary Android browsers.
  //if (ALLOW_INSTALLED_PWA && installedPwa) return

  // Redirect all remaining users to the download page.
  //
  // This includes:
  // - Android users browsing with Chrome or other browsers.
  // - Windows and Linux desktop browsers.
  // - Installed PWAs when ALLOW_INSTALLED_PWA is false.
  //
  // The original destination is saved in the "next" query parameter
  // so the download page can remember which page the user wanted.
  //
  // Example:
  // /dashboard becomes /download?next=/dashboard
  //return navigateTo({
    //path: '/download',
    //query: {
      //next: to.fullPath
    //}
  //})
//})

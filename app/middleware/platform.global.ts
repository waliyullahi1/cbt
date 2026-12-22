// Routes that should never trigger automatic redirects.
const EXEMPT = ["/download"];

// false = Redirect installed PWAs to the download page.
// true = Allow installed PWAs to continue using the website.
const ALLOW_INSTALLED_PWA = false;

export default defineNuxtRouteMiddleware((to) => {
    // Only run in the browser.
    // if (!import.meta.client) return;

    // Skip redirects during local development.
    // Use ?forceDownload=1 to test locally.
    // if (import.meta.dev && !to.query.forceDownload) return;

    // Never redirect the download page or its subroutes.
    // if (
    //     EXEMPT.some(
    //         (path) => to.path === path || to.path.startsWith(path + "/")
    //     )
    // ) {
    //     return;
    // }

    // Allow Tauri Android and desktop applications.
    if ("__TAURI_INTERNALS__" in window) return;

    const ua = navigator.userAgent;

    // Allow search engines and social media preview crawlers.
    // if (
    //     /bot|crawl|spider|googlebot|bingbot|facebookexternalhit|whatsapp|telegram/i.test(
    //         ua
    //     )
    // ) {
    //     return;
    // }

    // Detect iOS devices, including iPads reporting as desktop Macs.
    // const isIOS =
    //     /iPhone|iPad|iPod/i.test(ua) ||
    //     (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);

    // // Allow iPhone and iPad users to access the website.
    // if (isIOS) return;

    // // Detect installed PWAs.
    // const installedPwa = window.matchMedia(
    //     "(display-mode: standalone)"
    // ).matches;

    // // Allow installed PWAs if configured.
    // if (ALLOW_INSTALLED_PWA && installedPwa) return;

    // Redirect Android browsers, Windows, Linux and other devices.
    // return navigateTo(
    //     {
    //         path: "/download",
    //         query: {
    //             next: to.fullPath,
    //         },
    //     },
    //     {
    //         replace: true,
    //     }
    // );
});
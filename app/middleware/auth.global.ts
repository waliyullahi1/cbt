// Routes that should never trigger redirects (platform or login).
const EXEMPT = ["/download"];

// false = Redirect installed PWAs to the download page.
// true = Allow installed PWAs to continue using the website.
const ALLOW_INSTALLED_PWA = false;

// Should this visitor be sent to the download page?
function needsDownloadPage(forceDownload: boolean) {
    // Only run in the browser.
    if (!import.meta.client) return false;

    // Skip during local development. Test with ?forceDownload=1
    if (import.meta.dev && !forceDownload) return false;

    // Allow Tauri Android and desktop applications.
    if ("__TAURI_INTERNALS__" in window) return false;

    const ua = navigator.userAgent;

    // Allow search engines and social media preview crawlers.
    if (
        /bot|crawl|spider|googlebot|bingbot|facebookexternalhit|whatsapp|telegram/i.test(
            ua
        )
    ) {
        return false;
    }

    // Allow iPhone and iPad users, including iPads reporting as Macs.
    const isIOS =
        /iPhone|iPad|iPod/i.test(ua) ||
        (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    if (isIOS) return false;

    // Allow installed PWAs if configured.
    const installedPwa = window.matchMedia(
        "(display-mode: standalone)"
    ).matches;
    if (ALLOW_INSTALLED_PWA && installedPwa) return false;

    return true;
}

export default defineNuxtRouteMiddleware((to) => {
    // Never redirect the download page or its subroutes.
    if (
        EXEMPT.some(
            (path) => to.path === path || to.path.startsWith(path + "/")
        )
    ) {
        return;
    }

    // 1. Platform check
    if (needsDownloadPage(Boolean(to.query.forceDownload))) {
        // Android: try to open the installed app straight away.
        if (/Android/i.test(navigator.userAgent)) {
            const path = to.fullPath.split("#")[0];
            const fallback = encodeURIComponent(
                `${window.location.origin}/download?next=${encodeURIComponent(to.fullPath)}`
            );

            window.location.href =
                `intent://${window.location.host}${path}#Intent;scheme=https;` +
                `package=com.virex.cbt;S.browser_fallback_url=${fallback};end`;
        }

        return navigateTo(
            { path: "/download", query: { next: to.fullPath } },
            { replace: true }
        );
    }

    // 2. Login check
    const auth = useExamTipsAuth();

    // Not logged in: allow only /activate
    if (!auth.isLoggedIn.value && to.path !== "/activate") {
        return navigateTo("/activate", { replace: true });
    }
});
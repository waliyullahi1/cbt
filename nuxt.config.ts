import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;
const isTauriBuild = Boolean(process.env.TAURI_ENV_PLATFORM);
const apiUrl = process.env.NUXT_PUBLIC_API_URL || "https://www.api.examtips.abanise.com";

console.log("API URL:", apiUrl);
console.log("Firebase project:", process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID);

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",

  devtools: { enabled: false },

  modules: ["@nuxt/icon", "@vite-pwa/nuxt", "@nuxt/fonts", "@nuxt/ui"],

  ssr: false,

  // Static output: there is no server in production, so the Android
  // assetlinks.json lives in public/.well-known/ (not in a server handler)
  nitro: { preset: "static" },

  css: ["~/assets/css/main.css", "katex/dist/katex.min.css"],

  // PWA
  pwa: {
    registerType: "autoUpdate",

    // The Tauri app ships its own files, so remove any old service worker there
    selfDestroying: isTauriBuild,

    client: { periodicSyncForUpdates: 3600 },

    devOptions: { enabled: false },

    manifest: {
      id: "/",
      name: "ExamTips",
      short_name: "ExamTips",
      description: "Prepare for JAMB, WAEC and NECO examinations.",

      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait",

      // Reuse the open app window when a link or notification opens it
      launch_handler: { client_mode: "navigate-existing" },

      // Lets the website detect that the PWA is installed
      related_applications: [
        {
          platform: "webapp",
          url: "https://www.app.examtips.abanise.com/manifest.webmanifest",
        },
      ],

      background_color: "#ffffff",
      theme_color: "#1F319D",

      icons: [
        { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },

    workbox: {
      // 1) "db" removed: databases are no longer precached by the service worker
      globPatterns: [
        "**/*.{html,js,css,wasm,json,ico,png,svg,jpg,jpeg,webp,avif,woff,woff2,ttf,webmanifest}",
      ],

      // 2) never precache anything in /db/ (add more files there any time, no config change)
      //    and never precache the Android app-links file
      globIgnores: ["**/db/**", "**/.well-known/**"],

      maximumFileSizeToCacheInBytes: 50 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      skipWaiting: true,
      clientsClaim: true,
      navigateFallback: "/200.html",

      // Never answer /.well-known/* (assetlinks.json) with the app's HTML page
      navigateFallbackDenylist: [/^\/\.well-known\//],

      runtimeCaching: [
        // 3) the version file is always fetched from the network
        {
          urlPattern: ({ url }) =>
            url.origin === self.location.origin &&
            url.pathname === "/db/db-version.json",
          handler: "NetworkOnly",
        },

        // 4) the old CacheFirst route for /db/*.db is deleted;
        //    useDbUpdater (below) stores the databases in IndexedDB instead

        {
          urlPattern: ({ request }) => request.mode === "navigate",
          handler: "NetworkFirst",
          options: {
            cacheName: "examtips-pages-v2",
            networkTimeoutSeconds: 5,
          },
        },
        {
          urlPattern: ({ request }) => request.destination === "image",
          handler: "StaleWhileRevalidate",
          options: {
            cacheName: "examtips-images-v2",
            expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
            cacheableResponse: { statuses: [0, 200] },
          },
        },
        {
          urlPattern: ({ request }) => request.destination === "font",
          handler: "CacheFirst",
          options: {
            cacheName: "examtips-fonts",
            expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 365 },
            cacheableResponse: { statuses: [0, 200] },
          },
        },
      ],
    },
  },

  app: {
    // Tauri uses relative paths, the hosted website uses root paths
    baseURL: isTauriBuild ? "./" : "/",

    pageTransition: { name: "page-sheet", mode: "out-in" },

    head: {
      title: "ExamTips",
      titleTemplate: "%s | ExamTips",
      htmlAttrs: { lang: "en" },
      meta: [
        { charset: "utf-8" },
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
        },
        { name: "theme-color", content: "#1F319D" },
        {
          name: "description",
          content:
            "Prepares for JAMB and WAEC with ExamTips. Practise past questions, take CBT mock exams, and study exam-focused lessons.",
        },
      ],
      link: [
        { rel: "icon", type: "image/png", href: "/image/pwa-192x192.png" },
        { rel: "apple-touch-icon", href: "/image/pwa-512x512.png" },
        { rel: "manifest", href: "/manifest.webmanifest" },
      ],
    },
  },

  devServer: { host: "0.0.0.0", port: 3000 },

  vite: {
    plugins: [tailwindcss()],
    clearScreen: false,
    envPrefix: ["VITE_", "TAURI_"],

    server: {
      host: "0.0.0.0",
      strictPort: true,
      watch: { usePolling: true, interval: 500 },
      hmr: host ? { protocol: "ws", host, clientPort: 3000 } : undefined,
    },

    optimizeDeps: {
      entries: ["**/*.vue"],
      include: [
        "dompurify",
        "sql.js",
        "@meforma/vue-toaster",
        "@tauri-apps/api/core",
        "@tauri-apps/api/window",
        "@tauri-apps/api/app",
        "@tauri-apps/api/path",
        "@tauri-apps/plugin-store",
        "@tauri-apps/plugin-fs",
        "@tauri-apps/plugin-http",
        "tauri-plugin-keyring-store-api",
        "highlight.js/lib/common",
        "katex",
        "katex/contrib/mhchem",
      ],
    },
  },

  icon: {
    provider: "none",
    clientBundle: {
      scan: true,
      includeCustomCollections: true,
      icons: ["logos:google-icon"],
    },
  },

  site: {
    url: "https://www.app.examtips.abanise.com",
    name: "ExamTips",
  },

  runtimeConfig: {
    mapboxSecret: process.env.MAPBOX_SECRET || "",
    geminiApiKey: process.env.GEMINI_API_KEY || "",

    public: {
      projectName: "ExamTips",
      apiUrl,

      // Web push public key (same as the backend's VAPID_PUBLIC_KEY)
      vapidPublicKey: process.env.NUXT_PUBLIC_VAPID_PUBLIC_KEY || "",

      firebaseApiKey: process.env.NUXT_PUBLIC_FIREBASE_API_KEY || "",
      firebaseAuthDomain: process.env.NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
      firebaseProjectId: process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID || "",
      firebaseStorageBucket: process.env.NUXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
      firebaseMessagingSenderId: process.env.NUXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
      firebaseAppId: process.env.NUXT_PUBLIC_FIREBASE_APP_ID || "",
      firebaseVapidKey: process.env.NUXT_PUBLIC_FIREBASE_VAPID_KEY || "",
    },
  },

  ignore: ["**/src-tauri/**"],
});
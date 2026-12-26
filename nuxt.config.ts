
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;
const isTauriBuild = Boolean(process.env.TAURI_ENV_PLATFORM);
const UI_VERSION = "1.0.1";
const apiUrl =
  process.env.NUXT_PUBLIC_API_URL ||
  "https://www.api.examtips.abanise.com";

console.log("API URL:", apiUrl);
console.log("Firebase project:", process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID);

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",

  devtools: {
    enabled: false,
  },

  modules: [
    "@nuxt/icon",
    "@vite-pwa/nuxt",
    "@nuxt/fonts",
    "@nuxt/ui",
  ],

  ssr: false,

  // Static output
  nitro: {
    preset: "static",
  },

  css: [
    "~/assets/css/main.css",
    "katex/dist/katex.min.css",
  ],

  // ==========================================
  // PWA CONFIGURATION
  // ==========================================

  pwa: {
    registerType: "autoUpdate",

    // Tauri ships its own application files.
    // Avoid running the website's service worker inside Tauri.
    selfDestroying: isTauriBuild,

    client: {
      periodicSyncForUpdates: 3600,
    },

    devOptions: {
      enabled: false,
    },

    manifest: {
      id: "/",

      name: "ExamTips",
      short_name: "ExamTips",

      description:
        "Prepare for JAMB, WAEC and NECO examinations.",

      start_url: "/",
      scope: "/",

      display: "standalone",
      orientation: "portrait",

      // Reuse an existing PWA window when opening links.
      launch_handler: {
        client_mode: "navigate-existing",
      },

      // Applications associated with ExamTips.
      // Keep the release package in production.
      related_applications: [
        {
          platform: "webapp",
          url: "https://www.app.examtips.abanise.com/manifest.webmanifest",
        },
        {
          platform: "play",
          id: "com.virex.cbt",
        },
      ],

      // Allow the browser to offer the related app
      // without forcing users away from the PWA.
      prefer_related_applications: false,

      background_color: "#ffffff",
      theme_color: "#1F319D",

      icons: [
        {
          src: "/pwa-192x192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/pwa-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/pwa-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },

    // ==========================================
    // WORKBOX CONFIGURATION
    // ==========================================

    workbox: {
      // Database files are deliberately excluded.
      globPatterns: [
        "**/*.{html,js,css,wasm,json,ico,png,svg,jpg,jpeg,webp,avif,woff,woff2,ttf,webmanifest}",
      ],

      // Never precache database files or Android
      // App Links verification files.
      globIgnores: [
        "**/db/**",
        "**/.well-known/**",
        "**/ota/**",
      ],

      maximumFileSizeToCacheInBytes:
        50 * 1024 * 1024,

      cleanupOutdatedCaches: true,
      skipWaiting: true,
      clientsClaim: true,

      navigateFallback: "/200.html",

      // Prevent assetlinks.json from returning app HTML.
      navigateFallbackDenylist: [
        /^\/\.well-known\//,
      ],

      runtimeCaching: [
        // Always fetch the database version from the network.
        {
          urlPattern: ({ url }) =>
            url.origin === self.location.origin &&
            url.pathname === "/db/db-version.json",

          handler: "NetworkOnly",
        },

        // Application pages.
        {
          urlPattern: ({ request }) =>
            request.mode === "navigate",

          handler: "NetworkFirst",

          options: {
            cacheName: "examtips-pages-v2",

            networkTimeoutSeconds: 5,
          },
        },

        // Images.
        {
          urlPattern: ({ request }) =>
            request.destination === "image",

          handler: "StaleWhileRevalidate",

          options: {
            cacheName: "examtips-images-v2",

            expiration: {
              maxEntries: 300,
              maxAgeSeconds: 60 * 60 * 24 * 30,
            },

            cacheableResponse: {
              statuses: [0, 200],
            },
          },
        },

        // Fonts.
        {
          urlPattern: ({ request }) =>
            request.destination === "font",

          handler: "CacheFirst",

          options: {
            cacheName: "examtips-fonts",

            expiration: {
              maxEntries: 50,
              maxAgeSeconds: 60 * 60 * 24 * 365,
            },

            cacheableResponse: {
              statuses: [0, 200],
            },
          },
        },
      ],
    },
  },

  // ==========================================
  // APPLICATION CONFIGURATION
  // ==========================================

  app: {
    // Tauri uses relative paths.
    // Website uses root-relative paths.
    baseURL: isTauriBuild ? "./" : "/",

    pageTransition: {
      name: "page-sheet",
      mode: "out-in",
    },

    head: {
      title: "ExamTips",

      titleTemplate: "%s | ExamTips",

      htmlAttrs: {
        lang: "en",
      },

      meta: [
        {
          charset: "utf-8",
        },
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
        },
        {
          name: "theme-color",
          content: "#1F319D",
        },
        {
          name: "description",
          content:
            "Prepare for JAMB and WAEC with ExamTips. Practise past questions, take CBT mock exams, and study exam-focused lessons.",
        },
      ],

      link: [
        {
          rel: "icon",
          type: "image/png",
          href: "/image/pwa-192x192.png",
        },
        {
          rel: "apple-touch-icon",
          href: "/image/pwa-512x512.png",
        },
        {
          rel: "manifest",
          href: "/manifest.webmanifest",
        },
      ],
    },
  },

  // ==========================================
  // DEVELOPMENT SERVER
  // ==========================================

  devServer: {
    host: "0.0.0.0",
    port: 3000,
  },

  // ==========================================
  // VITE CONFIGURATION
  // ==========================================

  vite: {
    plugins: [
      tailwindcss(),
    ],

    clearScreen: false,

    envPrefix: [
      "VITE_",
      "TAURI_",
    ],

    server: {
      host: "0.0.0.0",

      strictPort: true,

      watch: {
        usePolling: true,
        interval: 500,
      },

      hmr: host
        ? {
            protocol: "ws",
            host,
            clientPort: 3000,
          }
        : undefined,
    },

    optimizeDeps: {
      entries: [
        "**/*.vue",
      ],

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
        "@tauri-apps/plugin-deep-link",

        "tauri-plugin-keyring-store-api",

        "highlight.js/lib/common",

        "katex",
        "katex/contrib/mhchem",
      ],
    },
  },

  // ==========================================
  // ICON CONFIGURATION
  // ==========================================

  icon: {
    provider: "none",

    clientBundle: {
      scan: true,

      includeCustomCollections: true,

      icons: [
        "logos:google-icon",
      ],
    },
  },

  // ==========================================
  // SEO / SITE CONFIGURATION
  // ==========================================

  site: {
    url: "https://www.app.examtips.abanise.com",
    name: "ExamTips",
  },

  // ==========================================
  // RUNTIME CONFIGURATION
  // ==========================================

  runtimeConfig: {
    // Private server-side keys.
    mapboxSecret:
      process.env.MAPBOX_SECRET || "",
   
    geminiApiKey:
      process.env.GEMINI_API_KEY || "",

    public: {
      projectName: "ExamTips",

      apiUrl,
       uiVersion: UI_VERSION,
    uiNotes: "New design and improvements.",
      // Web Push.
      vapidPublicKey:
        process.env.NUXT_PUBLIC_VAPID_PUBLIC_KEY || "",

      // Firebase.
      firebaseApiKey:
        process.env.NUXT_PUBLIC_FIREBASE_API_KEY || "",

      firebaseAuthDomain:
        process.env.NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",

      firebaseProjectId:
        process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID || "",

      firebaseStorageBucket:
        process.env.NUXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",

      firebaseMessagingSenderId:
        process.env.NUXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",

      firebaseAppId:
        process.env.NUXT_PUBLIC_FIREBASE_APP_ID || "",

      firebaseVapidKey:
        process.env.NUXT_PUBLIC_FIREBASE_VAPID_KEY || "",
    },
  },

  // ==========================================
  // IGNORE TAURI GENERATED FILES
  // ==========================================

  ignore: [
    "**/src-tauri/**",
  ],
});

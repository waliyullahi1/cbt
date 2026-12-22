// composables/useSoftwareDownloads.ts
export type SoftwarePlatform =
  | "windows"
  | "android"
  | "ios"
  | "macos"
  | "linux"
  | "other";

// "download" = tapped Download, "open" = tapped Open (app already installed)
export type SoftwareAction = "download" | "open";

export const useSoftwareDownloads = () => {
  const config = useRuntimeConfig();

  const apiBase = config.public.apiUrl;

  // Used to ignore accidental double taps
  const lastSent: Record<string, number> = {};

  function getVisitorId() {
    if (!import.meta.client) return "";

    const key = "examtips_analytics_visitor";

    try {
      let id = localStorage.getItem(key);

      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(key, id);
      }

      return id;
    } catch {
      return "";
    }
  }

  /**
   * Sends the click to the backend.
   * Never throws, so analytics can never break the page.
   * `keepalive` lets the request finish even if the page is left
   * straight away (download starts or the app opens).
   */
  async function recordClick(
    platform: SoftwarePlatform,
    action: SoftwareAction = "download",
  ) {
    try {
      return await $fetch(`${apiBase}/api/analytics/software/download-click`, {
        method: "POST",
        body: {
          platform,
          action,
          visitorId: getVisitorId(),
          source: "examtips-website",
        },
        timeout: 2000,
        keepalive: true,
      });
    } catch (error) {
      console.warn("Could not record click:", error);
    }
  }

  /**
   * Windows and Android: record the click, then start the download.
   * The click is sent in the background, so the download starts at once
   * and still starts if the analytics request fails.
   */
  function downloadSoftware(
    platform: "windows" | "android",
    driveUrl: string,
  ) {
    void recordClick(platform, "download");
    window.location.assign(driveUrl);
  }

  /**
   * Android: user tapped "Open in app" (or "I already have the app").
   * Only records the click. The link itself opens the app.
   */
  function trackOpenClick(platform: "android" = "android") {
    if (!import.meta.client) return;

    const key = `open-${platform}`;
    const now = Date.now();
    if (now - (lastSent[key] ?? 0) < 3000) return;
    lastSent[key] = now;

    void recordClick(platform, "open");
  }

  /**
   * iPhone / iPad: there is no file to download, so only record the click.
   * The caller opens the install guide.
   */
  function trackInstallClick(platform: "ios" = "ios") {
    if (!import.meta.client) return;

    const now = Date.now();
    if (now - (lastSent[platform] ?? 0) < 3000) return;
    lastSent[platform] = now;

    void recordClick(platform, "download");
  }

  return { downloadSoftware, trackOpenClick, trackInstallClick };
};
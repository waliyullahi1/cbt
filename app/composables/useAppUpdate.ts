type Phase = "idle" | "downloading" | "ready" | "failed" | "cancelled";

interface LatestRelease {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  notes?: string;
  force?: boolean;
}

interface UpdateState {
  phase: Phase;
  progress: number;
  latest: LatestRelease | null;
}

interface NativeUpdater {
  currentVersionCode(): number;
  start(url: string, versionCode: number): boolean;
  status(): string;
  install(): boolean;
  cleanup(keep: number): void;
}

let started = false;
let checking = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;

export const useAppUpdate = () => {
  const config = useRuntimeConfig();
  const state = useState<UpdateState>("app-update", () => ({
    phase: "idle",
    progress: 0,
    latest: null,
  }));

  // Only exists inside the Android app (see MainActivity.kt)
  const native = () => (window as any).AppUpdater as NativeUpdater | undefined;

  const readStatus = (n: NativeUpdater) => {
    try {
      return JSON.parse(n.status()) as {
        state: Phase;
        progress: number;
        code: number;
      };
    } catch {
      return null;
    }
  };

  const fetchLatest = async (): Promise<LatestRelease | null> => {
    const url = `${config.public.apiUrl}/api/app/latest?platform=android`;
    console.info("[update] fetching", url);
    try {
      const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
      const res = await tauriFetch(url, { method: "GET" });
      console.info("[update] response status", res.status);
      if (!res.ok) return null;

      const data = await res.json();
      console.info("[update] latest release", JSON.stringify(data));

      if (!data?.versionCode || !data?.apkUrl) {
        console.warn("[update] response has no versionCode/apkUrl; check its shape");
        return null;
      }
      return data as LatestRelease;
    } catch (error) {
      console.warn("[update] fetch failed", String(error));
      return null;
    }
  };

  const stopPolling = () => {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  };

  const poll = () => {
    const n = native();
    if (!n) return;
    const s = readStatus(n);
    if (!s) return;

    state.value.progress = s.progress ?? 0;

    if (s.state === "downloading") {
      state.value.phase = "downloading";
    } else if (s.state === "ready" || s.state === "failed" || s.state === "cancelled") {
      state.value.phase = s.state;
      stopPolling();
    }
  };

  const startPolling = () => {
    if (pollTimer) return;
    pollTimer = setInterval(poll, 1000);
  };

  /** Starts (or restarts) the download. Called automatically for a NEW version
   *  and by the Download / Retry button. Never called again by itself for a
   *  version the user cancelled. */
  const startDownload = () => {
    const n = native();
    const latest = state.value.latest;
    if (!n || !latest) return;

    n.cleanup(latest.versionCode); // delete APKs of older versions

    const ok = n.start(latest.apkUrl, latest.versionCode);
    console.info("[update] start download:", latest.apkUrl, "accepted:", ok);

    if (ok) {
      state.value.phase = "downloading";
      state.value.progress = 0;
      startPolling();
      poll();
    } else {
      state.value.phase = "failed";
    }
  };

  /** Checks the backend. Runs on app start, on return to the app, and every 30 min. */
  const check = async () => {
    const n = native();
    console.info("[update] check start, native bridge present:", !!n);
    if (!n || checking) return;

    // Already know about an update in this session: just refresh the state.
    if (state.value.phase !== "idle") {
      poll();
      return;
    }

    checking = true;
    try {
      const latest = await fetchLatest();
      if (!latest) return;

      const current = Number(n.currentVersionCode());
      console.info("[update] installed:", current, "server:", latest.versionCode);

      if (latest.versionCode <= current) {
        n.cleanup(-1); // already up to date: remove leftover APKs
        state.value.phase = "idle";
        return;
      }

      state.value.latest = latest;

      // What does the phone remember about this version?
      const s = readStatus(n);
      console.info("[update] native status", JSON.stringify(s));

      if (s && s.code === latest.versionCode) {
        if (s.state === "cancelled" || s.state === "failed") {
          state.value.phase = s.state; // wait for the user, do NOT auto-download
          return;
        }
        if (s.state === "ready" || s.state === "downloading") {
          state.value.phase = s.state;
          state.value.progress = s.progress ?? 0;
          if (s.state === "downloading") startPolling();
          return;
        }
      }

      // New version the user has not seen yet: download in the background
      startDownload();
    } finally {
      checking = false;
    }
  };

  const install = () => {
    native()?.install();
  };

  /** Call once from app.vue */
  const init = () => {
    if (started || typeof window === "undefined") return;
    started = true;
    check();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    setInterval(check, 30 * 60 * 1000);
  };

  return { state, init, check, startDownload, install };
};
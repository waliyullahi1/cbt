import { isTauri } from "@tauri-apps/api/core";

function toast(text: string) {
  const el = document.createElement("div");
  el.textContent = text;
  el.style.cssText =
    "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);" +
    "background:rgba(15,23,42,.92);color:#fff;padding:10px 16px;" +
    "border-radius:999px;font:500 13px system-ui,sans-serif;z-index:99999;" +
    "pointer-events:none;max-width:85vw;text-align:center";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2000);
}

export default defineNuxtPlugin(() => {
  const router = useRouter();
  const locked = useState<boolean>("back-locked", () => false);
  const isHome = () => router.currentRoute.value.path === "/";

  /* ---------------- Android app ---------------- */
  if (isTauri()) {
    window.addEventListener("android-back", (event) => {
      // Home page handles its own Back button
      if (isHome()) return;

      event.preventDefault();

      if (window.history.state?.back) router.back();
      else router.replace("/");
    });
    return;
  }

  /* ---------------- Website / installed PWA ---------------- */
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as any).standalone === true;

  let guarded = false;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;

  // An extra history entry on top of the page. Back removes this one first.
  const pushGuard = () =>
    history.pushState({ ...(history.state || {}), guard: true }, "");

  const ensureGuard = () => {
    if (guarded) return;
    guarded = true;
    pushGuard();
  };

  // Installed app: always guarded. Normal browser tab: only during an exam.
  if (standalone) ensureGuard();
  watch(locked, (value) => {
    if (value) ensureGuard();
  });

  window.addEventListener("popstate", () => {
    if (!guarded) return;

    // Still on a guard entry: a forward move or an internal route change
    if (history.state?.guard) return;

    clearTimeout(holdTimer);

    // The user pressed Back and landed below the guard.

    // Exam running: Back does nothing
    if (locked.value) {
      pushGuard();
      toast("Back is disabled during the exam");
      return;
    }

    // Let the page handle it (close the menu, close a page, go home)
    const event = new CustomEvent("android-back", { cancelable: true });
    window.dispatchEvent(event);

    if (event.defaultPrevented) {
      pushGuard();
      return;
    }

    // Another route: go to the home page
    if (!isHome()) {
      router.replace("/");
      pushGuard();
      return;
    }

    // At home: the first press warns. Pressing Back again within 2 seconds
    // leaves the app. After 2 seconds the guard comes back.
    toast("Press back again to exit");
    holdTimer = setTimeout(pushGuard, 2000);
  });

  // Warn before closing or refreshing during an exam
  window.addEventListener("beforeunload", (event) => {
    if (locked.value) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
});
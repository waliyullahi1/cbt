import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";

export default defineNuxtPlugin(() => {
  if (!("__TAURI_INTERNALS__" in window)) return;

  const go = (urls: string[] | null) => {
    if (!urls?.length) return;
    const u = new URL(urls[0]);
    navigateTo(u.pathname + u.search);
  };

  getCurrent().then(go); // app was closed and launched by the link
  onOpenUrl(go);         // app was already open
});
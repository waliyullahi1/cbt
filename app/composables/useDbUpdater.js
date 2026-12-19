// composables/useDbUpdater.js
import { get, set } from "idb-keyval";

let oldCacheCleaned = false;

// One-time cleanup of the old service worker cache that kept the old DB
async function removeOldDbCache() {
  if (oldCacheCleaned || typeof caches === "undefined") return;
  oldCacheCleaned = true;
  try {
    await caches.delete("examtips-databases");
  } catch {}
}

export async function loadDb(name) {
  removeOldDbCache();

  // 1. latest version from the server (bypasses every cache)
  let remote = null;
  try {
    const res = await fetch(`/db/db-version.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    remote = (await res.json())[name] ?? null;
  } catch {
    // offline: use the stored copy below
  }

  // 2. stored copy is current (or we are offline): use it
  const stored = await get(`db:${name}`); // { version, bytes }
  if (stored && (!remote || stored.version === remote.version)) {
    return stored.bytes;
  }

  if (!remote) throw new Error(`Database "${name}" is not available offline yet`);

  // 3. download the new copy
  const res = await fetch(`/db/${remote.file}?v=${remote.version}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    if (stored) return stored.bytes; // keep the old DB if the download fails
    throw new Error(`Failed to download ${remote.file}`);
  }

  const bytes = new Uint8Array(await res.arrayBuffer());

  // 4. never replace a good DB with a broken download
  if (remote.size && bytes.length !== remote.size) {
    if (stored) return stored.bytes;
    throw new Error(`${remote.file} download incomplete`);
  }

  await set(`db:${name}`, { version: remote.version, bytes });
  return bytes;
}
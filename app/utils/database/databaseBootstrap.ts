import { getVersion } from "@tauri-apps/api/app"
import {
  appConfigDir,
  appLocalDataDir,
  appDataDir,
  join,
  resolveResource,
} from "@tauri-apps/api/path"
import { convertFileSrc } from "@tauri-apps/api/core"
import {
  exists,
  mkdir,
  readFile,
  remove,
  rename,
  writeFile,
} from "@tauri-apps/plugin-fs"
import { isMobileTauri } from "~/utils/isMobileTauri"

export type BundledDatabase = "questions.db" | "lessons.db" | "dictionary.db"

const sqliteHeader = new Uint8Array([
  0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66,
  0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00,
])
const dirKey = "cbt:database-dir"

let cachedDir: string | null = null
const extractPromises = new Map<BundledDatabase, Promise<void>>()

function isMobile(): boolean {
  return (
    isMobileTauri() ||
    (typeof navigator !== "undefined" && /android/i.test(navigator.userAgent))
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// Windows can return paths like \\?\C:\... which SQLite cannot open
function stripVerbatimPrefix(path: string): string {
  return path.replace(/^\\\\\?\\/, "")
}

/* ---------- writable directory (subscribed databases live here) ---------- */

async function isWritable(dir: string): Promise<boolean> {
  try {
    if (!(await exists(dir))) await mkdir(dir, { recursive: true })
    const probe = await join(dir, "write-test.tmp")
    await writeFile(probe, new Uint8Array([1]))
    await remove(probe)
    return true
  } catch (error) {
    console.warn("[database bootstrap] directory not writable", dir, error)
    return false
  }
}

export async function getDatabaseDir(): Promise<string> {
  if (cachedDir) return cachedDir

  try {
    const saved = localStorage.getItem(dirKey)
    if (saved && (await isWritable(saved))) return (cachedDir = saved)
  } catch {}

  for (const getDir of [appConfigDir, appLocalDataDir, appDataDir]) {
    try {
      const dir = await getDir()
      if (await isWritable(dir)) {
        try { localStorage.setItem(dirKey, dir) } catch {}
        return (cachedDir = dir)
      }
    } catch (error) {
      console.warn("[database bootstrap] could not resolve directory", error)
    }
  }
  throw new Error("No writable app directory found on this device.")
}

/* ---------- Android only: extract ONE bundled database, once ---------- */

async function readBundled(source: string): Promise<Uint8Array> {
  try {
    return await readFile(source)
  } catch (firstError) {
    const response = await fetch(convertFileSrc(source))
    if (!response.ok) throw firstError
    return new Uint8Array(await response.arrayBuffer())
  }
}

async function extractBundledDatabase(name: BundledDatabase): Promise<void> {
  const t0 = Date.now()
  const dir = await getDatabaseDir()
  const destination = await join(dir, `bundled-${name}`)
  const markerPath = await join(dir, `bundled-${name}.version`)
  const expected = `${await getVersion()}-4`

  const installed = (await exists(markerPath))
    ? new TextDecoder().decode(await readFile(markerPath)).trim()
    : ""

  // Already extracted for this app version: nothing to do
  if ((await exists(destination)) && installed === expected) return

  const installer = (window as any).DbInstaller
  console.info(
    `[database bootstrap] start ${name} native=${!!installer} prep=${Date.now() - t0}ms`,
  )

  if (!installer) {
    throw new Error(
      "The native DbInstaller is missing from this build. Stop the dev run and rebuild the Android app.",
    )
  }

  const result: string = installer.copyAsset(`resources/${name}`, destination)
  console.info(
    `[database bootstrap] copyAsset ${name} -> ${result} after ${Date.now() - t0}ms`,
  )

  if (result !== "ok") {
    throw new Error(`Could not prepare bundled "${name}": ${result}`)
  }

  await writeFile(markerPath, new TextEncoder().encode(expected))
  console.info(
    `[database bootstrap] extracted natively ${name} total=${Date.now() - t0}ms`,
  )
}
function ensureExtracted(name: BundledDatabase): Promise<void> {
  let promise = extractPromises.get(name)
  if (!promise) {
    promise = extractBundledDatabase(name).catch((error) => {
      extractPromises.delete(name)
      throw error
    })
    extractPromises.set(name, promise)
  }
  return promise
}

/* ---------- connection strings ---------- */

export async function buildConnectionString(
  file: string,
  options = "",
): Promise<string> {
  const dir = await getDatabaseDir()
  const suffix = options ? `?${options}` : ""

  if (dir === (await appConfigDir())) {
    return `sqlite:${file}${suffix}`
  }
  return `sqlite:${await join(dir, file)}${suffix}`
}

// Connection string for the read-only bundled database (unsubscribed users + dictionary)
export async function getBundledConnectionString(
  name: BundledDatabase,
): Promise<string> {
  if (!isMobile()) {
    // Desktop: open the file inside "resources" directly, no copy
    const path = stripVerbatimPrefix(await resolveResource(`resources/${name}`))
    return `sqlite:${path}?mode=ro`
  }

  // Android: resources live inside the APK, extract this one file once
  await ensureExtracted(name)
  return buildConnectionString(`bundled-${name}`, "mode=ro")
}
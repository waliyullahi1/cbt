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

// Change this text whenever you replace the .db files, so every phone
// copies and patches the new ones. (It also forces a fresh copy once now.)
const BUNDLE_REVISION = "5"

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

/* ---------- writable directory (all databases live here) ---------- */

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

/* ---------- copy one bundled database out of the app package ---------- */

async function readBundled(source: string): Promise<Uint8Array> {
  try {
    return await readFile(source)
  } catch (firstError) {
    const response = await fetch(convertFileSrc(source))
    if (!response.ok) throw firstError
    return new Uint8Array(await response.arrayBuffer())
  }
}

async function copyBundledFile(
  name: BundledDatabase,
  destination: string,
): Promise<void> {
  if (isMobile()) {
    // Android: the file is inside the APK, the native helper copies it
    const installer = (window as any).DbInstaller

    if (!installer) {
      throw new Error(
        "The native DbInstaller is missing from this build. Stop the dev run and rebuild the Android app.",
      )
    }

    const result: string = installer.copyAsset(`resources/${name}`, destination)

    if (result !== "ok") {
      throw new Error(`Could not copy bundled "${name}": ${result}`)
    }
    return
  }

  // Desktop: read the file from "resources" and write it to the app folder
  const source = stripVerbatimPrefix(await resolveResource(`resources/${name}`))
  const bytes = await readBundled(source)
  await writeFile(destination, bytes)
}

/*
 * Same fix as the website: a WAL-mode database (bytes 18 and 19 equal 2)
 * cannot be opened read-only. Switch the file to rollback-journal mode.
 */
async function makeReadOnlySafe(
  name: BundledDatabase,
  path: string,
): Promise<void> {
  const bytes = await readFile(path)

  const looksLikeSqlite =
    bytes.length >= 100 && sqliteHeader.every((value, i) => bytes[i] === value)

  if (!looksLikeSqlite) {
    await remove(path).catch(() => {})
    throw new Error(
      `"${name}" is not a valid SQLite file (${bytes.length} bytes). Check that the file was bundled correctly.`,
    )
  }

  // Leftovers from an earlier failed open can make SQLite think the file is damaged
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    const extra = `${path}${suffix}`
    if (await exists(extra)) await remove(extra).catch(() => {})
  }

  let patched = false
  if (bytes[18] === 2) { bytes[18] = 1; patched = true }
  if (bytes[19] === 2) { bytes[19] = 1; patched = true }

  if (patched) {
    const temp = `${path}.tmp`
    await writeFile(temp, bytes)
    await remove(path)
    await rename(temp, path)
    console.info(`[database bootstrap] ${name} switched from WAL to rollback journal`)
  }
}

async function prepareBundledDatabase(name: BundledDatabase): Promise<void> {
  const t0 = Date.now()
  const dir = await getDatabaseDir()
  const destination = await join(dir, `bundled-${name}`)
  const markerPath = await join(dir, `bundled-${name}.version`)
  const expected = `${await getVersion()}-${BUNDLE_REVISION}`

  const installed = (await exists(markerPath))
    ? new TextDecoder().decode(await readFile(markerPath)).trim()
    : ""

  // Already copied and patched for this app version: nothing to do
  if ((await exists(destination)) && installed === expected) return

  console.info(`[database bootstrap] preparing ${name}`)

  try {
    if (await exists(destination)) await remove(destination)
    await copyBundledFile(name, destination)
    await makeReadOnlySafe(name, destination)

    // The marker is written last: it only exists after everything succeeded
    await writeFile(markerPath, new TextEncoder().encode(expected))

    console.info(`[database bootstrap] ${name} ready in ${Date.now() - t0}ms`)
  } catch (error) {
    console.error(`[database bootstrap] ${name} failed: ${errorMessage(error)}`)
    if (await exists(markerPath)) await remove(markerPath).catch(() => {})
    throw error
  }
}

function ensureReady(name: BundledDatabase): Promise<void> {
  let promise = extractPromises.get(name)

  if (!promise) {
    promise = prepareBundledDatabase(name).catch((error) => {
      extractPromises.delete(name) // allow a retry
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
  await ensureReady(name)
  return buildConnectionString(`bundled-${name}`, "mode=ro")
}

import Database from "@tauri-apps/plugin-sql"

export async function debugBundled(name: BundledDatabase) {
  try {
    console.info("[debug] folder:", await getDatabaseDir())

    const connection = await getBundledConnectionString(name)
    console.info("[debug] connection:", connection)

    const db = await Database.load(connection)

    const tables = await db.select<{ name: string }[]>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
    )

    for (const table of tables) {
      const rows = await db.select<{ n: number }[]>(
        `SELECT COUNT(*) AS n FROM "${table.name}"`,
      )
      console.info(`[debug] ${name} → ${table.name}: ${rows[0].n} rows`)
    }
  } catch (error) {
    console.error("[debug] failed:", error)
  }
}
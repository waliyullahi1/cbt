import { isTauri } from '@tauri-apps/api/core'

// ==================================================
// TYPES
// ==================================================

export type WebDatabase = {
  select<T = any>(
    sql: string,
    params?: unknown[],
  ): Promise<T>

  execute(
    sql: string,
    params?: unknown[],
  ): Promise<{
    rowsAffected: number
    lastInsertId?: number | null
  }>
}

type Pending = {
  resolve: (value: any) => void
  reject: (error: Error) => void
}

type WorkerResponse = {
  id: number
  result?: unknown
  error?: string
}

type RemoteDb = {
  file: string
  size?: number
  version: string
}

type DatabaseMessage =
  | { type: 'exists'; name: string }
  | { type: 'install'; name: string; bytes: ArrayBuffer; replace: boolean }
  | { type: 'select'; name: string; sql: string; params?: unknown[] }
  | { type: 'execute'; name: string; sql: string; params?: unknown[] }

// ==================================================
// PLATFORM DETECTION
// ==================================================

// true in the Tauri desktop and Android apps, false in browser / PWA
export function isTauriApp(): boolean {
  return isTauri()
}

// ==================================================
// WORKER STATE
// ==================================================

let worker: Worker | null = null

let nextId = 1

const pending = new Map<number, Pending>()

// ==================================================
// WORKER ERROR HANDLING
// ==================================================

function rejectPendingRequests(error: Error): void {
  for (const call of pending.values()) {
    call.reject(error)
  }

  pending.clear()
}

function destroyWorker(error: Error): void {
  rejectPendingRequests(error)

  if (worker) {
    worker.terminate()
    worker = null
  }
}

// ==================================================
// CREATE OR REUSE SQLITE WORKER
// ==================================================

function getWorker(): Worker {
  if (worker) {
    return worker
  }

  const instance = new Worker(
    new URL('./sqlite.worker.ts', import.meta.url),
    {
      type: 'module',
      name: 'examtips-sqlite-worker',
    },
  )

  instance.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const { id, result, error } = event.data

    const call = pending.get(id)

    if (!call) return

    pending.delete(id)

    if (error) {
      call.reject(new Error(error))
    } else {
      call.resolve(result)
    }
  }

  instance.onerror = (event: ErrorEvent) => {
    destroyWorker(new Error(event.message || 'SQLite worker failed.'))
  }

  instance.onmessageerror = () => {
    destroyWorker(
      new Error('Could not read a message from the SQLite worker.'),
    )
  }

  worker = instance

  return instance
}

// ==================================================
// SEND MESSAGE TO SQLITE WORKER
// ==================================================

function send<T>(
  msg: DatabaseMessage,
  transfer: Transferable[] = [],
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = nextId++

    pending.set(id, { resolve, reject })

    try {
      getWorker().postMessage({ id, ...msg }, transfer)
    } catch (error) {
      pending.delete(id)

      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

// ==================================================
// OPEN WEB DATABASE
// ==================================================

export function openWebDatabase(rawName: string): WebDatabase {
  // Old "bundled-questions.db" names now open the same writable file
  const name = rawName.replace(/^bundled-/, '')

  return {
    select: <T = any>(sql: string, params: unknown[] = []) => {
      return send<T>({ type: 'select', name, sql, params })
    },

    execute: async (sql: string, params: unknown[] = []) => {
      const result = await send<{
        rowsAffected: number
        lastInsertId: number | null
        changed: boolean
      }>({ type: 'execute', name, sql, params })

      // Remember the edit so an update does not overwrite it
      if (result.changed) markEdited(name, true)

      return result
    },
  }
}

// ==================================================
// BUNDLED DATABASE INSTALLATION (BROWSER / PWA ONLY)
// ==================================================

// Add a new database here (and in scripts/db-version.mjs)
const BUNDLED_DATABASES = [
  'questions.db',
  'lessons.db',
  'dictionary.db',
] as const

// Per-database versions installed on this device
const VERSIONS_KEY = 'examtips-db-versions'

// Databases this device has changed
const EDITED_KEY = 'examtips-db-edited'

let installationPromise: Promise<void> | null = null

// ==================================================
// STORAGE HELPERS
// ==================================================

function readInstalledVersions(): Record<string, string> {
  try {
    const raw = localStorage.getItem(VERSIONS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch (error) {
    console.warn('Could not read database versions:', error)

    return {}
  }
}

function saveInstalledVersion(name: string, version: string): void {
  try {
    const versions = readInstalledVersions()
    versions[name] = version
    localStorage.setItem(VERSIONS_KEY, JSON.stringify(versions))
  } catch (error) {
    console.warn('Could not save database version:', error)
  }
}

function readEdited(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(EDITED_KEY) || '{}')
  } catch {
    return {}
  }
}

function markEdited(name: string, value: boolean): void {
  try {
    const edited = readEdited()
    edited[name] = value
    localStorage.setItem(EDITED_KEY, JSON.stringify(edited))
  } catch (error) {
    console.warn('Could not save edit flag:', error)
  }
}

// Latest database versions from the server. Returns null when offline.
async function fetchRemoteVersions(): Promise<Record<string, RemoteDb> | null> {
  try {
    const response = await fetch(
      `/db/db-version.json?t=${Date.now()}`,
      { cache: 'no-store' },
    )

    if (!response.ok) return null

    return (await response.json()) as Record<string, RemoteDb>
  } catch {
    return null
  }
}

// ==================================================
// INSTALL DATABASES
// ==================================================

// appVersion is only a fallback version when db-version.json cannot be read.
export function installWebDatabases(appVersion: string): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required.'))
  }

  // The native app never installs web databases
  if (isTauriApp()) return Promise.resolve()

  if (!installationPromise) {
    installationPromise = installDatabases(appVersion).catch((error) => {
      installationPromise = null
      throw error
    })
  }

  return installationPromise
}

// ==================================================
// ACTUAL INSTALLATION PROCESS
// ==================================================

async function installDatabases(appVersion: string): Promise<void> {
  if (isTauriApp()) return

  const remoteVersions = await fetchRemoteVersions()
  const installedVersions = readInstalledVersions()

  for (const name of BUNDLED_DATABASES) {
    const key = name.replace(/\.db$/, '')
    const remote = remoteVersions?.[key] ?? null
    const targetVersion = remote?.version ?? appVersion

    console.info(`[ExamTips DB] Checking ${name}`)

    // 1. Is it already installed, and is it current?
    const installed = await send<boolean>({ type: 'exists', name })

    const upToDate =
      installed && installedVersions[name] === targetVersion

    // Reuse when current, or when the version file cannot be reached
    if (installed && (upToDate || !remoteVersions)) {
      console.info(`[ExamTips DB] Reusing existing ${name}`)
      continue
    }

    // Never overwrite a database that has local edits
    if (installed && readEdited()[name]) {
      console.info(`[ExamTips DB] Keeping edited ${name}`)
      continue
    }

    // 2. Download the new version
    try {
      console.info(`[ExamTips DB] Downloading ${name} (${targetVersion})`)

      const file = remote?.file ?? name

      const response = await fetch(
        `/db/${file}?v=${targetVersion}`,
        { method: 'GET', cache: 'no-store' },
      )

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      const bytes = await response.arrayBuffer()
      const size = bytes.byteLength

      if (size === 0) {
        throw new Error(`${name} is empty.`)
      }

      // Never replace a good database with a broken download
      if (remote?.size && size !== remote.size) {
        throw new Error(`${name} download is incomplete.`)
      }

      console.info(
        `[ExamTips DB] Downloaded ${name}: ${(size / 1024 / 1024).toFixed(2)} MB`,
      )

      // An edit may have happened while downloading
      if (installed && readEdited()[name]) continue

      // 3. Install into OPFS (replaces the old copy)
      await send<{ installed: boolean }>(
        { type: 'install', name, bytes, replace: installed },
        [bytes],
      )

      // Save the version only after a successful install
      saveInstalledVersion(name, targetVersion)

      console.info(`[ExamTips DB] Installed ${name}`)
    } catch (error) {
      console.error(`[ExamTips DB] Failed to install ${name}`, error)

      // Preserve a previously installed database
      if (installed) {
        console.warn(`[ExamTips DB] Keeping existing ${name}`)
        continue
      }

      throw new Error(
        `Unable to install ${name}. ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
  }

  // 4. Request persistent browser storage
  try {
    if (navigator.storage?.persist) {
      const persistent = await navigator.storage.persist()

      console.info(`[ExamTips DB] Persistent storage: ${persistent}`)
    }
  } catch (error) {
    console.warn('[ExamTips DB] Storage persistence request failed:', error)
  }
}

// ==================================================
// REFRESH AND RESET
// ==================================================

// Call this when the app returns to the foreground.
export async function refreshWebDatabases(
  appVersion = 'unversioned',
): Promise<void> {
  await installDatabases(appVersion)
}

// Throws away local edits and downloads the server copy again.
export async function resetWebDatabase(
  name: (typeof BUNDLED_DATABASES)[number],
  appVersion = 'unversioned',
): Promise<void> {
  if (isTauriApp()) return

  if (!(await fetchRemoteVersions())) {
    throw new Error('Connect to the internet to reset the database.')
  }

  markEdited(name, false)
  saveInstalledVersion(name, '') // forces a new download
  await installDatabases(appVersion)
}

// ==================================================
// UNIFIED DATABASE LOADER
// ==================================================

export async function loadDatabase(
  connectionString: string,
): Promise<WebDatabase> {
  // Native app: real SQLite through the Tauri SQL plugin
  if (isTauriApp()) {
    const { default: Database } = await import('@tauri-apps/plugin-sql')

    console.info('[database] native SQLite:', connectionString)

    return (await Database.load(connectionString)) as unknown as WebDatabase
  }

  // Browser / PWA: SQLite WASM and OPFS
  const name = connectionString
    .replace(/^sqlite:/, '')
    .split('?')[0]

  if (
    !name ||
    name.includes('/') ||
    name.includes('\\') ||
    name === '.' ||
    name === '..'
  ) {
    throw new Error(`Invalid database connection string: ${connectionString}`)
  }

  // Make sure the file is installed before the first query
  const file = name.replace(/^bundled-/, '')

  if ((BUNDLED_DATABASES as readonly string[]).includes(file)) {
    await installWebDatabases('unversioned')
  }

  return openWebDatabase(name)
}
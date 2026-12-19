import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { get, set } from 'idb-keyval'

type Msg =
  | { id: number; type: 'exists'; name: string }
  | { id: number; type: 'install'; name: string; bytes: ArrayBuffer; replace: boolean }
  | { id: number; type: 'sync-bundled'; name: string }
  | { id: number; type: 'select'; name: string; sql: string; params?: unknown[] }
  | { id: number; type: 'execute'; name: string; sql: string; params?: unknown[] }

type RemoteDb = { file: string; size?: number; version: string }
type StoredDb = { version: string; bytes: Uint8Array }

let pool: any = null
let poolPromise: Promise<any> | null = null
let sqlite3Module: any = null

const connections = new Map<string, any>()

// Initialize the SQLite OPFS pool only once in this worker.
async function getPool() {
  if (pool) return pool
  if (poolPromise) return poolPromise

  poolPromise = (async () => {
    try {
      const sqlite3 = await getSqlite3()

      const instance = await sqlite3.installOpfsSAHPoolVfs({
        name: 'examtips-pool',
        initialCapacity: 16,
      })

      pool = instance
      return instance
    } catch (error) {
      poolPromise = null
      throw error
    }
  })()

  return poolPromise
}

async function getSqlite3() {
  if (!sqlite3Module) {
    sqlite3Module = await sqlite3InitModule()
  }

  return sqlite3Module
}

// Database names are simple filenames, not paths.
function normalizeName(name: string): string {
  const filename = name.replace(/^\/+/, '')

  if (
    !filename ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename === '.' ||
    filename === '..'
  ) {
    throw new Error(`Invalid database filename: ${name}`)
  }

  return filename
}

function hasFile(p: any, name: string): boolean {
  const target = normalizeName(name)

  return p.getFileNames().some(
    (file: string) => normalizeName(file) === target,
  )
}

// ==================================================
// VERSIONED DOWNLOADS (for the in-memory "bundled-" databases)
// ==================================================

// "questions.db" -> "questions" (the key used in db-version.json)
const versionKey = (file: string) => file.replace(/\.db$/, '')

// Latest versions from the server. Returns null when offline.
async function fetchRemoteVersions(): Promise<Record<string, RemoteDb> | null> {
  try {
    const response = await fetch(`/db/db-version.json?t=${Date.now()}`, {
      cache: 'no-store',
    })

    if (!response.ok) return null

    return (await response.json()) as Record<string, RemoteDb>
  } catch {
    return null
  }
}

async function downloadBytes(url: string, expectedSize?: number) {
  const response = await fetch(url, { cache: 'no-store' })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while downloading ${url}`)
  }

  const bytes = new Uint8Array(await response.arrayBuffer())

  if (bytes.byteLength === 0) {
    throw new Error(`${url} is empty.`)
  }

  // Never accept a broken download
  if (expectedSize && bytes.byteLength !== expectedSize) {
    throw new Error(`${url} download is incomplete.`)
  }

  return bytes
}

// Returns the current bytes for a database, downloading only when the
// stored copy is missing or its version differs from the server.
async function getBundledBytes(database: string) {
  const key = versionKey(database)
  const remoteVersions = await fetchRemoteVersions()
  const remote = remoteVersions?.[key] ?? null
  const stored = await get<StoredDb>(`db:${key}`)

  // Stored copy is current, or we are offline: use it
  if (stored && (!remote || stored.version === remote.version)) {
    return { bytes: stored.bytes, updated: false }
  }

  try {
    const bytes = await downloadBytes(
      remote ? `/db/${remote.file}?v=${remote.version}` : `/db/${database}`,
      remote?.size,
    )

    await set(`db:${key}`, {
      version: remote?.version ?? 'unversioned',
      bytes,
    } satisfies StoredDb)

    return { bytes, updated: true }
  } catch (error) {
    // Keep the old database if the new download fails
    if (stored) return { bytes: stored.bytes, updated: false }
    throw error
  }
}

// ==================================================
// OPEN DATABASES
// ==================================================

async function open(name: string) {
  const filename = normalizeName(name)

  let db = connections.get(filename)

  if (!db) {
    if (filename.startsWith('bundled-')) {
      db = await openBundledDatabase(filename)
    } else {
      const p = await getPool()
      db = new p.OpfsSAHPoolDb(`/${filename}`)
    }

    connections.set(filename, db)
  }

  return db
}

async function openBundledDatabase(filename: string) {
  const database = filename.slice('bundled-'.length)
  const { bytes: stored } = await getBundledBytes(database)

  // Work on a copy so the stored database stays untouched
  const bytes = new Uint8Array(stored)

  // Force rollback-journal mode so a read-only in-memory copy can open
  if (bytes[18] === 2) bytes[18] = 1
  if (bytes[19] === 2) bytes[19] = 1

  const sqlite3 = await getSqlite3()
  const db = new sqlite3.oo1.DB(':memory:', 'c')
  const data = sqlite3.wasm.allocFromTypedArray(bytes)
  let ownershipTransferred = false

  try {
    const result = sqlite3.capi.sqlite3_deserialize(
      db.pointer,
      'main',
      data,
      bytes.byteLength,
      bytes.byteLength,
      sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
        sqlite3.capi.SQLITE_DESERIALIZE_READONLY,
    )

    if (result !== sqlite3.capi.SQLITE_OK) {
      throw new Error(sqlite3.capi.sqlite3_errmsg(db.pointer))
    }

    ownershipTransferred = true
    return db
  } catch (error) {
    db.close()
    throw error
  } finally {
    if (!ownershipTransferred) {
      sqlite3.wasm.dealloc(data)
    }
  }
}

function closeConnection(name: string) {
  const filename = normalizeName(name)
  const db = connections.get(filename)

  if (db) {
    db.close()
    connections.delete(filename)
  }
}

// ==================================================
// MESSAGE HANDLER
// ==================================================

async function handleMessage(msg: Msg) {
  let result: unknown

  if (msg.type === 'exists') {
    result = hasFile(await getPool(), msg.name)
  } else if (msg.type === 'install') {
    const p = await getPool()
    const filename = normalizeName(msg.name)

    if (hasFile(p, filename) && !msg.replace) {
      result = { installed: false }
    } else {
      closeConnection(filename)

      await p.importDb(
        `/${filename}`,
        new Uint8Array(msg.bytes),
      )

      result = { installed: true }
    }
  } else if (msg.type === 'sync-bundled') {
    // Only refresh databases that are currently open. Others are checked
    // for a new version automatically the next time they are opened.
    const connectionName = `bundled-${normalizeName(msg.name)}`

    if (!connections.has(connectionName)) {
      result = { updated: false }
    } else {
      const { updated } = await getBundledBytes(msg.name)

      if (updated) closeConnection(connectionName) // reopens with the new data
      result = { updated }
    }
  } else {
    const db = await open(msg.name)
    const bind = msg.params?.length ? msg.params : undefined

    if (msg.type === 'select') {
      result = db.exec({
        sql: msg.sql,
        bind,
        rowMode: 'object',
        returnValue: 'resultRows',
      })
    } else {
      db.exec({
        sql: msg.sql,
        bind,
      })

      result = {
        rowsAffected: db.changes(),
        lastInsertId: db.selectValue(
          'SELECT last_insert_rowid()',
        ),
      }
    }
  }

  self.postMessage({
    id: msg.id,
    result,
  })
}

// Serialize all messages handled by this worker.
let operationQueue: Promise<void> = Promise.resolve()

self.onmessage = (event: MessageEvent<Msg>) => {
  const msg = event.data

  operationQueue = operationQueue
    .then(() => handleMessage(msg))
    .then(() => undefined)
    .catch((error) => {
      self.postMessage({
        id: msg.id,
        error: error instanceof Error
          ? error.message
          : String(error),
      })
    })
}
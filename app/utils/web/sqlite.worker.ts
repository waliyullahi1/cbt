import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

type Msg =
  | { id: number; type: 'exists'; name: string }
  | { id: number; type: 'install'; name: string; bytes: ArrayBuffer; replace: boolean }
  | { id: number; type: 'select'; name: string; sql: string; params?: unknown[] }
  | { id: number; type: 'execute'; name: string; sql: string; params?: unknown[] }

// ==================================================
// READ-ONLY DATABASES
// Every database NOT listed here is read and write.
// ==================================================
const READ_ONLY = new Set<string>(['dictionary.db'])

// Shared by every tab and worker of this origin
const POOL_LOCK = 'examtips-sqlite-pool'

let pool: any = null
let poolPromise: Promise<any> | null = null
let sqlite3Module: any = null

const connections = new Map<string, any>()

// ==================================================
// SQLITE AND OPFS POOL
// ==================================================

async function getSqlite3() {
  if (!sqlite3Module) {
    sqlite3Module = await sqlite3InitModule()
  }

  return sqlite3Module
}

// Only call this while holding POOL_LOCK.
async function getPool() {
  if (pool) return pool
  if (poolPromise) return poolPromise

  poolPromise = (async () => {
    try {
      const sqlite3 = await getSqlite3()

      pool = await sqlite3.installOpfsSAHPoolVfs({
        name: 'examtips-pool',
        initialCapacity: 16,
        forceReinitIfPreviouslyFailed: true,
      })

      return pool
    } catch (error) {
      poolPromise = null
      throw error
    }
  })()

  return poolPromise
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
// OPEN DATABASES
// ==================================================

async function open(name: string) {
  const filename = normalizeName(name)

  let db = connections.get(filename)

  if (!db) {
    const p = await getPool()

    // 'r' = read only, 'c' = read and write (create if missing)
    db = new p.OpfsSAHPoolDb(
      `/${filename}`,
      READ_ONLY.has(filename) ? 'r' : 'c',
    )
    db.exec('PRAGMA foreign_keys = ON')

    connections.set(filename, db)
  }

  return db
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

async function handleMessage(msg: Msg): Promise<unknown> {
  if (msg.type === 'exists') {
    return hasFile(await getPool(), msg.name)
  }

  if (msg.type === 'install') {
    const p = await getPool()
    const filename = normalizeName(msg.name)

    if (hasFile(p, filename) && !msg.replace) {
      return { installed: false }
    }

    closeConnection(filename)
    await p.importDb(`/${filename}`, new Uint8Array(msg.bytes))

    return { installed: true }
  }

  const db = await open(msg.name)
  const bind = msg.params?.length ? msg.params : undefined

  if (msg.type === 'select') {
    return db.exec({
      sql: msg.sql,
      bind,
      rowMode: 'object',
      returnValue: 'resultRows',
    })
  }

  db.exec({ sql: msg.sql, bind })

  return {
    rowsAffected: db.changes(),
    // true when any row was inserted, updated or deleted
    changed: db.changes(true) > 0,
    lastInsertId: db.selectValue('SELECT last_insert_rowid()'),
  }
}

// ==================================================
// POOL LOCKING (one tab or worker uses OPFS at a time)
// ==================================================
// The connection stays open between messages. Closing it after every
// message threw away BEGIN TRANSACTION and last_insert_rowid().
// It is released after a short quiet period, never during a transaction.

const IDLE_MS = 250
const STUCK_TRANSACTION_MS = 15000

let releaseLock: (() => void) | null = null
let releaseTimer: ReturnType<typeof setTimeout> | undefined

// Serialize all messages handled by this worker.
let operationQueue: Promise<void> = Promise.resolve()

async function acquirePool(): Promise<void> {
  if (releaseLock) return

  await new Promise<void>((ready, fail) => {
    navigator.locks
      .request(POOL_LOCK, async () => {
        const p = await getPool()
        await p.unpauseVfs()

        // Hold the lock until releasePool() is called
        await new Promise<void>((done) => {
          releaseLock = done
          ready()
        })
      })
      .catch(fail)
  })
}

function releasePool(): void {
  if (!releaseLock) return

  // Closing also rolls back a transaction that was never finished
  for (const name of [...connections.keys()]) closeConnection(name)

  pool.pauseVfs()
  releaseLock()
  releaseLock = null
}

function inTransaction(): boolean {
  return [...connections.values()].some(
    (db) => !sqlite3Module.capi.sqlite3_get_autocommit(db.pointer),
  )
}

function scheduleRelease(): void {
  const delay = inTransaction() ? STUCK_TRANSACTION_MS : IDLE_MS

  releaseTimer = setTimeout(() => {
    operationQueue = operationQueue
      .then(releasePool)
      .catch((error) => console.error('[sqlite worker] release failed', error))
  }, delay)
}

self.onmessage = (event: MessageEvent<Msg>) => {
  const msg = event.data

  operationQueue = operationQueue
    .then(async () => {
      clearTimeout(releaseTimer)
      await acquirePool()

      try {
        const result = await handleMessage(msg)
        self.postMessage({ id: msg.id, result })
      } finally {
        clearTimeout(releaseTimer)
        scheduleRelease()
      }
    })
    .catch((error) => {
      self.postMessage({
        id: msg.id,
        error: error instanceof Error ? error.message : String(error),
      })
    })
}
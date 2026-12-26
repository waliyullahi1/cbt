// The Tauri SQL plugin is imported here only for its types.
// The real plugin is loaded on demand inside loadDatabase().
import type Database from "@tauri-apps/plugin-sql"
import { isTauri } from "@tauri-apps/api/core"
import { isSoftwareActivated } from "~/composables/useSoftwareSecurity"
import { loadDatabase as loadWebDatabase } from "~/utils/web/webSqlite"
import { getIsCopyFinished } from "~/utils/database/databaseCopyState"
import {
  getBundledConnectionString,
  buildConnectionString,
} from "~/utils/database/databaseBootstrap"

type DatabaseName = "cbt.db" | "questions.db" | "lessons.db" | "dictionary.db"
type ContentDatabaseName = "questions.db" | "lessons.db"
type SqlDatabase = Awaited<ReturnType<typeof Database.load>>

// ============================================================
// PLATFORM
// Official Tauri v2 check: true in the desktop and Android apps
// ============================================================

const isTauriApp = () => isTauri()

// Native app: real SQLite through the Tauri plugin.
// Browser / PWA: SQLite WASM.
async function loadDatabase(connectionString: string): Promise<SqlDatabase> {
  if (isTauriApp()) {
    const { default: TauriDatabase } = await import("@tauri-apps/plugin-sql")
    console.info("[database] native SQLite:", connectionString)
    return TauriDatabase.load(connectionString)
  }

  console.info("[database] web SQLite:", connectionString)
  return (await loadWebDatabase(connectionString)) as unknown as SqlDatabase
}

const databaseConnections: Partial<Record<DatabaseName, SqlDatabase>> = {}
const databasePromises: Partial<Record<DatabaseName, Promise<SqlDatabase>>> = {}
const bundledContentConnections: Partial<
  Record<ContentDatabaseName, SqlDatabase>
> = {}
const bundledContentPromises: Partial<
  Record<ContentDatabaseName, Promise<SqlDatabase>>
> = {}

let applicationDatabasesPromise: Promise<void> | null = null
let coreDatabasesPromise: Promise<void> | null = null

// ============================================================
// HELPERS
// ============================================================

async function tableExists(db: any, tableName: string): Promise<boolean> {
  const rows = await db.select(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1`,
    [tableName],
  )
  return rows.length > 0
}

async function columnExists(
  db: any,
  tableName: string,
  columnName: string,
): Promise<boolean> {
  const columns = await db.select(`PRAGMA table_info(${tableName})`)
  return columns.some((column: any) => column.name === columnName)
}

async function addMissingColumns(
  db: any,
  tableName: string,
  columns: Array<[string, string]>,
): Promise<void> {
  for (const [columnName, columnType] of columns) {
    if (await columnExists(db, tableName, columnName)) continue

    console.info(`➕ Adding ${columnName} column to ${tableName}...`)
    await db.execute(
      `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnType}`,
    )
  }
}

async function hasRows(
  db: SqlDatabase,
  table: "questions" | "lessons",
): Promise<boolean> {
  try {
    const rows = await db.select<{ n: number }[]>(
      `SELECT 1 AS n FROM ${table} LIMIT 1`,
    )
    return rows.length > 0
  } catch {
    return false
  }
}

export async function migrateExamAnswers(db: SqlDatabase): Promise<void> {
  const columns = await db.select<{ name: string }[]>(
    "PRAGMA table_info(exam_answers)",
  )
  const columnNames = new Set(columns.map((column) => column.name))

  const migrations: Array<[string, string]> = [
    ["question", "TEXT"],
    ["answer", "TEXT"],
    ["userAnswer", "TEXT"],
    ["isCorrect", "INTEGER"],
    ["timeSpent", "INTEGER"],
    ["bookmarked", "INTEGER"],
  ]

  for (const [columnName, columnType] of migrations) {
    if (columnNames.has(columnName)) continue

    await db.execute(
      `ALTER TABLE exam_answers ADD COLUMN ${columnName} ${columnType}`,
    )

    if (columnName === "answer" && columnNames.has("correctAnswer")) {
      await db.execute(
        `UPDATE exam_answers SET answer = correctAnswer WHERE answer IS NULL`,
      )
    }
  }
}

// ============================================================
// cbt.db
// ============================================================

async function initializeCbtDatabase(db: any) {
  console.log("🔧 Checking cbt.db tables...")

  await db.execute(`
    CREATE TABLE IF NOT EXISTS exam_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      examType TEXT,
      mode TEXT,
      startTime TEXT,
      endTime TEXT,
      total INTEGER DEFAULT 0,
      answered INTEGER DEFAULT 0,
      unanswered INTEGER DEFAULT 0,
      correct INTEGER DEFAULT 0,
      wrong INTEGER DEFAULT 0,
      percentage REAL DEFAULT 0,
      aggregate REAL DEFAULT 0,
      maxAggregate REAL DEFAULT 0,
      duration INTEGER DEFAULT 0,
      durationUsed INTEGER DEFAULT 0,
      timeSpent TEXT,
      speed REAL DEFAULT 0,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS exam_subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      historyId INTEGER,
      subjectId TEXT,
      subjectName TEXT,
      total INTEGER DEFAULT 0,
      answered INTEGER DEFAULT 0,
      correct INTEGER DEFAULT 0,
      wrong INTEGER DEFAULT 0,
      score REAL DEFAULT 0,
      maxScore REAL DEFAULT 0,
      FOREIGN KEY(historyId) REFERENCES exam_history(id) ON DELETE CASCADE
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS exam_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      historyId INTEGER,
      questionId TEXT,
      question TEXT,
      subject TEXT,
      year TEXT,
      text TEXT,
      options TEXT,
      answer TEXT,
      userAnswer TEXT,
      isCorrect INTEGER DEFAULT 0,
      timeSpent INTEGER DEFAULT 0,
      bookmarked INTEGER DEFAULT 0,
      FOREIGN KEY(historyId) REFERENCES exam_history(id) ON DELETE CASCADE
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question_id TEXT NOT NULL UNIQUE,
      exam_type TEXT,
      subject TEXT,
      year TEXT,
      question_number INTEGER,
      question_text TEXT NOT NULL,
      options TEXT,
      correct_answer TEXT,
      explanation TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await migrateExamAnswers(db)

  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_exam_subjects_history ON exam_subjects(historyId)`,
  )
  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_exam_answers_history ON exam_answers(historyId)`,
  )
  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_exam_answers_question ON exam_answers(questionId)`,
  )

  console.log("✅ cbt.db ready")
}

// ============================================================
// questions.db
// ============================================================

async function initializeQuestionsDatabase(db: any) {
  console.log("🔧 Checking questions.db tables...")

  await db.execute(`
    CREATE TABLE IF NOT EXISTS passages (
      passage_id TEXT PRIMARY KEY,
      subject TEXT,
      examType TEXT,
      year INTEGER,
      source TEXT,
      passage_type TEXT,
      title TEXT,
      instruction TEXT,
      passage_text TEXT,
      passage_html TEXT,
      question_count INTEGER
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      examType TEXT,
      subject TEXT,
      year INTEGER,
      section TEXT,
      topic TEXT,
      category TEXT,
      difficulty TEXT,
      question TEXT,
      question_html TEXT,
      options TEXT,
      explanation TEXT,
      options_html TEXT,
      answer TEXT,
      solution TEXT,
      solution_html TEXT,
      imageUrl TEXT,
      hasPassage INTEGER DEFAULT 0,
      passage TEXT,
      passage_html TEXT,
      country TEXT,
      institution TEXT,
      state TEXT,
      source TEXT
    )
  `)

  // Upgrade older databases
  await addMissingColumns(db, "questions", [
    ["examType", "TEXT"],
    ["subject", "TEXT"],
    ["year", "INTEGER"],
    ["section", "TEXT"],
    ["topic", "TEXT"],
    ["category", "TEXT"],
    ["difficulty", "TEXT"],
    ["question", "TEXT"],
    ["question_html", "TEXT"],
    ["options", "TEXT"],
    ["explanation", "TEXT"],
    ["options_html", "TEXT"],
    ["answer", "TEXT"],
    ["solution", "TEXT"],
    ["solution_html", "TEXT"],
    ["imageUrl", "TEXT"],
    ["hasPassage", "INTEGER DEFAULT 0"],
    ["passage", "TEXT"],
    ["passage_html", "TEXT"],
    ["country", "TEXT"],
    ["institution", "TEXT"],
    ["state", "TEXT"],
    ["source", "TEXT"],
    ["topic_original", "TEXT"],
    ["topic_source", "TEXT"],
    ["difficulty_source", "TEXT"],
    ["passage_id", "TEXT"],
    ["section_original", "TEXT"],
    ["qa_flag", "TEXT"],
  ])

  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subject)`,
  )
  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_questions_topic ON questions(topic)`,
  )
  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_questions_year ON questions(year)`,
  )
  await db.execute(
    `CREATE INDEX IF NOT EXISTS idx_questions_examType ON questions(examType)`,
  )

  await db.execute(`
    UPDATE questions
    SET subject = 'english-language'
    WHERE lower(trim(subject)) IN ('english', 'english language', 'english-language')
      AND subject != 'english-language'
  `)

  console.log("✅ questions.db ready")
}

// ============================================================
// lessons.db
// ============================================================

async function initializeLessonsSchema(db: any) {
  console.log("🔧 Checking lessons.db tables...")

  await db.execute(`
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT,
      description TEXT,
      order_index INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await addMissingColumns(db, "subjects", [
    ["order_index", "INTEGER DEFAULT 0"],
    ["description", "TEXT"],
  ])

  await db.execute(`
    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL,
      topic_number INTEGER,
      title TEXT NOT NULL,
      order_index INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    )
  `)

  await addMissingColumns(db, "topics", [["order_index", "INTEGER DEFAULT 0"]])

  await db.execute(`
    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      subject_id TEXT,
      topic_number INTEGER,
      slug TEXT,
      title TEXT NOT NULL,
      summary TEXT,
      blocks TEXT,
      search_text TEXT,
      order_index INTEGER DEFAULT 0,
      teaching_score INTEGER,
      teaching_level TEXT,
      teaching_feedback TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(topic_id) REFERENCES topics(id) ON DELETE CASCADE
    )
  `)

  await addMissingColumns(db, "lessons", [
    ["order_index", "INTEGER DEFAULT 0"],
    ["teaching_score", "INTEGER"],
    ["teaching_level", "TEXT"],
    ["teaching_feedback", "TEXT"],
  ])

  const indexes = [
    "idx_topics_subject ON topics(subject_id)",
    "idx_topics_order ON topics(subject_id, order_index)",
    "idx_lessons_topic ON lessons(topic_id)",
    "idx_lessons_subject ON lessons(subject_id)",
    "idx_lessons_order ON lessons(topic_id, order_index)",
    "idx_lessons_slug ON lessons(slug)",
    "idx_subjects_order ON subjects(order_index)",
  ]

  for (const index of indexes) {
    await db.execute(`CREATE INDEX IF NOT EXISTS ${index}`)
  }

  if (!(await tableExists(db, "lessons_fts"))) {
    await db.execute(`
      CREATE VIRTUAL TABLE lessons_fts
      USING fts5(
        title,
        summary,
        search_text,
        content='lessons',
        content_rowid='rowid'
      )
    `)
  }

  console.log("✅ lessons.db ready")
}

// ============================================================
// dictionary.db
// ============================================================

async function initializeDictionaryDatabase(db: any) {
  await db.select(`
    SELECT word, meaning, part_of_speech, example, has_definition
    FROM dictionary
    LIMIT 0
  `)
  console.info("Bundled dictionary resource is ready")
}

// ============================================================
// OPEN DATABASES
// ============================================================

async function resolveConnectionString(
  connectionString: string,
): Promise<string> {
  if (!isTauriApp()) return connectionString

  const [file, options = ""] = connectionString
    .replace(/^sqlite:/, "")
    .split("?")

  if (!file) {
    throw new Error(`Invalid database connection string: ${connectionString}`)
  }

  return buildConnectionString(file, options)
}

async function openAndInitializeDatabase(
  name: DatabaseName,
  initialize: (db: SqlDatabase) => Promise<void>,
  connectionString = `sqlite:${name}`,
  readOnly = false,
  skipResolve = false,
): Promise<SqlDatabase> {
  if (databaseConnections[name]) {
    return databaseConnections[name]!
  }

  if (!databasePromises[name]) {
    databasePromises[name] = (async () => {
      const mode = readOnly ? "read-only bundled" : "writable application"
      console.info("[database] opening", { database: name, mode })

      try {
        const db = await loadDatabase(
          skipResolve
            ? connectionString
            : await resolveConnectionString(connectionString),
        )

        if (!readOnly) {
          await db.execute("PRAGMA busy_timeout = 10000")

          // WAL is not supported by the browser's storage
          if (isTauriApp()) {
            await db.execute("PRAGMA journal_mode = WAL")
          }

          await db.execute("PRAGMA synchronous = NORMAL")
          await db.execute("PRAGMA foreign_keys = ON")
        }

        await initialize(db)
        databaseConnections[name] = db
        console.info("[database] opened and validated", { database: name, mode })
        return db
      } catch (error) {
        console.error("[database] open or initialization failed", {
          database: name,
          mode,
          error,
        })
        throw new Error(
          `Failed to open or initialize ${name}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    })().catch((error) => {
      delete databasePromises[name]
      throw error
    })
  }

  return databasePromises[name]!
}

async function openBundledContentDatabase(
  name: ContentDatabaseName,
): Promise<SqlDatabase> {
  if (bundledContentConnections[name]) {
    return bundledContentConnections[name]!
  }

  if (!bundledContentPromises[name]) {
    bundledContentPromises[name] = (async () => {
      const connectionString = isTauriApp()
        ? await getBundledConnectionString(name)
        : `sqlite:bundled-${name}?mode=ro`

      const db = await loadDatabase(connectionString)

      if (name === "questions.db") {
        await db.select(`
          SELECT
            id, question, question_html, options, options_html, answer,
            examType, subject, year, section, topic, category, difficulty,
            source, solution, solution_html, imageUrl, hasPassage, passage,
            passage_html, country, institution, state
          FROM questions
          LIMIT 0
        `)

        const counted = await db.select<{ n: number }[]>(
          "SELECT COUNT(*) AS n FROM questions",
        )
        console.info("[database] bundled questions.db rows:", counted[0]?.n)
      } else {
        await db.select(`
          SELECT
            id, topic_id, subject_id, topic_number, slug, title, summary,
            blocks, search_text, order_index, teaching_score,
            teaching_level, teaching_feedback
          FROM lessons
          LIMIT 0
        `)
        await db.select("SELECT rowid FROM lessons_fts LIMIT 0")

        const counted = await db.select<{ n: number }[]>(
          "SELECT COUNT(*) AS n FROM subjects",
        )
        console.info("[database] bundled lessons.db subjects:", counted[0]?.n)
      }

      bundledContentConnections[name] = db
      return db
    })().catch((error) => {
      console.error("[database] bundled database open or validation failed", {
        database: name,
        error,
      })
      delete bundledContentPromises[name]
      throw new Error(
        `Failed to open or validate bundled ${name}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    })
  }

  return bundledContentPromises[name]!
}

// ============================================================
// CHOOSE THE CONTENT DATABASE (questions / lessons)
// ============================================================

async function openContentDatabase(
  name: ContentDatabaseName,
  initialize: (db: SqlDatabase) => Promise<void>,
  table: "questions" | "lessons",
): Promise<SqlDatabase> {
  const native = isTauriApp()
  const activated = isSoftwareActivated()
  console.info("[platform]", { database: name, native, activated })

  if (!activated || (!native && !getIsCopyFinished())) {
    console.info(`[database] ${name}: using the bundled copy`)
    return openBundledContentDatabase(name)
  }

  const writable = await openAndInitializeDatabase(name, initialize)

  if (native && !(await hasRows(writable, table))) {
    console.info(`[database] ${name}: writable copy is empty, using the bundled copy`)
    return openBundledContentDatabase(name)
  }

  return writable
}

// ============================================================
// PUBLIC FUNCTIONS
// ============================================================

function getInitializedDatabase(name: DatabaseName): Promise<SqlDatabase> {
  const db = databaseConnections[name]
  if (!db) {
    throw new Error(
      `${name} has not been initialized. Initialize application databases during startup first.`,
    )
  }
  return Promise.resolve(db)
}

export function getDB(): Promise<SqlDatabase> {
  return getInitializedDatabase("cbt.db")
}

export function getQuestionsDB(): Promise<SqlDatabase> {
  return openContentDatabase(
    "questions.db",
    initializeQuestionsDatabase,
    "questions",
  )
}

export function getLessonsDB(): Promise<SqlDatabase> {
  return openContentDatabase("lessons.db", initializeLessonsSchema, "lessons")
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms / 1000}s`)),
      ms,
    )
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

export async function getDictDB(): Promise<SqlDatabase> {
  const connectionString = isTauriApp()
    ? await withTimeout(
        getBundledConnectionString("dictionary.db"),
        60_000,
        "Preparing the dictionary file",
      )
    : "sqlite:bundled-dictionary.db?mode=ro"

  return withTimeout(
    openAndInitializeDatabase(
      "dictionary.db",
      initializeDictionaryDatabase,
      connectionString,
      true,
      true,
    ),
    30_000,
    "Opening the dictionary database",
  )
}

export async function initializeDatabase(): Promise<void> {
  await openAndInitializeDatabase("cbt.db", initializeCbtDatabase)
}

export async function initializeLessonsDatabase(): Promise<void> {
  await getLessonsDB()
}

export function initializeDatabases(
  options: { includeContent?: boolean } = {},
): Promise<void> {
  const includeContent = options.includeContent ?? true

  if (!coreDatabasesPromise) {
    coreDatabasesPromise = initializeDatabase().catch((error) => {
      coreDatabasesPromise = null
      throw error
    })
  }

  if (!includeContent) return coreDatabasesPromise

  if (!applicationDatabasesPromise) {
    applicationDatabasesPromise = (async () => {
      await coreDatabasesPromise
      await getDictDB()
      await getLessonsDB()
      await getQuestionsDB()
    })().catch((error) => {
      applicationDatabasesPromise = null
      throw error
    })
  }

  return applicationDatabasesPromise
}

export async function debugCBTDatabaseLocation() {
  const db = await getDB()
  const result = await db.select("PRAGMA database_list")
  console.log("📍 CBT DATABASE LOCATION:", JSON.stringify(result, null, 2))
  return result
}

export async function debugDatabases() {
  const databases = [
    { name: "cbt.db", db: await getDB() },
    { name: "questions.db", db: await getQuestionsDB() },
    { name: "lessons.db", db: await getLessonsDB() },
    { name: "dictionary.db", db: await getDictDB() },
  ]

  for (const database of databases) {
    const result = await database.db.select("PRAGMA database_list")
    console.log(`📍 ${database.name}:`, JSON.stringify(result, null, 2))
  }
}
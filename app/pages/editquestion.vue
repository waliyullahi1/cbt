<script setup>
/**
 * QuestionBank.vue  —  website version (script + template + style in one file)
 *
 * NEW IN THIS VERSION
 *  - "+ Subject" button (top bar and end of the subject tabs): create a new subject
 *    (for example "Literature in English", year 2027). A subject exists in the database only
 *    once it has a question, so after you create it the "Add question" box opens straight away.
 *  - "+" button on EVERY subject tab, plus a "+ Question" button on the question card:
 *    add a new question to that subject.
 *  - New questions copy section / topic / year / passage_id from the last question of the
 *    subject, so adding many questions of the same novel is quick.
 *  - A new id is generated for you (the next one after the highest 24-character id).
 *  - question_html, options_html, solution_html and explanation.questionId are filled in
 *    for you when they are empty.
 *
 * HOW TO SAVE YOUR WORK  (read this)
 *  1. Edit / add / delete questions. Every change is written to the database in memory
 *     and autosaved to THIS BROWSER (IndexedDB) a moment later, so a refresh is safe.
 *  2. A website cannot overwrite files on your server. When you are finished click
 *     "Download DB" (top bar), then REPLACE  public/db/questions.db  with the downloaded file.
 *  3. The search index (questions_fts) cannot be updated in the browser. After you replace
 *     the file, rebuild it once (Python, DB Browser, or your Tauri/native code):
 *         INSERT INTO questions_fts(questions_fts) VALUES('rebuild');
 *
 * WHY THIS VERSION DOES NOT CRASH
 *  - The database has FTS5 triggers, but sql.js has no FTS5. The triggers are switched off while
 *    you edit and put back on export, so saving works and the downloaded file keeps its structure.
 *  - Autosave is debounced (waits until you stop editing) and never runs twice at once, so the
 *    36 MB file is not exported on every keystroke.
 *  - Question lists use shallow reactivity, so thousands of rows with big HTML do not get wrapped
 *    in Vue proxies.
 *  - Search is debounced, every database call is in try/catch, and a failed save rolls back.
 *
 * Setup
 *  1. npm i sql.js
 *  2. Put your database at  public/db/questions.db
 *
 * renderMath is used automatically if your project defines it, otherwise plain HTML is shown.
 */
import {
  ref,
  shallowRef,
  shallowReactive,
  reactive,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
} from "vue"
import initSqlJs from "sql.js"
import sqlWasmUrl from "sql.js/dist/sql-wasm.wasm?url"

// ==========================================
// CONFIG  (the only things you may need to change)
// ==========================================

const DB_URL = "/db/questions.db" // file inside /public/db
const WASM_URL = sqlWasmUrl // comes from node_modules, nothing to copy
const IDB_NAME = "question-bank" // where the browser copy is autosaved
const TILES_PER_PAGE = 100 // question numbers shown at once in the navigator
const BULK_CHUNK = 100 // questions per batch in "Edit all"
const AUTOSAVE_DELAY = 1500 // ms to wait after the last edit before autosaving
const SEARCH_DELAY = 250 // ms to wait after typing before filtering
const JSON_COLUMNS = ["options", "options_html", "explanation"] // stored as JSON text

const NEW_SUBJECT_YEAR = 2027 // year suggested when you create a new subject
const DEFAULT_EXAM_TYPE = "jamb" // exam type suggested when you create a new subject

// fields copied from the last question of a subject into every new question
const CARRY_COLUMNS = [
  "examType",
  "year",
  "section",
  "topic",
  "category",
  "difficulty",
  "source",
  "country",
  "hasPassage",
  "passage_id",
  "topic_original",
  "topic_source",
  "difficulty_source",
]

// ==========================================
// SMALL HELPERS
// ==========================================

const tryParse = (value) => {
  if (typeof value !== "string") return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

const pretty = (value) => JSON.stringify(value, null, 2)

const prettySubject = (name) =>
  String(name || "unknown")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())

// "Literature in English" -> "literature-in-english"
const slugify = (text) =>
  String(text || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

const isPlainObject = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value)

// render HTML / math without ever breaking the page
const safeRender = (value) => {
  if (value === null || value === undefined || value === "") return ""
  try {
    return typeof renderMath === "function"
      ? renderMath(String(value))
      : String(value)
  } catch (error) {
    console.error("renderMath failed:", error)
    return String(value)
  }
}

// options column -> { a: "text", b: "text" } with empty values removed
const parseOptions = (raw) => {
  const parsed = tryParse(raw)
  if (!isPlainObject(parsed)) return {}
  return Object.fromEntries(
    Object.entries(parsed).filter(([, v]) => v !== null && v !== "")
  )
}

// adds the helper fields used by the screen (they start with "_" and are never saved)
const prepare = (row) => {
  row._opts = parseOptions(row.options)
  const exp = tryParse(row.explanation)
  row._exp = exp && typeof exp === "object" ? exp : null
  return row
}

const quoteName = (name) => `"${String(name).replace(/"/g, '""')}"`

// A real SQLite file starts with the text "SQLite format 3".
const assertSqlite = (bytes, label) => {
  const header = new TextDecoder().decode(bytes.slice(0, 15))
  if (header !== "SQLite format 3") {
    throw new Error(
      `${label} is not a SQLite database (wrong path or wrong file?)`
    )
  }
}

// ==========================================
// BROWSER STORAGE  (autosave copy of the database)
// ==========================================

const idbOpen = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore("files")
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const idbRun = async (mode, fn) => {
  const conn = await idbOpen()
  try {
    return await new Promise((resolve, reject) => {
      const tx = conn.transaction("files", mode)
      const req = fn(tx.objectStore("files"))
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error || new Error("Browser storage was aborted"))
    })
  } finally {
    conn.close() // never leave connections open
  }
}

const idbGet = () => idbRun("readonly", (s) => s.get("db"))
const idbPut = (bytes) => idbRun("readwrite", (s) => s.put(bytes, "db"))
const idbClear = () => idbRun("readwrite", (s) => s.delete("db"))

// ==========================================
// DATA LAYER  (SQLite in the browser via sql.js)
// ==========================================

let SQL = null
let db = null
const knownColumns = ref(new Set())
const dirty = ref(false) // browser copy differs from public/db/questions.db
const source = ref("") // "browser copy" | "original file" | "opened file"

// ---- FTS5 fix -------------------------------------------------------------
// questions.db has an FTS5 search table plus triggers (questions_ai / _au / _ad) that run on
// every INSERT / UPDATE / DELETE. sql.js has no FTS5, so those triggers make every save fail
// with "no such module: fts5". We switch them off while editing and put them back on export.
let ftsTriggers = []

const detachFts = () => {
  ftsTriggers = select(
    "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql LIKE '%_fts%'"
  )
  for (const t of ftsTriggers) {
    db.run(`DROP TRIGGER IF EXISTS ${quoteName(t.name)}`)
  }
}

// every export (autosave and download) goes through here so the file always keeps its triggers
const exportBytes = () => {
  for (const t of ftsTriggers) db.run(t.sql)
  try {
    return db.export()
  } finally {
    for (const t of ftsTriggers) {
      try {
        db.run(`DROP TRIGGER IF EXISTS ${quoteName(t.name)}`)
      } catch (error) {
        console.error("Could not detach trigger:", error)
      }
    }
  }
}

const select = (sql, params = []) => {
  const stmt = db.prepare(sql)
  try {
    stmt.bind(params)
    const out = []
    while (stmt.step()) out.push(stmt.getAsObject())
    return out
  } finally {
    stmt.free()
  }
}

const fetchSubjects = () =>
  select(
    "SELECT COALESCE(subject, 'unknown') AS name, COUNT(*) AS count FROM questions GROUP BY 1 ORDER BY 1"
  )

const fetchQuestions = (subject) =>
  select(
    "SELECT * FROM questions WHERE COALESCE(subject, 'unknown') = ? ORDER BY rowid",
    [subject]
  )

const fetchPassages = () => {
  try {
    const found = select("SELECT * FROM passages")
    return Object.fromEntries(found.map((r) => [r.passage_id, r]))
  } catch {
    return {} // no passages table, that is fine
  }
}

const fetchColumns = () =>
  new Set(select("PRAGMA table_info(questions)").map((c) => c.name))

const writeChanges = (id, changes) => {
  const columns = Object.keys(changes)
  if (!columns.length) return
  const sets = columns.map((col) => `${quoteName(col)} = ?`).join(", ")
  db.run(`UPDATE questions SET ${sets} WHERE id = ?`, [
    ...columns.map((col) => changes[col] ?? null),
    id,
  ])
}

const insertRow = (values) => {
  const columns = Object.keys(values)
  db.run(
    `INSERT INTO questions (${columns.map(quoteName).join(", ")}) VALUES (${columns
      .map(() => "?")
      .join(", ")})`,
    columns.map((col) => values[col] ?? null)
  )
}

const removeRow = (id) => db.run("DELETE FROM questions WHERE id = ?", [id])

// next free id: one more than the highest 24-character hex id (…0dc -> …0dd)
const nextId = () => {
  try {
    const last = select(
      "SELECT id FROM questions WHERE length(id) = 24 ORDER BY id DESC LIMIT 1"
    )[0]?.id

    if (last && /^[0-9a-f]{24}$/i.test(last)) {
      let n = BigInt("0x" + last)
      for (let i = 0; i < 1000; i++) {
        n += 1n
        const id = n.toString(16).padStart(24, "0")
        if (!select("SELECT 1 FROM questions WHERE id = ?", [id]).length) return id
      }
    }
  } catch (error) {
    console.warn("Could not build the next id:", error)
  }
  return `new-${Date.now()}`
}

// ==========================================
// STATE
// ==========================================

const subjects = ref([]) // subjects that have at least one question in the database
const pendingSubjects = ref([]) // new subjects that have no question yet
const subjectDefaults = {} // name -> { year, examType } chosen in the "New subject" box
const activeSubject = ref("")
const cache = shallowReactive({}) // subject -> rows (arrays are REPLACED, never mutated in place)
const passages = shallowRef({})
const loading = ref(true)
const loadError = ref("")
const ready = ref(false)
const toast = ref("")

const search = ref("") // the value actually used for filtering
const searchInput = ref("") // what you type (debounced into `search`)
const onlyReview = ref(false)

const index = ref(0) // position inside the filtered list
const navPage = ref(0)
const showNav = ref(false) // mobile navigator
const jumpTo = ref("")

// every subject tab: database subjects first, then new empty ones
const allSubjects = computed(() => [
  ...subjects.value,
  ...pendingSubjects.value.map((name) => ({ name, count: 0 })),
])

const rows = computed(() => cache[activeSubject.value] || [])

const list = computed(() => {
  const term = search.value.trim().toLowerCase()

  return rows.value.filter((row) => {
    if (onlyReview.value && !row._exp?.needsReview) return false
    if (!term) return true

    return (
      String(row.question || "").toLowerCase().includes(term) ||
      String(row.id || "").toLowerCase().includes(term) ||
      String(row.topic || "").toLowerCase().includes(term)
    )
  })
})

const current = computed(() => list.value[index.value] || null)
const reviewCount = computed(
  () => rows.value.filter((row) => row._exp?.needsReview).length
)
const totalAll = computed(() =>
  subjects.value.reduce((sum, s) => sum + (s.count || 0), 0)
)

const tileStart = computed(() => navPage.value * TILES_PER_PAGE)
const tiles = computed(() =>
  list.value.slice(tileStart.value, tileStart.value + TILES_PER_PAGE)
)
const navPageCount = computed(() =>
  Math.max(1, Math.ceil(list.value.length / TILES_PER_PAGE))
)

// debounce the search box so typing never freezes the page
let searchTimer = null
watch(searchInput, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (search.value = value), SEARCH_DELAY)
})

// ==========================================
// SAVING  (debounced autosave + download)
// ==========================================

const saveState = ref("idle") // "idle" | "waiting" | "saving" | "saved" | "failed"
const needsDownload = ref(false) // edits exist that are not in a downloaded file yet

let autosaveTimer = null
let saving = false
let saveAgain = false

// writes the browser copy. Never runs twice at once: if edits arrive while a save is
// running, it simply runs one more time afterwards.
const saveNow = async () => {
  clearTimeout(autosaveTimer)
  autosaveTimer = null

  if (!db) return
  if (saving) {
    saveAgain = true
    return
  }

  saving = true
  saveState.value = "saving"
  try {
    do {
      saveAgain = false
      await idbPut(exportBytes())
    } while (saveAgain)
    dirty.value = true
    saveState.value = "saved"
  } catch (error) {
    console.error("Autosave failed:", error)
    saveState.value = "failed"
    showToast("Browser autosave failed. Click Download DB now so you do not lose your edits.")
  } finally {
    saving = false
  }
}

// call this after ANY change to the database
const markChanged = () => {
  dirty.value = true
  needsDownload.value = true
  saveState.value = "waiting"
  clearTimeout(autosaveTimer)
  autosaveTimer = setTimeout(saveNow, AUTOSAVE_DELAY)
}

const downloadDb = () => {
  if (!db) return
  try {
    const blob = new Blob([exportBytes()], { type: "application/x-sqlite3" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "questions.db"
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000) // free the memory later
    needsDownload.value = false
    showToast("Downloaded. Now replace public/db/questions.db with this file.")
  } catch (error) {
    console.error("Download failed:", error)
    showToast("Could not create the download: " + (error.message || error))
  }
}

// ==========================================
// DATABASE LOADING
// ==========================================

const clearCache = () => Object.keys(cache).forEach((key) => delete cache[key])

const refreshSubjects = () => {
  subjects.value = fetchSubjects()
  // a new subject stops being "pending" as soon as it has a question
  pendingSubjects.value = pendingSubjects.value.filter(
    (name) => !subjects.value.some((s) => s.name === name)
  )
}

const openFromBytes = async (bytes, label) => {
  // stop early with a clear message if this is not a SQLite file
  assertSqlite(bytes, label)

  if (!SQL) SQL = await initSqlJs({ locateFile: () => WASM_URL })
  if (db) db.close()
  db = new SQL.Database(bytes)
  detachFts() // see the "FTS5 fix" note above

  knownColumns.value = fetchColumns()
  if (!knownColumns.value.has("id")) {
    throw new Error('The "questions" table needs an "id" column.')
  }

  passages.value = fetchPassages()
  clearCache()
  refreshSubjects()
  source.value = label
  ready.value = true
  loadError.value = ""

  const keep = allSubjects.value.find((s) => s.name === activeSubject.value)
  await selectSubject(keep ? keep.name : allSubjects.value[0]?.name)
}

const fetchOriginal = async () => {
  const res = await fetch(DB_URL, { cache: "no-store" })

  if (!res.ok) {
    throw new Error(`Could not download ${DB_URL} (HTTP ${res.status})`)
  }

  const bytes = new Uint8Array(await res.arrayBuffer())
  assertSqlite(bytes, DB_URL)

  return bytes
}

const boot = async () => {
  loading.value = true
  loadError.value = ""
  try {
    let saved = null
    try {
      saved = await idbGet()
    } catch (error) {
      console.warn("No browser copy:", error)
    }

    if (saved) {
      await openFromBytes(new Uint8Array(saved), "browser copy")
      dirty.value = true
      needsDownload.value = true
      saveState.value = "saved"
    } else {
      await openFromBytes(await fetchOriginal(), "original file")
      dirty.value = false
      needsDownload.value = false
      saveState.value = "idle"
    }
  } catch (error) {
    console.error("Could not open the database:", error)
    loadError.value = `Could not open the database. ${error.message || error}`
  } finally {
    loading.value = false
  }
}

const openFile = async (event) => {
  const file = event.target.files?.[0]
  if (!file) return

  loading.value = true
  try {
    await openFromBytes(new Uint8Array(await file.arrayBuffer()), "opened file")
    needsDownload.value = false
    await saveNow()
  } catch (error) {
    loadError.value = "Could not read that file: " + (error.message || error)
  } finally {
    loading.value = false
    event.target.value = ""
  }
}

const resetToOriginal = async () => {
  try {
    clearTimeout(autosaveTimer)
    await idbClear()
    pendingSubjects.value = []
    await openFromBytes(await fetchOriginal(), "original file")
    dirty.value = false
    needsDownload.value = false
    saveState.value = "idle"
    showToast("Restored the original questions.db.")
  } catch (error) {
    showToast("Could not reset: " + (error.message || error))
  }
}

// ==========================================
// NAVIGATION
// ==========================================

const goTo = (i) => {
  if (!list.value.length) return
  index.value = Math.min(Math.max(0, i), list.value.length - 1)
  navPage.value = Math.floor(index.value / TILES_PER_PAGE)
  showNav.value = false
}

const previous = () => goTo(index.value - 1)
const next = () => goTo(index.value + 1)

const jump = () => {
  const n = parseInt(jumpTo.value, 10)
  if (Number.isFinite(n)) goTo(n - 1)
  jumpTo.value = ""
}

watch([activeSubject, search, onlyReview], () => {
  index.value = 0
  navPage.value = 0
})

const selectSubject = async (name) => {
  if (!name) return
  activeSubject.value = name
  if (cache[name]) return

  try {
    cache[name] = fetchQuestions(name).map(prepare) // a new subject gives []
  } catch (error) {
    console.error("Could not load questions:", error)
    loadError.value = "Could not load questions for this subject."
  }
}

// ==========================================
// DISPLAY HELPERS
// ==========================================

const isCorrect = (key) =>
  !!current.value &&
  String(key).toLowerCase() === String(current.value.answer || "").toLowerCase()

const explanationText = computed(() => {
  const q = current.value
  if (!q) return ""
  return q._exp?.simplifiedExplanation || q._exp?.explanation || q.solution || ""
})

const passageInfo = computed(() => {
  const q = current.value
  if (!q) return null

  const p = q.passage_id ? passages.value[q.passage_id] : null
  const html = q.passage_html || q.passage || p?.passage_html || p?.passage_text || ""
  const title = p?.title || ""
  const instruction = p?.instruction || ""

  if (!html && !title && !instruction) return null
  return { html, title, instruction }
})

const tileClass = (row, i) => {
  const isCurrent = tileStart.value + i === index.value

  if (isCurrent) return "bg-white text-[#0A6CFF] ring-2 ring-[#0A6CFF]"
  if (row._exp?.needsReview) return "bg-amber-100 text-amber-800 hover:bg-amber-200"
  return "bg-blue-100 text-[#0B2F6B] hover:bg-blue-200"
}

const saveLabel = computed(() => {
  switch (saveState.value) {
    case "waiting":
      return "Unsaved changes…"
    case "saving":
      return "Saving to browser…"
    case "saved":
      return "Saved in this browser ✓"
    case "failed":
      return "Browser save FAILED — download now"
    default:
      return ""
  }
})

let toastTimer = null
function showToast(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ""), 4500)
}

// ==========================================
// CONFIRM DIALOG  (used by delete and reset)
// ==========================================

const confirmBox = reactive({
  open: false,
  title: "",
  text: "",
  label: "",
  action: null,
})

const ask = (title, text, label, action) => {
  Object.assign(confirmBox, { open: true, title, text, label, action })
}

const runConfirm = async () => {
  const action = confirmBox.action
  confirmBox.open = false
  if (action) await action()
}

// ==========================================
// DELETE
// ==========================================

const askDeleteCurrent = () => {
  const q = current.value
  if (!q) return
  ask(
    "Delete this question?",
    `Question ${index.value + 1} (id ${q.id}) will be removed from the database. This cannot be undone, but "Reset" restores the original file.`,
    "Delete question",
    () => deleteCurrent(q.id)
  )
}

const deleteCurrent = async (id) => {
  try {
    removeRow(id)
    const subject = activeSubject.value
    cache[subject] = (cache[subject] || []).filter((r) => r.id !== id)

    markChanged()
    refreshSubjects()

    if (!subjects.value.find((s) => s.name === subject)) {
      // that was the last question of the subject: keep it as an empty tab so you can add more
      pendingSubjects.value = [...pendingSubjects.value, subject]
      cache[subject] = []
    }

    goTo(Math.min(index.value, list.value.length - 1))
    showToast("Question deleted.")
  } catch (error) {
    console.error("Delete failed:", error)
    showToast("Could not delete: " + (error.message || error))
  }
}

const askReset = () =>
  ask(
    "Discard all your changes?",
    "The browser copy is thrown away and public/db/questions.db is loaded again. Download the DB first if you want to keep your edits.",
    "Discard changes",
    resetToOriginal
  )

// ==========================================
// JSON EDITOR  (one question, many, or a new one)
// ==========================================

const editor = reactive({
  open: false,
  mode: "one", // "one" | "many" | "add"
  text: "",
  error: "",
  busy: false,
  chunk: 0,
})

// row -> plain object, with the JSON columns opened up so you can edit them
const toEditable = (row) => {
  const out = {}
  for (const [key, value] of Object.entries(row)) {
    if (key.startsWith("_")) continue
    out[key] =
      JSON_COLUMNS.includes(key) && typeof value === "string"
        ? tryParse(value)
        : value
  }
  return out
}

// value used to decide if a field really changed
const canon = (col, value) =>
  JSON_COLUMNS.includes(col)
    ? JSON.stringify(tryParse(value) ?? null)
    : value ?? null

// value that is written to SQLite
const serialize = (col, value) =>
  value !== null && typeof value === "object"
    ? JSON.stringify(value)
    : typeof value === "boolean"
      ? Number(value)
      : value

const chunkCount = computed(() =>
  Math.max(1, Math.ceil(list.value.length / BULK_CHUNK))
)

const loadChunk = () => {
  const start = editor.chunk * BULK_CHUNK
  editor.text = pretty(list.value.slice(start, start + BULK_CHUNK).map(toEditable))
  editor.error = ""
}

// A blank question for the active subject.
// It copies section / topic / year / passage_id from the last question of the subject.
const newTemplate = () => {
  const out = {}
  for (const col of knownColumns.value) out[col] = null

  const subject = activeSubject.value
  const last = rows.value[rows.value.length - 1]
  const defaults = subjectDefaults[subject]

  if (last) {
    for (const col of CARRY_COLUMNS) {
      if (col in out && last[col] !== undefined) out[col] = last[col]
    }
  } else {
    if ("examType" in out) out.examType = defaults?.examType || DEFAULT_EXAM_TYPE
    if ("year" in out) out.year = defaults?.year ?? NEW_SUBJECT_YEAR
    if ("difficulty" in out) out.difficulty = "medium"
    if ("country" in out) out.country = "NG"
  }

  out.id = nextId()
  if ("subject" in out) out.subject = subject
  if ("question" in out) out.question = ""
  if ("options" in out) out.options = { a: "", b: "", c: "", d: "" }
  if ("answer" in out) out.answer = "a"
  if ("solution" in out) out.solution = ""
  if ("explanation" in out) {
    out.explanation = {
      questionId: out.id,
      explanation: "",
      simplifiedExplanation: "",
      commonMistakes: [],
      solutionImageUrl: null,
      sourceType: "manual",
      confidence: 1,
      needsReview: false,
    }
  }
  return out
}

const openEditOne = () => {
  if (!current.value) return
  editor.mode = "one"
  editor.text = pretty(toEditable(current.value))
  editor.error = ""
  editor.open = true
}

const openEditMany = () => {
  if (!list.value.length) return
  editor.mode = "many"
  editor.chunk = Math.floor(index.value / BULK_CHUNK)
  loadChunk()
  editor.open = true
}

const openAdd = () => {
  if (!activeSubject.value) {
    showToast("Create or select a subject first.")
    return
  }
  editor.mode = "add"
  editor.text = pretty([newTemplate()])
  editor.error = ""
  editor.open = true
}

// the "+" next to each subject tab
const addToSubject = async (name) => {
  await selectSubject(name)
  openAdd()
}

watch(
  () => editor.chunk,
  () => {
    if (editor.open && editor.mode === "many") loadChunk()
  }
)

const closeEditor = () => {
  editor.open = false
  editor.error = ""
}

const formatEditor = () => {
  try {
    editor.text = pretty(JSON.parse(editor.text))
    editor.error = ""
  } catch (error) {
    editor.error = "Invalid JSON: " + error.message
  }
}

const resetEditor = () => {
  if (editor.mode === "one") openEditOne()
  else if (editor.mode === "add") openAdd()
  else loadChunk()
}

const editorTitle = computed(() => {
  if (editor.mode === "one") return `Edit question ${index.value + 1}`
  if (editor.mode === "add") return `Add question · ${prettySubject(activeSubject.value)}`
  return `Edit all · ${prettySubject(activeSubject.value)}`
})

// fills the fields you would otherwise have to type twice
const lowerKeys = (value) =>
  Object.fromEntries(Object.entries(value).map(([k, v]) => [k.trim().toLowerCase(), v]))

const fillDerived = (item) => {
  const out = { ...item }
  const has = (col) => knownColumns.value.has(col)

  const opts = tryParse(out.options)
  const cleanOpts = isPlainObject(opts)
    ? Object.fromEntries(
        Object.entries(lowerKeys(opts)).filter(([, v]) => v !== null && String(v).trim() !== "")
      )
    : null

  if (cleanOpts) out.options = cleanOpts
  if (has("options_html") && !out.options_html && cleanOpts) out.options_html = cleanOpts
  if (has("question_html") && !out.question_html && out.question) out.question_html = out.question
  if (has("solution_html") && !out.solution_html && out.solution) out.solution_html = out.solution
  const optsHtml = tryParse(out.options_html)
  if (isPlainObject(optsHtml)) out.options_html = lowerKeys(optsHtml)
  if (typeof out.answer === "string") out.answer = out.answer.trim().toLowerCase()

  const exp = tryParse(out.explanation)
  if (isPlainObject(exp)) {
    const filled = { ...exp, questionId: out.id }
    if (out.solution && !filled.explanation && !filled.simplifiedExplanation) {
      filled.explanation = out.solution
      filled.simplifiedExplanation = out.solution
    }
    out.explanation = filled
  }

  return out
}

// Add mode accepts one object or an array of any size.
// All questions are saved together, or none if any of them has a problem.
const saveNew = async (data) => {
  const rawItems = Array.isArray(data) ? data : [data]
  if (!rawItems.length) {
    editor.error = "The array is empty."
    return
  }

  // ---- pass 1: check everything, write nothing ----
  const items = []
  const problems = []

  rawItems.forEach((raw, position) => {
    const label = `Item ${position + 1}`
    if (!isPlainObject(raw)) {
      problems.push(`${label}: expected a JSON object.`)
      return
    }

    const item = fillDerived(raw)
    // the "subject" in the pasted JSON is ignored: the open subject is used
    if (knownColumns.value.has("subject")) item.subject = activeSubject.value
    const unknown = Object.keys(item).filter((col) => !knownColumns.value.has(col))
    if (unknown.length) problems.push(`${label}: unknown field "${unknown.join('", "')}".`)

    if (!String(item.question ?? "").trim()) problems.push(`${label}: "question" is empty.`)

    if (item.options !== null && item.options !== undefined) {
      const opts = tryParse(item.options)
      if (!isPlainObject(opts)) {
        problems.push(`${label}: "options" must be an object like {"a": "...", "b": "..."}.`)
      } else {
        const keys = Object.keys(opts)
        if (keys.length < 2) problems.push(`${label}: fill in at least two options.`)
        if (item.answer && !keys.includes(String(item.answer))) {
          problems.push(`${label}: answer "${item.answer}" is empty or missing in options.`)
        }
      }
    }

    items.push(item)
  })

  if (problems.length) {
    const more = problems.length > 20 ? `\n…and ${problems.length - 20} more.` : ""
    editor.error = problems.slice(0, 20).join("\n") + more
    return
  }

  // ---- pass 2: insert in one transaction ----
  editor.busy = true
  try {
    const added = []
    let replaced = 0

    db.run("BEGIN")
    try {
      for (const item of items) {
        const taken = (id) => select("SELECT 1 FROM questions WHERE id = ?", [id]).length > 0
        let id = item.id

        // missing id, or already used (in the database or earlier in this paste)
        if (id === null || id === undefined || id === "" || taken(id)) {
          if (id) replaced++
          id = nextId()
          for (let n = 1; taken(id); n++) id = `new-${Date.now()}-${n}`
        }

        item.id = id
        const exp = tryParse(item.explanation)
        if (isPlainObject(exp)) item.explanation = { ...exp, questionId: id }

        const values = {}
        for (const [col, value] of Object.entries(item)) {
          if (value !== null && value !== undefined) values[col] = serialize(col, value)
        }

        insertRow(values)
        added.push(values)
      }
      db.run("COMMIT")
    } catch (error) {
      try {
        db.run("ROLLBACK")
      } catch {
        /* nothing to roll back */
      }
      throw error
    }

    markChanged()

    for (const values of added) {
      const subject = values.subject || "unknown"
      if (!cache[subject]) continue
      const fresh = {}
      for (const col of knownColumns.value) fresh[col] = values[col] ?? null
      cache[subject] = [...cache[subject], prepare(fresh)]
    }
    refreshSubjects()

    searchInput.value = ""
    search.value = ""
    onlyReview.value = false

    const target = added[0].subject || "unknown"
    await selectSubject(target)
    const firstNew = (cache[target] || []).findIndex((r) => r.id === added[0].id)
    goTo(Math.max(0, firstNew))

    editor.open = false
    showToast(
      `Added ${added.length} question${added.length === 1 ? "" : "s"}.` +
        (replaced ? ` ${replaced} got a new id.` : "")
    )
  } catch (error) {
    console.error("Add failed:", error)
    editor.error = "Nothing was saved. Error: " + (error?.message || error)
  } finally {
    editor.busy = false
  }
}

const saveEditor = async () => {
  editor.error = ""

  let data
  try {
    data = JSON.parse(editor.text)
  } catch (error) {
    editor.error = "Invalid JSON: " + error.message
    return
  }

  if (editor.mode === "add") return saveNew(data)

  const items = editor.mode === "one" ? [data] : data

  if (!Array.isArray(items) || items.some((x) => !isPlainObject(x))) {
    editor.error =
      editor.mode === "one"
        ? "Expected one JSON object."
        : "Expected a JSON array of question objects."
    return
  }

  // ---- pass 1: validate everything, write nothing yet ----
  const byId = new Map(rows.value.map((row) => [row.id, row]))
  const plan = []
  const problems = []

  items.forEach((item, position) => {
    const label = `Item ${position + 1}`
    const row = byId.get(item.id)

    if (!row) {
      problems.push(`${label}: id "${item.id}" is not in this subject (the id cannot be changed).`)
      return
    }

    if (editor.mode === "one" && row.id !== current.value?.id) {
      problems.push("The id must stay the same as the question you opened.")
      return
    }

    const changes = {}

    for (const col of Object.keys(item)) {
      if (col === "id") continue

      if (!knownColumns.value.has(col)) {
        problems.push(`${label}: unknown field "${col}".`)
        continue
      }

      if (canon(col, item[col]) !== canon(col, row[col])) {
        changes[col] = serialize(col, item[col])
      }
    }

    if ("options" in changes) {
      const opts = tryParse(changes.options)
      if (!isPlainObject(opts)) {
        problems.push(`${label}: "options" must be an object like {"a": "...", "b": "..."}.`)
      }
    }

    if (Object.keys(changes).length) plan.push({ row, changes })
  })

  if (problems.length) {
    editor.error = problems.slice(0, 8).join("\n")
    return
  }

  if (!plan.length) {
    editor.open = false
    showToast("Nothing changed.")
    return
  }

  // ---- pass 2: write (one SQLite transaction, all or nothing) ----
  editor.busy = true

  try {
    db.run("BEGIN")
    try {
      for (const { row, changes } of plan) writeChanges(row.id, changes)
      db.run("COMMIT")
    } catch (error) {
      try {
        db.run("ROLLBACK")
      } catch {
        /* nothing to roll back */
      }
      throw error
    }

    // replace the changed rows with fresh copies (the lists use shallow reactivity)
    const fresh = new Map()
    let moved = false
    for (const { row, changes } of plan) {
      fresh.set(row.id, prepare({ ...row, ...changes }))
      if ("subject" in changes) moved = true
    }
    const subject = activeSubject.value
    cache[subject] = cache[subject].map((r) => fresh.get(r.id) || r)

    markChanged()

    if (moved) {
      // a question changed subject: reload the lists
      clearCache()
      refreshSubjects()
      await selectSubject(
        allSubjects.value.find((s) => s.name === subject)?.name ||
          allSubjects.value[0]?.name
      )
    }

    editor.open = false
    showToast(`Saved ${plan.length} question${plan.length === 1 ? "" : "s"}.`)
  } catch (error) {
    console.error("Save failed:", error)
    editor.error = "Nothing was saved. Error: " + (error?.message || error)
  } finally {
    editor.busy = false
  }
}

// ==========================================
// NEW SUBJECT
// ==========================================
// A subject is just the "subject" value on its questions, so it appears in the database only
// when its first question is saved. This box creates the tab and opens "Add question".

const subjectBox = reactive({
  open: false,
  name: "",
  year: NEW_SUBJECT_YEAR,
  examType: DEFAULT_EXAM_TYPE,
  error: "",
})

const subjectSlug = computed(() => slugify(subjectBox.name))

const openSubjectBox = () => {
  Object.assign(subjectBox, {
    open: true,
    name: "",
    year: NEW_SUBJECT_YEAR,
    examType: DEFAULT_EXAM_TYPE,
    error: "",
  })
}

const createSubject = async () => {
  const name = subjectSlug.value
  const year = parseInt(subjectBox.year, 10)

  if (!name) {
    subjectBox.error = "Type a subject name, for example Literature in English."
    return
  }

  if (!Number.isFinite(year)) {
    subjectBox.error = "Type a year, for example 2027."
    return
  }

  subjectDefaults[name] = {
    year,
    examType: subjectBox.examType.trim() || DEFAULT_EXAM_TYPE,
  }

  const exists = allSubjects.value.some((s) => s.name === name)
  if (!exists) pendingSubjects.value = [...pendingSubjects.value, name]

  subjectBox.open = false
  await selectSubject(name)

  if (exists) {
    showToast(`${prettySubject(name)} already exists. Adding a question to it.`)
  } else {
    showToast(`${prettySubject(name)} created. Add its first question.`)
  }

  openAdd()
}

// ==========================================
// KEYBOARD + LIFECYCLE
// ==========================================

const onKey = (event) => {
  if (editor.open || confirmBox.open || subjectBox.open) return

  const el = document.activeElement
  const tag = el?.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return

  if (event.key === "ArrowRight") next()
  if (event.key === "ArrowLeft") previous()
}

// warns only when an autosave has not finished yet (otherwise the browser copy is safe)
const onBeforeUnload = (event) => {
  if (saveState.value === "waiting" || saveState.value === "saving") {
    event.preventDefault()
    event.returnValue = ""
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKey)
  window.addEventListener("beforeunload", onBeforeUnload)
  boot()
})

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey)
  window.removeEventListener("beforeunload", onBeforeUnload)
  clearTimeout(toastTimer)
  clearTimeout(searchTimer)
  // do not lose a pending autosave when leaving the page inside the app
  if (autosaveTimer) saveNow().finally(() => db?.close())
  else if (db) db.close()
})
</script>

<template>
  <div
    class="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F3F8FF] text-[#0B2F6B] font-['Inter',system-ui,sans-serif]"
  >
    <!-- ========================================= -->
    <!-- TOP BAR -->
    <!-- ========================================= -->
    <header
      class="flex shrink-0 flex-wrap items-center gap-2 bg-[#0B2F6B] px-3 py-2 text-white sm:px-6"
    >
      <div class="mr-auto min-w-0">
        <h1 class="truncate text-sm font-bold sm:text-base">Question Bank</h1>
        <p class="text-xs text-blue-200">
          {{ totalAll }} questions · {{ allSubjects.length }} subjects
          <template v-if="ready">
            ·
            <span :class="dirty ? 'text-amber-300' : ''">
              {{ dirty ? "edited copy" : "original file" }}
            </span>
          </template>
        </p>
      </div>

      <input
        v-model="searchInput"
        type="search"
        placeholder="Search question, id or topic"
        class="h-9 w-full rounded-xl bg-white/10 px-3 text-sm text-white placeholder-blue-200 outline-none focus:bg-white/20 sm:w-64"
      />

      <label class="flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
        <input v-model="onlyReview" type="checkbox" class="h-4 w-4" />
        Needs review ({{ reviewCount }})
      </label>

      <template v-if="ready">
        <button
          type="button"
          class="h-9 rounded-xl px-3 text-xs font-bold transition active:scale-95"
          :class="
            needsDownload
              ? 'bg-amber-400 text-[#0B2F6B] hover:bg-amber-300'
              : 'bg-white/10 text-white hover:bg-white/20'
          "
          @click="downloadDb"
        >
          ⬇ Download DB
        </button>

        <button
          v-if="dirty"
          type="button"
          class="h-9 rounded-xl bg-white/10 px-3 text-xs font-bold transition hover:bg-white/20 active:scale-95"
          @click="askReset"
        >
          Reset
        </button>

        <button
          type="button"
          class="h-9 rounded-xl bg-white/10 px-3 text-xs font-bold transition hover:bg-white/20 active:scale-95"
          title="Create a new subject"
          @click="openSubjectBox"
        >
          + Subject
        </button>

        <button
          type="button"
          :disabled="!activeSubject"
          class="h-9 rounded-xl bg-white/10 px-3 text-xs font-bold transition hover:bg-white/20 active:scale-95 disabled:opacity-40"
          :title="`Add a question to ${prettySubject(activeSubject)}`"
          @click="openAdd"
        >
          + Question
        </button>
      </template>

      <button
        type="button"
        :disabled="!list.length"
        class="h-9 rounded-xl bg-white px-3 text-xs font-bold text-[#0B2F6B] transition hover:bg-blue-50 active:scale-95 disabled:opacity-40"
        @click="openEditMany"
      >
        ✏️ Edit all ({{ list.length }})
      </button>
    </header>

    <!-- ========================================= -->
    <!-- SAVE REMINDER (shows as soon as you have edits) -->
    <!-- ========================================= -->
    <div
      v-if="ready && (dirty || needsDownload)"
      class="shrink-0 border-b px-3 py-2 text-xs sm:px-6"
      :class="
        saveState === 'failed'
          ? 'border-red-200 bg-red-50 text-red-800'
          : needsDownload
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : 'border-green-200 bg-green-50 text-green-900'
      "
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="font-bold">{{ saveLabel }}</span>

        <span v-if="needsDownload">
          After you finish editing: click <b>Download DB</b>, then replace
          <code class="rounded bg-white/70 px-1">public/db/questions.db</code> with the downloaded
          file. Then rebuild the search index once:
          <code class="rounded bg-white/70 px-1"
            >INSERT INTO questions_fts(questions_fts) VALUES('rebuild');</code
          >
        </span>
        <span v-else>
          Downloaded. Replace <code class="rounded bg-white/70 px-1">public/db/questions.db</code>
          with that file and rebuild the search index.
        </span>

        <button
          v-if="needsDownload"
          type="button"
          class="ml-auto h-7 rounded-lg bg-[#0B2F6B] px-3 font-bold text-white active:scale-95"
          @click="downloadDb"
        >
          Download DB now
        </button>
      </div>
    </div>

    <!-- ========================================= -->
    <!-- LOADING / DATABASE ERROR -->
    <!-- ========================================= -->
    <div
      v-if="loading && !ready"
      class="flex min-h-0 flex-1 items-center justify-center text-sm text-slate-500"
    >
      Opening questions.db…
    </div>

    <div
      v-else-if="!ready"
      class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <h2 class="text-base font-bold">The database did not open</h2>

      <p class="max-w-md whitespace-pre-line text-sm font-semibold text-red-600">
        {{ loadError }}
      </p>

      <p class="max-w-sm text-sm text-slate-500">
        Check that <code>public/db/questions.db</code> exists, or open a .db file from your
        computer.
      </p>

      <label
        class="h-11 cursor-pointer rounded-2xl bg-[#0A6CFF] px-5 text-sm font-bold leading-[44px] text-white transition active:scale-95"
      >
        Open .db file
        <input type="file" accept=".db,.sqlite,.sqlite3" class="hidden" @change="openFile" />
      </label>
    </div>

    <template v-else>
      <!-- ========================================= -->
      <!-- SUBJECT TABS -->
      <!-- ========================================= -->
      <div class="relative z-10 shrink-0 bg-white shadow-[0_2px_10px_rgba(20,49,109,0.06)]">
        <div
          class="flex items-center overflow-x-auto px-2 [scrollbar-width:none] sm:px-10 [&::-webkit-scrollbar]:hidden"
        >
          <div
            v-for="subject in allSubjects"
            :key="subject.name"
            class="flex shrink-0 items-center"
          >
            <button
              type="button"
              class="relative h-11 shrink-0 whitespace-nowrap pl-3 pr-1 text-xs font-bold transition active:bg-blue-50 sm:pl-5"
              :class="activeSubject === subject.name ? 'text-[#0A6CFF]' : 'text-slate-500'"
              @click="selectSubject(subject.name)"
            >
              {{ prettySubject(subject.name) }}
              <span class="ml-1 font-semibold text-slate-400">{{ subject.count }}</span>

              <span
                v-if="activeSubject === subject.name"
                class="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[#0A6CFF]"
              ></span>
            </button>

            <!-- add a question to this subject -->
            <button
              type="button"
              class="mr-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold leading-none text-[#0A6CFF] transition hover:bg-blue-100 active:scale-90"
              :title="`Add a question to ${prettySubject(subject.name)}`"
              :aria-label="`Add a question to ${prettySubject(subject.name)}`"
              @click="addToSubject(subject.name)"
            >
              +
            </button>
          </div>

          <!-- add a new subject -->
          <button
            type="button"
            class="my-2 ml-1 h-7 shrink-0 whitespace-nowrap rounded-full border border-dashed border-[#0A6CFF] px-3 text-xs font-bold text-[#0A6CFF] transition hover:bg-blue-50 active:scale-95"
            @click="openSubjectBox"
          >
            + New subject
          </button>
        </div>

        <div class="h-1 w-full bg-blue-100">
          <div
            class="h-full rounded-r-full bg-[#0A6CFF] transition-all duration-300"
            :style="{
              width: list.length ? ((index + 1) / list.length) * 100 + '%' : '0%',
            }"
          ></div>
        </div>
      </div>

      <!-- ========================================= -->
      <!-- MAIN -->
      <!-- ========================================= -->
      <main class="flex min-h-0 flex-1 overflow-hidden">
        <!-- QUESTION NAVIGATOR (desktop column, mobile overlay) -->
        <aside
          :class="
            showNav
              ? 'fixed inset-0 z-[150] flex bg-black/50 p-3 sm:static sm:z-auto sm:bg-transparent sm:p-0 sm:px-2 sm:py-3 sm:pr-0 sm:pl-3'
              : 'hidden shrink-0 px-2 py-3 pr-0 sm:flex sm:pl-3'
          "
          class="sm:w-56 md:w-64 lg:w-72 sm:shrink-0"
        >
          <div
            class="flex min-h-0 w-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_8px_24px_rgba(20,49,109,0.07)] ring-1 ring-blue-50"
          >
            <div
              class="flex shrink-0 items-center justify-between border-b border-blue-50 px-3 py-3 sm:px-4"
            >
              <h3 class="text-xs font-bold text-slate-500">
                {{ list.length }} question{{ list.length === 1 ? "" : "s" }}
              </h3>

              <button
                type="button"
                class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 sm:hidden"
                @click="showNav = false"
              >
                ✕
              </button>
            </div>

            <div
              class="grid min-h-0 flex-1 grid-cols-5 content-start gap-2 overflow-y-auto overscroll-contain px-2 py-3 sm:px-3"
            >
              <button
                v-for="(row, i) in tiles"
                :key="row.id"
                type="button"
                class="flex h-11 w-full cursor-pointer items-center justify-center rounded-xl text-xs font-bold transition active:scale-95"
                :class="tileClass(row, i)"
                @click="goTo(tileStart + i)"
              >
                {{ tileStart + i + 1 }}
              </button>

              <!-- add a question at the end of this subject -->
              <button
                type="button"
                class="flex h-11 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[#0A6CFF] text-base font-bold text-[#0A6CFF] transition hover:bg-blue-50 active:scale-95"
                :title="`Add a question to ${prettySubject(activeSubject)}`"
                @click="openAdd"
              >
                +
              </button>
            </div>

            <div
              v-if="navPageCount > 1"
              class="flex shrink-0 items-center justify-between border-t border-blue-50 px-3 py-2 text-xs font-bold"
            >
              <button
                type="button"
                class="h-8 rounded-lg bg-blue-50 px-3 text-[#0A6CFF] disabled:opacity-40"
                :disabled="navPage <= 0"
                @click="navPage--"
              >
                ‹
              </button>

              <span class="text-slate-500">{{ navPage + 1 }} / {{ navPageCount }}</span>

              <button
                type="button"
                class="h-8 rounded-lg bg-blue-50 px-3 text-[#0A6CFF] disabled:opacity-40"
                :disabled="navPage >= navPageCount - 1"
                @click="navPage++"
              >
                ›
              </button>
            </div>
          </div>
        </aside>

        <!-- QUESTION CARD -->
        <section class="flex min-w-0 flex-1 px-2 py-3 sm:p-4">
          <div
            class="flex min-h-0 w-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_8px_24px_rgba(20,49,109,0.07)] ring-1 ring-blue-50"
          >
            <!-- card header -->
            <div class="flex shrink-0 items-center justify-between gap-2 px-3 pt-4 sm:px-6">
              <div class="flex min-w-0 items-center gap-2">
                <span
                  class="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0A6CFF]"
                >
                  {{ list.length ? index + 1 : 0 }}/{{ list.length }}
                </span>

                <button
                  type="button"
                  class="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0A6CFF] sm:hidden"
                  @click="showNav = true"
                >
                  Questions
                </button>

                <span
                  v-if="current?._exp?.needsReview"
                  class="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800"
                >
                  Needs review
                </span>
              </div>

              <div class="flex shrink-0 gap-2">
                <button
                  type="button"
                  :disabled="!activeSubject"
                  class="h-8 rounded-xl bg-green-50 px-3 text-xs font-bold text-green-700 transition hover:bg-green-100 active:scale-95 disabled:opacity-40"
                  :title="`Add a question to ${prettySubject(activeSubject)}`"
                  @click="openAdd"
                >
                  + Question
                </button>

                <button
                  type="button"
                  :disabled="!current"
                  class="h-8 rounded-xl bg-red-50 px-3 text-xs font-bold text-red-700 transition hover:bg-red-100 active:scale-95 disabled:opacity-40"
                  @click="askDeleteCurrent"
                >
                  🗑 Delete
                </button>

                <button
                  type="button"
                  :disabled="!current"
                  class="h-8 rounded-xl bg-[#0B2F6B] px-3 text-xs font-bold text-white transition active:scale-95 disabled:opacity-40"
                  @click="openEditOne"
                >
                  ✏️ Edit
                </button>
              </div>
            </div>

            <!-- scrolling question + options -->
            <div
              class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 pt-3 sm:px-6"
            >
              <p v-if="loading" class="py-10 text-center text-sm text-slate-500">Loading…</p>

              <p v-else-if="loadError" class="py-10 text-center text-sm font-semibold text-red-600">
                {{ loadError }}
              </p>

              <div v-else-if="!current" class="flex flex-col items-center gap-3 py-10 text-center">
                <p class="text-sm text-slate-500">
                  {{
                    rows.length
                      ? "No questions match."
                      : `${prettySubject(activeSubject)} has no questions yet.`
                  }}
                </p>

                <button
                  v-if="!rows.length"
                  type="button"
                  class="h-10 rounded-xl bg-[#0A6CFF] px-4 text-sm font-bold text-white shadow-[0_6px_14px_rgba(10,108,255,0.35)] active:scale-95"
                  @click="openAdd"
                >
                  + Add first question
                </button>
              </div>

              <div v-else class="mx-auto w-full max-w-3xl">
                <!-- meta -->
                <div class="mb-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-500">
                  <span v-if="current.examType" class="rounded-full bg-slate-100 px-2 py-0.5">
                    {{ current.examType }}
                  </span>
                  <span v-if="current.year" class="rounded-full bg-slate-100 px-2 py-0.5">
                    {{ current.year }}
                  </span>
                  <span v-if="current.topic" class="rounded-full bg-slate-100 px-2 py-0.5">
                    {{ current.topic }}
                  </span>
                  <span v-if="current.difficulty" class="rounded-full bg-slate-100 px-2 py-0.5">
                    {{ current.difficulty }}
                  </span>
                  <span class="rounded-full bg-slate-100 px-2 py-0.5 font-mono">
                    {{ current.id }}
                  </span>
                </div>

                <img
                  v-if="current.imageUrl"
                  :src="current.imageUrl"
                  class="mb-3 max-h-64 max-w-full rounded-2xl object-contain"
                  alt="Question image"
                />

                <div
                  v-if="current.section"
                  class="question-section"
                  v-html="safeRender(current.section)"
                ></div>

                <!-- passage / novel -->
                <div v-if="passageInfo" class="mb-3">
                  <p v-if="passageInfo.title" class="mb-1 text-xs font-bold text-slate-500">
                    {{ passageInfo.title }}
                  </p>
                  <p v-if="passageInfo.instruction" class="mb-2 text-xs text-slate-500">
                    {{ passageInfo.instruction }}
                  </p>
                  <div
                    v-if="passageInfo.html"
                    class="question-passage"
                    v-html="safeRender(passageInfo.html)"
                  ></div>
                </div>

                <div
                  class="question-content"
                  v-html="safeRender(current.question || 'Question not available')"
                ></div>

                <!-- options (correct answer always shown) -->
                <div class="mt-4 flex flex-col gap-2">
                  <div
                    v-for="(value, key) in current._opts"
                    :key="key"
                    class="flex items-center gap-3 rounded-2xl border-[1.5px] px-3 py-3"
                    :class="
                      isCorrect(key)
                        ? 'border-[#0A6CFF] bg-blue-50'
                        : 'border-blue-100 bg-white'
                    "
                  >
                    <div
                      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase"
                      :class="
                        isCorrect(key)
                          ? 'bg-[#0A6CFF] text-white'
                          : 'border-2 border-blue-200 bg-white text-slate-500'
                      "
                    >
                      {{ key }}
                    </div>

                    <span
                      class="min-w-0 flex-1 break-words text-[15px] leading-snug text-[#201F22] sm:text-base"
                      :class="isCorrect(key) ? 'font-bold' : 'font-normal'"
                      v-html="safeRender(value)"
                    ></span>

                    <span v-if="isCorrect(key)" class="shrink-0 text-lg font-bold text-[#0A6CFF]">✓</span>
                  </div>

                  <p
                    v-if="!Object.keys(current._opts).length"
                    class="text-sm text-slate-500"
                  >
                    This question has no options.
                  </p>
                </div>

                <p class="mt-3 text-sm font-bold">
                  Answer:
                  <span class="uppercase text-[#0A6CFF]">{{ current.answer || "none" }}</span>
                </p>

                <!-- explanation -->
                <div class="mt-4 rounded-2xl bg-blue-50 px-4 py-3 text-sm">
                  <p class="mb-1 text-xs font-bold text-slate-500">Explanation</p>

                  <div
                    v-if="explanationText"
                    class="explanation"
                    v-html="safeRender(explanationText)"
                  ></div>

                  <p v-else class="text-slate-500">No explanation yet.</p>
                </div>
              </div>
            </div>

            <!-- bottom bar -->
            <div
              class="flex shrink-0 items-center justify-between gap-2 border-t border-blue-50 bg-white px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 sm:px-6 sm:pb-3"
            >
              <div class="flex gap-2">
                <button
                  type="button"
                  class="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-2xl bg-blue-50 px-3 text-sm font-bold text-[#0A6CFF] transition hover:bg-blue-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                  :disabled="index <= 0"
                  @click="previous"
                >
                  ‹ <span class="hidden sm:inline">Previous</span>
                </button>

                <button
                  type="button"
                  class="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-2xl bg-[#0A6CFF] px-3 text-sm font-bold text-white shadow-[0_6px_14px_rgba(10,108,255,0.35)] transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none sm:px-4"
                  :disabled="index >= list.length - 1"
                  @click="next"
                >
                  <span class="hidden sm:inline">Next</span> ›
                </button>
              </div>

              <form class="flex items-center gap-2" @submit.prevent="jump">
                <input
                  v-model="jumpTo"
                  type="number"
                  min="1"
                  :max="list.length"
                  placeholder="Go to #"
                  class="h-11 w-24 rounded-2xl bg-blue-50 px-3 text-sm font-bold text-[#0B2F6B] outline-none placeholder:font-normal"
                />
              </form>
            </div>
          </div>
        </section>
      </main>
    </template>

    <!-- ========================================= -->
    <!-- JSON EDITOR (one question, many, or a new one) -->
    <!-- ========================================= -->
    <div
      v-if="editor.open"
      class="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        class="flex h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-3xl"
      >
        <div class="flex shrink-0 items-center justify-between bg-[#0B2F6B] px-4 py-3 text-white">
          <div class="min-w-0">
            <h2 class="truncate text-base font-bold">{{ editorTitle }}</h2>
            <p class="text-xs text-blue-200">
              {{
                editor.mode === "add"
                  ? "Paste or type an array of questions, then press Add. Used or missing ids are replaced automatically."
                  : "Edit the JSON, then press Save. Only changed fields are written."
              }}
            </p>
          </div>

          <button
            type="button"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
            @click="closeEditor"
          >
            ✕
          </button>
        </div>

        <div
          v-if="editor.mode === 'many' && chunkCount > 1"
          class="flex shrink-0 items-center gap-2 border-b border-blue-50 px-4 py-2 text-xs font-semibold text-slate-500"
        >
          Batch
          <select
            v-model.number="editor.chunk"
            class="h-8 rounded-lg bg-blue-50 px-2 text-[#0B2F6B] outline-none"
          >
            <option v-for="n in chunkCount" :key="n" :value="n - 1">
              {{ (n - 1) * BULK_CHUNK + 1 }} – {{ Math.min(n * BULK_CHUNK, list.length) }}
            </option>
          </select>
          <span>Changing the batch discards unsaved edits.</span>
        </div>

        <textarea
          v-model="editor.text"
          spellcheck="false"
          wrap="off"
          class="min-h-0 flex-1 resize-none bg-slate-50 p-4 font-mono text-xs leading-5 text-[#0B2F6B] outline-none"
        ></textarea>

        <p
          v-if="editor.error"
          class="max-h-28 shrink-0 overflow-y-auto whitespace-pre-line bg-red-50 px-4 py-2 text-xs font-semibold text-red-700"
        >
          {{ editor.error }}
        </p>

        <div
          class="flex shrink-0 items-center justify-between gap-2 border-t border-blue-50 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3"
        >
          <div class="flex gap-2">
            <button
              type="button"
              class="h-10 rounded-xl bg-blue-50 px-3 text-xs font-bold text-[#0A6CFF] active:scale-95"
              @click="formatEditor"
            >
              Format
            </button>
            <button
              type="button"
              class="h-10 rounded-xl bg-blue-50 px-3 text-xs font-bold text-[#0A6CFF] active:scale-95"
              @click="resetEditor"
            >
              Reset
            </button>
          </div>

          <div class="flex gap-2">
            <button
              type="button"
              class="h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 active:scale-95"
              @click="closeEditor"
            >
              Cancel
            </button>
            <button
              type="button"
              :disabled="editor.busy"
              class="h-10 rounded-xl bg-[#0A6CFF] px-5 text-sm font-bold text-white shadow-[0_6px_14px_rgba(10,108,255,0.35)] active:scale-95 disabled:opacity-50"
              @click="saveEditor"
            >
              {{
                editor.busy
                  ? "Saving…"
                  : editor.mode === "add"
                    ? "Add questions"
                    : "Save changes"
              }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ========================================= -->
    <!-- NEW SUBJECT -->
    <!-- ========================================= -->
    <div
      v-if="subjectBox.open"
      class="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      @click.self="subjectBox.open = false"
    >
      <form
        class="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
        @submit.prevent="createSubject"
      >
        <h2 class="text-base font-bold">New subject</h2>
        <p class="mt-1 text-xs leading-relaxed text-slate-500">
          The subject is saved with its first question. After you press Create, the question box
          opens for you.
        </p>

        <label class="mt-4 block text-xs font-bold text-slate-500">
          Subject name
          <input
            v-model="subjectBox.name"
            type="text"
            autofocus
            placeholder="Literature in English"
            class="mt-1 h-10 w-full rounded-xl bg-blue-50 px-3 text-sm font-semibold text-[#0B2F6B] outline-none placeholder:font-normal"
          />
        </label>

        <p class="mt-1 text-[11px] text-slate-500">
          Saved as:
          <code class="rounded bg-slate-100 px-1">{{ subjectSlug || "…" }}</code>
          (this must match the subject id your exam page uses)
        </p>

        <div class="mt-3 grid grid-cols-2 gap-3">
          <label class="block text-xs font-bold text-slate-500">
            Year
            <input
              v-model="subjectBox.year"
              type="number"
              class="mt-1 h-10 w-full rounded-xl bg-blue-50 px-3 text-sm font-semibold text-[#0B2F6B] outline-none"
            />
          </label>

          <label class="block text-xs font-bold text-slate-500">
            Exam type
            <input
              v-model="subjectBox.examType"
              type="text"
              class="mt-1 h-10 w-full rounded-xl bg-blue-50 px-3 text-sm font-semibold text-[#0B2F6B] outline-none"
            />
          </label>
        </div>

        <p v-if="subjectBox.error" class="mt-3 text-xs font-semibold text-red-600">
          {{ subjectBox.error }}
        </p>

        <div class="mt-5 flex justify-end gap-2">
          <button
            type="button"
            class="h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 active:scale-95"
            @click="subjectBox.open = false"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="h-10 rounded-xl bg-[#0A6CFF] px-4 text-sm font-bold text-white shadow-[0_6px_14px_rgba(10,108,255,0.35)] active:scale-95"
          >
            Create subject
          </button>
        </div>
      </form>
    </div>

    <!-- ========================================= -->
    <!-- CONFIRM DIALOG -->
    <!-- ========================================= -->
    <div
      v-if="confirmBox.open"
      class="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      @click.self="confirmBox.open = false"
    >
      <div class="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
        <h2 class="text-base font-bold">{{ confirmBox.title }}</h2>
        <p class="mt-2 text-sm leading-relaxed text-slate-600">{{ confirmBox.text }}</p>

        <div class="mt-5 flex justify-end gap-2">
          <button
            type="button"
            class="h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 active:scale-95"
            @click="confirmBox.open = false"
          >
            Cancel
          </button>
          <button
            type="button"
            class="h-10 rounded-xl bg-red-600 px-4 text-sm font-bold text-white active:scale-95"
            @click="runConfirm"
          >
            {{ confirmBox.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- TOAST -->
    <div
      v-if="toast"
      class="fixed bottom-6 left-1/2 z-[300] max-w-[90vw] -translate-x-1/2 rounded-2xl bg-[#0B2F6B] px-4 py-2 text-sm font-semibold text-white shadow-xl"
    >
      {{ toast }}
    </div>
  </div>
</template>

<style scoped>
button {
  -webkit-tap-highlight-color: transparent;
}

.question-section,
.question-content,
.explanation {
  width: 100%;
  max-width: 100%;
  color: #0b2f6b;
  font-size: 15px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.question-content {
  font-weight: 600;
}

.explanation {
  white-space: pre-line; /* keeps the line breaks inside explanations */
  font-size: 14px;
}

.question-section {
  margin-bottom: 12px;
  padding: 12px 8px;
  border-radius: 16px;
  background: #f3f8ff;
  font-weight: 500;
}

.question-passage {
  width: 100%;
  margin-bottom: 12px;
  padding: 12px 10px;
  border-radius: 16px;
  background: #fff;
  border: 1.5px solid #dbeafe;
  color: #0b2f6b;
  font-size: 15px;
  line-height: 1.7;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

@media (min-width: 640px) {
  .question-section,
  .question-content {
    font-size: 16px;
    line-height: 1.7;
  }

  .question-passage {
    font-size: 16px;
    padding: 14px;
  }
}

/* HTML that comes from the database (v-html) */
.question-section :deep(p),
.question-content :deep(p),
.explanation :deep(p) {
  margin: 0 0 8px;
}

.question-content :deep(img),
.question-section :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 10px auto;
  border-radius: 12px;
}

.question-content :deep(table),
.question-section :deep(table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 14px;
}

.question-content :deep(th),
.question-content :deep(td) {
  padding: 6px 8px;
  border: 1px solid #dbeafe;
}
</style>
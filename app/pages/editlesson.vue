<script setup>
// Lesson editor. Put your database at public/db/lessons.db  (needs: npm i sql.js)
import { ref, computed, onMounted } from "vue"
import initSqlJs from "sql.js"
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url"

const DB_URL = "/db/lessons.db"
const FIELDS = ["id", "topic_id", "topic", "subject_id", "topic_number", "slug", "title", "summary", "blocks",
  "search_text", "order_index", "teaching_score", "teaching_level", "teaching_feedback", "created_at", "updated_at"]

let db = null
let triggers = []
const subjects = ref([])
const subjectId = ref("")
const topics = ref([])
const lessons = ref([])
const current = ref(null)
const search = ref("")
const status = ref("Opening lessons.db…")
const editor = ref({ open: false, mode: "add", text: "", error: "" })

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
const parse = (v, fallback) => {
  try { return JSON.parse(v) ?? fallback } catch { return fallback }
}
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
const freeId = (table, base) => {
  let id = base
  for (let n = 2; select(`SELECT 1 FROM ${table} WHERE id = ?`, [id]).length; n++) id = `${base}-${n}`
  return id
}
const insert = (table, row) => {
  const cols = Object.keys(row)
  db.run(`INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?")})`, cols.map((c) => row[c]))
}

// ---- storage ----
// sql.js has no FTS5, so the search triggers are removed while editing and restored on export
const exportBytes = () => {
  triggers.forEach((t) => db.run(t.sql))
  try {
    return db.export()
  } finally {
    triggers.forEach((t) => db.run(`DROP TRIGGER IF EXISTS "${t.name}"`))
  }
}
const idb = (mode, fn) =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open("lesson-bank", 1)
    open.onupgradeneeded = () => open.result.createObjectStore("files")
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction("files", mode)
      const req = fn(tx.objectStore("files"))
      tx.oncomplete = () => { open.result.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error) }
    }
  })
const autosave = async () => {
  status.value = "Saving…"
  try {
    await idb("readwrite", (s) => s.put(exportBytes(), "db"))
    status.value = "Saved in this browser ✓"
  } catch {
    status.value = "Browser save FAILED. Download the DB now."
  }
}

// ---- loading ----
const refresh = () => {
  subjects.value = select("SELECT id, name FROM subjects ORDER BY order_index, name")
  topics.value = select("SELECT id, title FROM topics WHERE subject_id = ? ORDER BY order_index", [subjectId.value])
  lessons.value = select("SELECT id, title, topic_id FROM lessons WHERE subject_id = ? ORDER BY order_index", [subjectId.value])
}
const openLesson = (id) => {
  current.value = select("SELECT * FROM lessons WHERE id = ?", [id])[0] || null
}
const pickSubject = (id) => {
  subjectId.value = id
  current.value = null
  refresh()
}
const load = async (fresh = false) => {
  try {
    const SQL = await initSqlJs({ locateFile: () => wasmUrl })
    let bytes = fresh ? null : await idb("readonly", (s) => s.get("db"))
    if (!bytes) {
      const res = await fetch(DB_URL, { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${DB_URL}`)
      bytes = new Uint8Array(await res.arrayBuffer())
    }
    db?.close()
    db = new SQL.Database(bytes)
    triggers = select("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql LIKE '%_fts%'")
    triggers.forEach((t) => db.run(`DROP TRIGGER "${t.name}"`))
    pickSubject(subjectId.value || select("SELECT id FROM subjects ORDER BY order_index LIMIT 1")[0]?.id || "")
    status.value = ""
  } catch (error) {
    status.value = "Could not open the database: " + error.message
  }
}
onMounted(() => load())

const groups = computed(() => {
  const term = search.value.trim().toLowerCase()
  return topics.value
    .map((t) => ({ ...t, lessons: lessons.value.filter((l) => l.topic_id === t.id && l.title.toLowerCase().includes(term)) }))
    .filter((t) => !term || t.lessons.length)
})

// ---- preview ----
const math = (v) => (typeof renderMath === "function" ? renderMath(String(v ?? "")) : String(v ?? ""))
const blockHtml = (b) => {
  const items = b.items_html || b.items || []
  if (b.type === "heading") return `<h3>${math(b.text)}</h3>`
  if (b.type === "list" || b.type === "steps") {
    const tag = b.ordered || b.type === "steps" ? "ol" : "ul"
    return `<${tag}>${items.map((i) => `<li>${math(i.text ?? i)}</li>`).join("")}</${tag}>`
  }
  if (b.type === "table") {
    const row = (r, c) => `<tr>${(r || []).map((x) => `<${c}>${math(x)}</${c}>`).join("")}</tr>`
    return `<table>${row(b.headers, "th")}${(b.rows || []).map((r) => row(r, "td")).join("")}</table>`
  }
  if (b.type === "svg") return b.svg || ""
  const body = b.latex ? math(`$$${b.latex}$$`) : math(b.text_html || b.text || b.math_note || b.description || b.caption)
  const quiz = b.type === "quiz" ? `<p>${b.questions?.length || 0} quiz questions</p>` : ""
  return `${b.title ? `<p><b>${math(b.title)}</b></p>` : ""}<div>${body}</div>${quiz}`
}

// ---- add / edit / delete ----
const addSubject = () => {
  const name = (window.prompt("New subject name") || "").trim()
  if (!name || !db) return
  const existing = subjects.value.find((s) => s.name.toLowerCase() === name.toLowerCase())
  if (existing) return pickSubject(existing.id)

  try {
    const id = freeId("subjects", slugify(name) || "subject")
    const next = select("SELECT COALESCE(MAX(order_index), 0) + 1 AS n FROM subjects")[0].n
    insert("subjects", { id, name, order_index: next })
    search.value = ""
    pickSubject(id)
    autosave()
  } catch (error) {
    window.alert("Could not add the subject: " + error.message)
  }
}

const openAdd = () => {
  const template = [{
    title: "",
    topic: topics.value.find((t) => t.id === current.value?.topic_id)?.title || topics.value[0]?.title || "Topic name",
    summary: "",
    blocks: [{ type: "heading", level: 2, text: "Learning Objectives" }, { type: "paragraph", text_html: "" }],
  }]
  editor.value = { open: true, mode: "add", text: JSON.stringify(template, null, 2), error: "" }
}
const openEdit = () => {
  const row = { ...current.value, blocks: parse(current.value.blocks, []) }
  row.teaching_feedback = parse(row.teaching_feedback, row.teaching_feedback)
  editor.value = { open: true, mode: "edit", text: JSON.stringify(row, null, 2), error: "" }
}

// turns pasted JSON into a database row (creates the topic if it is new)
const toRow = (item, label) => {
  const unknown = Object.keys(item || {}).filter((k) => !FIELDS.includes(k))
  if (unknown.length) throw new Error(`${label}: unknown field ${unknown.join(", ")}`)
  if (!String(item?.title || "").trim()) throw new Error(`${label}: "title" is empty`)
  if (!Array.isArray(item.blocks)) throw new Error(`${label}: "blocks" must be an array`)

  // no "topic" and an unknown topic_id: build the topic name from topic_id
  const known = topics.value.some((t) => t.id === item.topic_id)
  const name = String(
    item.topic || (known ? "" : String(item.topic_id || "").replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase()))
  ).trim()
  let topic = name
    ? topics.value.find((t) => t.title.toLowerCase() === name.toLowerCase())
    : topics.value.find((t) => t.id === item.topic_id)
  if (!topic) {
    if (!name) throw new Error(`${label}: add "topic": "Topic name"`)
    topic = { id: freeId("topics", `${subjectId.value}-${slugify(name)}`), title: name }
    insert("topics", { id: topic.id, subject_id: subjectId.value, title: name, order_index: topics.value.length + 1 })
    topics.value = [...topics.value, topic]
  }

  // line breaks in practice questions and answers must be <br> to show on screen
  item.blocks = item.blocks.map((b) =>
    (b?.type === "question" || b?.type === "answer") && typeof b.text === "string"
      ? { ...b, text: b.text.replace(/\n/g, "<br>") }
      : b
  )

  const row = {}
  for (const [key, value] of Object.entries(item)) {
    if (key !== "topic") row[key] = value && typeof value === "object" ? JSON.stringify(value) : value
  }
  row.topic_id = topic.id
  row.subject_id = subjectId.value // any subject in the JSON is ignored
  return row
}

const save = () => {
  const { mode, text } = editor.value
  try {
    const data = JSON.parse(text)
    const items = Array.isArray(data) ? data : [data]
    if (!items.length || (mode === "edit" && items.length > 1)) throw new Error("Wrong number of lessons")
    let lastId

    db.run("BEGIN")
    try {
      items.forEach((item, i) => {
        const row = toRow(item, `Item ${i + 1}`)
        const now = new Date().toISOString().slice(0, 19).replace("T", " ")
        row.updated_at = now
        if (mode === "edit") {
          lastId = current.value.id
          delete row.id
          const cols = Object.keys(row)
          db.run(`UPDATE lessons SET ${cols.map((c) => `${c} = ?`)} WHERE id = ?`, [...cols.map((c) => row[c]), lastId])
        } else {
          row.slug = row.slug || slugify(row.title)
          row.id = freeId("lessons", row.id || `${subjectId.value}-${row.slug}`)
          row.order_index = select("SELECT COALESCE(MAX(order_index), 0) + 1 AS n FROM lessons WHERE topic_id = ?", [row.topic_id])[0].n
          row.created_at = now
          insert("lessons", row)
          lastId = row.id
        }
      })
      db.run("COMMIT")
    } catch (error) {
      db.run("ROLLBACK")
      refresh()
      throw error
    }

    editor.value.open = false
    search.value = ""
    refresh()
    openLesson(lastId)
    autosave()
  } catch (error) {
    editor.value.error = "Nothing was saved. " + error.message
  }
}

const remove = () => {
  if (!window.confirm(`Delete "${current.value.title}"?`)) return
  db.run("DELETE FROM lessons WHERE id = ?", [current.value.id])
  current.value = null
  refresh()
  autosave()
}

const download = () => {
  const url = URL.createObjectURL(new Blob([exportBytes()]))
  Object.assign(document.createElement("a"), { href: url, download: "lessons.db" }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
const reset = async () => {
  if (!window.confirm("Discard your changes and reload the original lessons.db?")) return
  await idb("readwrite", (s) => s.delete("db"))
  await load(true)
}
</script>

<template>
  <div class="flex h-[100dvh] flex-col bg-[#F3F8FF] text-[#0B2F6B]">
    <header class="flex flex-wrap items-center gap-2 bg-[#0B2F6B] p-3 text-white">
      <h1 class="mr-auto font-bold">Lesson Bank <small class="font-normal text-blue-200">{{ status }}</small></h1>
      <input v-model="search" placeholder="Search title" class="h-9 rounded-xl bg-white/10 px-3 text-sm" />
      <button class="btn bg-white text-[#0B2F6B]" @click="openAdd">+ Add lessons</button>
      <button class="btn bg-amber-400 text-[#0B2F6B]" @click="download">⬇ Download DB</button>
      <button class="btn bg-white/10" @click="reset">Reset</button>
    </header>

    <nav class="flex shrink-0 gap-2 overflow-x-auto bg-white p-2">
      <button v-for="s in subjects" :key="s.id" class="btn shrink-0" :class="s.id === subjectId ? 'bg-[#0A6CFF] text-white' : 'bg-blue-50'" @click="pickSubject(s.id)">
        {{ s.name }}
      </button>
      <button class="btn shrink-0 bg-[#0B2F6B] text-white" @click="addSubject">+ Subject</button>
    </nav>

    <main class="flex min-h-0 flex-1 flex-col sm:flex-row">
      <aside class="max-h-52 overflow-y-auto p-3 sm:max-h-none sm:w-72 sm:shrink-0">
        <div v-for="t in groups" :key="t.id" class="mb-3">
          <p class="text-xs font-bold text-slate-500">{{ t.title }}</p>
          <button v-for="l in t.lessons" :key="l.id" class="mt-1 block w-full rounded-lg px-2 py-1 text-left text-sm" :class="current?.id === l.id ? 'bg-blue-200' : 'bg-white'" @click="openLesson(l.id)">
            {{ l.title }}
          </button>
        </div>
      </aside>

      <section class="min-h-0 flex-1 overflow-y-auto bg-white p-4">
        <p v-if="!current" class="text-sm text-slate-500">Pick a lesson, or press Add lessons.</p>
        <article v-else class="lesson mx-auto max-w-3xl">
          <div class="flex gap-2">
            <button class="btn bg-[#0B2F6B] text-white" @click="openEdit">✏️ Edit</button>
            <button class="btn bg-red-50 text-red-700" @click="remove">🗑 Delete</button>
          </div>
          <h2 class="my-3 text-xl font-bold">{{ current.title }}</h2>
          <div v-for="(b, i) in parse(current.blocks, [])" :key="i" class="mb-3" v-html="blockHtml(b)"></div>
        </article>
      </section>
    </main>

    <div v-if="editor.open" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div class="flex h-[90dvh] w-full max-w-4xl flex-col gap-2 rounded-3xl bg-white p-4">
        <h2 class="font-bold">{{ editor.mode === "add" ? "Add lessons (array)" : "Edit lesson" }}</h2>
        <textarea v-model="editor.text" spellcheck="false" class="min-h-0 flex-1 rounded-xl bg-slate-50 p-3 font-mono text-xs"></textarea>
        <p v-if="editor.error" class="text-sm font-semibold text-red-700">{{ editor.error }}</p>
        <div class="flex justify-end gap-2">
          <button class="btn bg-slate-100" @click="editor.open = false">Cancel</button>
          <button class="btn bg-[#0A6CFF] text-white" @click="save">Save</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.btn { height: 36px; padding: 0 12px; border-radius: 12px; font-size: 12px; font-weight: 700; }
.lesson { line-height: 1.7; overflow-wrap: anywhere; }
.lesson :deep(h3) { font-weight: 700; }
.lesson :deep(ul) { list-style: disc; padding-left: 20px; }
.lesson :deep(ol) { list-style: decimal; padding-left: 20px; }
.lesson :deep(table) { display: block; overflow-x: auto; border-collapse: collapse; }
.lesson :deep(td), .lesson :deep(th) { border: 1px solid #dbeafe; padding: 4px 8px; }
.lesson :deep(svg) { max-width: 100%; height: auto; }
</style>
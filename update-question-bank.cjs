// Run: node update-question-bank.cjs path/to/QuestionBank.vue
const fs = require("fs")
const file = process.argv[2] || "QuestionBank.vue"
const original = fs.readFileSync(file, "utf8")
let code = original.replace(/\r\n/g, "\n")
if (code.includes("const addSubject")) throw new Error("Already updated.")

const swap = (label, pattern, make) => {
  if (!pattern.test(code)) throw new Error(`Could not find: ${label}. Nothing was changed.`)
  code = code.replace(pattern, make)
}

swap("fetchSubjects", /const fetchSubjects = [\s\S]*?(?=const fetchQuestions)/, () => `const fetchSubjects = () =>
  select(\`
    SELECT name, SUM(n) AS count FROM (
      SELECT COALESCE(subject, 'unknown') AS name, 1 AS n FROM questions
      UNION ALL
      SELECT name, 0 AS n FROM qb_subjects
    ) GROUP BY name ORDER BY name
  \`)

`)

swap("detachFts() call", /^[ \t]*detachFts\(\).*$/m, (line) => `${line}
  db.run("CREATE TABLE IF NOT EXISTS qb_subjects (name TEXT PRIMARY KEY)")`)

swap("openAdd", /const openAdd = [\s\S]*?(?=watch\(\s*\(\) => editor\.chunk)/, () => `const openAdd = async (subject) => {
  if (typeof subject === "string") await selectSubject(subject)
  editor.mode = "add"
  editor.text = pretty(newTemplate())
  editor.error = ""
  editor.open = true
}

const addSubject = async () => {
  if (!db) return
  const name = (window.prompt("New subject name, e.g. Further Mathematics") || "")
    .trim()
    .toLowerCase()
    .replace(/\\s+/g, "-")
  if (!name) return

  try {
    const existing = subjects.value.find((s) => s.name.toLowerCase() === name)
    if (!existing) {
      db.run("INSERT INTO qb_subjects (name) VALUES (?)", [name])
      markChanged()
      refreshSubjects()
    }
    searchInput.value = ""
    search.value = ""
    onlyReview.value = false
    await selectSubject(existing?.name || name)
    showToast(existing ? "That subject already exists." : "Subject added.")
  } catch (error) {
    console.error("Add subject failed:", error)
    showToast("Could not add the subject: " + (error.message || error))
  }
}

`)

swap("subject tabs", /<button\s+type="button"\s+v-for="subject in subjects"[\s\S]*?<\/button>|<button\s+v-for="subject in subjects"[\s\S]*?<\/button>/, () => `<div v-for="subject in subjects" :key="subject.name" class="flex shrink-0 items-center">
            <button
              type="button"
              class="relative h-11 whitespace-nowrap pl-3 pr-1 text-xs font-bold sm:pl-5"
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
            <button
              type="button"
              class="mr-2 h-7 w-7 rounded-lg bg-blue-50 text-sm font-bold text-[#0A6CFF] active:scale-95"
              :title="'Add question to ' + prettySubject(subject.name)"
              :aria-label="'Add question to ' + prettySubject(subject.name)"
              @click="openAdd(subject.name)"
            >
              +
            </button>
          </div>

          <button
            type="button"
            class="my-2 h-7 shrink-0 whitespace-nowrap rounded-lg bg-[#0A6CFF] px-3 text-xs font-bold text-white active:scale-95"
            @click="addSubject"
          >
            + Subject
          </button>`)

swap("empty message", /<p v-else-if="!current"[\s\S]*?<\/p>/, () => `<div v-else-if="!current" class="py-10 text-center text-sm text-slate-500">
                <p>{{ rows.length ? "No questions match." : "No questions in this subject yet." }}</p>
                <button
                  type="button"
                  class="mt-3 h-10 rounded-xl bg-[#0A6CFF] px-4 font-bold text-white active:scale-95"
                  @click="openAdd(activeSubject)"
                >
                  + Add question
                </button>
              </div>`)

fs.writeFileSync(file + ".bak", original)
fs.writeFileSync(file, code)
console.log("Updated " + file + " (backup: " + file + ".bak)")

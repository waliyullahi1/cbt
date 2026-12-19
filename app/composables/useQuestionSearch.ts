import { ref } from "vue"
import { toHtml, optionsToHtml } from "./formatHtml"
import { getQuestionsDB } from "../utils/databases"
import { isSoftwareActivated } from "./useSoftwareSecurity"
import { normalizeSubjectId } from "../utils/subjectMeta"

// =====================================================================
// TYPES
// =====================================================================

interface SubjectItem {
  subject: string
  questionCount: number
}

interface TopicItem {
  topic: string
  questionCount: number
}

export interface PassageSet {
  passageId: string
  type: string
  questions: any[]
}

// =====================================================================
// HELPERS
// =====================================================================

// SQLite TEXT (JSON string) -> object
const parseExplanation = (value: any) => {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "object") return value
  if (typeof value !== "string") return null

  let parsed: any = value

  try {
    parsed = JSON.parse(parsed)
  } catch {
    return value
  }

  // double-stringified JSON
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      // normal string
    }
  }

  return parsed
}

const parseOptions = (value: any) => {
  if (value === null || value === undefined || value === "") return {}
  if (typeof value === "object") return value
  if (typeof value !== "string") return {}

  try {
    return JSON.parse(value)
  } catch {
    return {}
  }
}

const normalizeOptionsKeys = (options: any) => {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(options).map(([key, value]) => [
      String(key).trim().toUpperCase(),
      value,
    ])
  )
}

// "Which option ... gap labelled 11"  ->  11
const gapNumberOf = (text: any): number | null => {
  const match = String(text || "").match(/gap\s*(?:labelled\s*)?(\d+)/i)
  return match ? Number(match[1]) : null
}

// Passage types that must always be served as a complete set
const PASSAGE_TYPES_SQL = `('comprehension', 'cloze')`

// =====================================================================
// NORMALIZE QUESTION
// =====================================================================

const normalizeQuestion = (row: any) => {
  if (!row) return null

  const explanation = parseExplanation(row.explanation || row.explaination)
  const options = normalizeOptionsKeys(parseOptions(row.options))
  const optionsHtml = normalizeOptionsKeys(parseOptions(row.options_html))
  const answer =
    typeof row.answer === "string" ? row.answer.trim().toUpperCase() : row.answer

  const passageText = row.passage_text || row.passage || null

  return {
    ...row,
    answer,

    passage: passageText,
    passage_html: row.passage_html_text || row.passage_html || null,

    // used by the exam page to show the reading / gap passage
    passageText,
    passageType: row.passage_type || null,

    question: row.question || row.question_html || "",
    solution: row.solution || row.solution_html || null,

    explanation,
    options,
    optionsHtml,

    hasPassage: !!row.hasPassage,
  }
}

// =====================================================================
// COMPOSABLE
// =====================================================================

export function useQuestionSearch() {
  // ===================================================================
  // STATE
  // ===================================================================

  const results = ref<any[]>([])
  const currentQuestion = ref<any>(null)
  const loading = ref(false)
  const subjectsLoading = ref(false)
  const error = ref<any>(null)
  const subjects = ref<SubjectItem[]>([])
  const topics = ref<TopicItem[]>([])

  // ===================================================================
  // SEARCH QUESTIONS
  // ===================================================================

  const search = async (
    term: string,
    {
      subject = null,
      year = null,
      limit = 30,
    }: {
      subject?: string | null
      year?: number | null
      limit?: number
    } = {}
  ) => {
    const query = term?.trim()

    if (!query) {
      results.value = []
      return
    }

    loading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()

      const searchTerms = query.toLowerCase().split(/\s+/).filter(Boolean)
      const conditions: string[] = []
      const params: (string | number)[] = []
      const solutionSearchExpression = isSoftwareActivated()
        ? "COALESCE(NULLIF(q.solution, ''), q.explanation, '')"
        : "COALESCE(q.solution, '')"

      if (subject) {
        conditions.push("q.subject = ?")
        params.push(normalizeSubjectId(subject))
      }

      if (year !== null && year !== undefined) {
        conditions.push("q.year = ?")
        params.push(year)
      }

      for (const word of searchTerms) {
        conditions.push(`
          (
            instr(lower(COALESCE(NULLIF(q.question, ''), q.question_html, '')), ?) > 0 OR
            instr(lower(COALESCE(q.topic, '')), ?) > 0 OR
            instr(lower(COALESCE(q.subject, '')), ?) > 0 OR
            instr(lower(${solutionSearchExpression}), ?) > 0
          )
        `)
        params.push(word, word, word, word)
      }

      const safeLimit = Math.min(
        100,
        Math.max(1, Math.floor(Number(limit) || 30))
      )

      const rows = await db.select<any[]>(
        `
        SELECT
          q.id,
          q.question,
          q.subject,
          q.year,
          q.topic,
          q.category,
          q.examType,
          substr(
            COALESCE(NULLIF(q.question, ''), q.question_html, ''),
            1,
            260
          ) AS snippet
        FROM questions q
        WHERE ${conditions.join(" AND ")}
        ORDER BY
          CASE
            WHEN instr(lower(COALESCE(NULLIF(q.question, ''), q.question_html, '')), ?) > 0 THEN 0
            ELSE 1
          END,
          q.year DESC,
          q.id
        LIMIT ?
        `,
        [...params, searchTerms[0], safeLimit]
      )

      results.value = rows
    } catch (err) {
      console.error("❌ question search error:", err)
      error.value = err
      results.value = []
    } finally {
      loading.value = false
    }
  }

  // ===================================================================
  // LOAD ONE QUESTION
  // ===================================================================

  const loadQuestion = async (id: string) => {
    loading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()

      const rows = await db.select<any[]>(
        `
        SELECT
          q.*,
          p.passage_text AS passage_text,
          p.passage_html AS passage_html_text,
          p.passage_type AS passage_type
        FROM questions q
        LEFT JOIN passages p ON p.passage_id = q.passage_id
        WHERE q.id = ?
        LIMIT 1
        `,
        [id]
      )

      if (!rows.length) {
        currentQuestion.value = null
        return null
      }

      currentQuestion.value = normalizeQuestion(rows[0])
      return currentQuestion.value
    } catch (err) {
      console.error("❌ load question error:", err)
      error.value = err
      return null
    } finally {
      loading.value = false
    }
  }

  // ===================================================================
  // ADD QUESTION
  // ===================================================================

  const addQuestion = async (q: any) => {
    loading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()

      const id = q.id || crypto.randomUUID()
      const options = q.options || {}
      const explanationJson =
        q.explanation != null ? JSON.stringify(q.explanation) : null

      await db.execute(
        `
        INSERT INTO questions
        (
          id, question, question_html, options, options_html, answer,
          explanation, examType, subject, year, section, topic, category,
          difficulty, source, solution, solution_html, imageUrl, hasPassage,
          country, institution, state
        )
        VALUES
        (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?
        )
        `,
        [
          id,
          q.question ?? null,
          toHtml(q.question),
          JSON.stringify(options),
          JSON.stringify(optionsToHtml(options)),
          q.answer ?? null,
          explanationJson,
          q.examType ?? null,
          q.subject ?? null,
          q.year ?? null,
          q.section ?? null,
          q.topic ?? null,
          q.category ?? null,
          q.difficulty ?? null,
          q.source ?? null,
          q.solution ?? null,
          toHtml(q.solution),
          q.imageUrl ?? null,
          q.hasPassage ? 1 : 0,
          q.country ?? null,
          q.institution ?? null,
          q.state ?? null,
        ]
      )

      return id
    } catch (err) {
      console.error("❌ add question error:", err)
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  // ===================================================================
  // UPDATE QUESTION
  // ===================================================================

  const updateQuestion = async (id: string, patch: any) => {
    loading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()
      const fields = { ...patch }

      if ("explanation" in fields) {
        fields.explanation =
          fields.explanation != null ? JSON.stringify(fields.explanation) : null
      }

      if ("question" in fields) {
        fields.question_html = toHtml(fields.question)
      }

      if ("solution" in fields) {
        fields.solution_html = toHtml(fields.solution)
      }

      if ("options" in fields) {
        fields.options_html = JSON.stringify(optionsToHtml(fields.options))
        fields.options = JSON.stringify(fields.options)
      }

      if ("hasPassage" in fields) {
        fields.hasPassage = fields.hasPassage ? 1 : 0
      }

      const keys = Object.keys(fields)
      if (!keys.length) return

      const setClause = keys.map((key) => `${key} = ?`).join(", ")
      const values = keys.map((key) => fields[key])

      await db.execute(`UPDATE questions SET ${setClause} WHERE id = ?`, [
        ...values,
        id,
      ])
    } catch (err) {
      console.error("❌ update question error:", err)
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  // ===================================================================
  // DELETE QUESTION
  // ===================================================================

  const deleteQuestion = async (id: string) => {
    loading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()

      await db.execute(`DELETE FROM questions WHERE id = ?`, [id])

      if (currentQuestion.value?.id === id) {
        currentQuestion.value = null
      }

      results.value = results.value.filter((question) => question.id !== id)
    } catch (err) {
      console.error("❌ delete question error:", err)
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  // ===================================================================
  // GET ALL AVAILABLE SUBJECTS
  // ===================================================================

  const getAllSubjects = async () => {
    subjectsLoading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()

      const rows = await db.select<any[]>(
        `
        SELECT
          subject,
          COUNT(*) AS questionCount
        FROM questions
        WHERE subject IS NOT NULL
          AND TRIM(subject) != ''
        GROUP BY subject
        ORDER BY subject COLLATE NOCASE
        `
      )

      const list: SubjectItem[] = rows.map((row) => ({
        subject: String(row.subject),
        questionCount: Number(row.questionCount || 0),
      }))

      subjects.value = list
      return list
    } catch (err) {
      console.error("❌ get all subjects error:", err)
      error.value = err
      subjects.value = []
      return []
    } finally {
      subjectsLoading.value = false
    }
  }

  // ===================================================================
  // GET ALL TOPICS BY SUBJECT
  // ===================================================================

  const getTopicsBySubject = async (subject: string) => {
    if (!subject || !subject.trim()) {
      topics.value = []
      return []
    }

    try {
      const db = await getQuestionsDB()

      const rows = await db.select<any[]>(
        `
        SELECT
          topic,
          COUNT(*) AS questionCount
        FROM questions
        WHERE subject = ?
          AND topic IS NOT NULL
          AND TRIM(topic) != ''
        GROUP BY topic
        ORDER BY topic COLLATE NOCASE
        `,
        [normalizeSubjectId(subject)]
      )

      const list: TopicItem[] = rows.map((row) => ({
        topic: String(row.topic),
        questionCount: Number(row.questionCount || 0),
      }))

      topics.value = list
      return list
    } catch (err) {
      console.error("❌ get topics by subject error:", err)
      error.value = err
      topics.value = []
      return []
    }
  }

  const loadSubjects = async () => await getAllSubjects()
  const loadTopics = async (subject: string) => await getTopicsBySubject(subject)

  // ===================================================================
  // CLEAR
  // ===================================================================

  const clear = () => {
    results.value = []
    currentQuestion.value = null
    error.value = null
    topics.value = []
  }

  // ===================================================================
  // GET RANDOM QUESTIONS
  // ===================================================================
  // excludePassages: true  -> never return questions that belong to a
  // comprehension / cloze passage (those are served as full sets by
  // getPassageSets, so they never appear alone).
  // ===================================================================

  const getQuestions = async ({
    subject = null,
    year = null,
    examType = null,
    topic = null,
    limit = 40,
    excludePassages = false,
  }: {
    subject?: string | null
    year?: number | null
    examType?: string | null
    topic?: string | null
    limit?: number
    excludePassages?: boolean
  } = {}) => {
    loading.value = true
    error.value = null

    try {
      const db = await getQuestionsDB()

      const conditions: string[] = []
      const params: any[] = []

      if (subject) {
        conditions.push("q.subject = ?")
        params.push(normalizeSubjectId(subject))
      }

      if (year) {
        conditions.push("q.year = ?")
        params.push(year)
      }

      if (examType) {
        conditions.push("q.examType = ?")
        params.push(examType)
      }

      if (topic) {
        conditions.push("q.topic = ?")
        params.push(topic)
      }

      if (excludePassages) {
        conditions.push(
          `(p.passage_type IS NULL OR p.passage_type NOT IN ${PASSAGE_TYPES_SQL})`
        )
      }

      const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""

      params.push(Number(limit))

      const rows = await db.select<any[]>(
        `
        SELECT
          q.*,
          p.passage_text AS passage_text,
          p.passage_html AS passage_html_text,
          p.passage_type AS passage_type
        FROM questions q
        LEFT JOIN passages p ON p.passage_id = q.passage_id
        ${where}
        ORDER BY RANDOM()
        LIMIT ?
        `,
        params
      )

      return rows.map((row) => normalizeQuestion(row))
    } catch (err) {
      console.error("❌ get questions error:", err)
      error.value = err
      return []
    } finally {
      loading.value = false
    }
  }

  // ===================================================================
  // GET PASSAGE SETS
  // ===================================================================
  // Picks random passages of one type ("comprehension" | "cloze") and
  // returns each with ALL of its questions, in order.
  //
  //   const sets = await getPassageSets({
  //     subject: "english-language",
  //     type: "comprehension",
  //     count: 2,
  //   })
  //   sets[0].questions  -> every question sharing that passage
  // ===================================================================

  const getPassageSets = async ({
    subject,
    type,
    count = 1,
    year = null,
    minQuestions = 3,
    excludeIds = [],
  }: {
    subject: string
    type: "comprehension" | "cloze"
    count?: number
    year?: number | null
    minQuestions?: number
    excludeIds?: string[]
  }): Promise<PassageSet[]> => {
    if (!subject || count <= 0) return []

    try {
      const db = await getQuestionsDB()
      const subjectId = normalizeSubjectId(subject)

      const params: any[] = [subjectId, type, minQuestions]
      let yearClause = ""
      let excludeClause = ""

      if (year) {
        yearClause = `
          AND EXISTS (
            SELECT 1 FROM questions qy
            WHERE qy.passage_id = p.passage_id AND qy.year = ?
          )`
        params.push(year)
      }

      if (excludeIds.length) {
        excludeClause = `AND p.passage_id NOT IN (${excludeIds
          .map(() => "?")
          .join(",")})`
        params.push(...excludeIds)
      }

      params.push(Number(count))

      const passageRows = await db.select<any[]>(
        `
        SELECT p.passage_id
        FROM passages p
        WHERE p.subject = ?
          AND p.passage_type = ?
          AND p.passage_text IS NOT NULL
          AND TRIM(p.passage_text) != ''
          AND (
            SELECT COUNT(*) FROM questions qc
            WHERE qc.passage_id = p.passage_id
          ) >= ?
          ${yearClause}
          ${excludeClause}
        ORDER BY RANDOM()
        LIMIT ?
        `,
        params
      )

      const sets: PassageSet[] = []

      for (const { passage_id } of passageRows) {
        const rows = await db.select<any[]>(
          `
          SELECT
            q.*,
            p.passage_text AS passage_text,
            p.passage_html AS passage_html_text,
            p.passage_type AS passage_type
          FROM questions q
          JOIN passages p ON p.passage_id = q.passage_id
          WHERE q.passage_id = ?
          ORDER BY q.rowid
          `,
          [passage_id]
        )

        let questions = rows.map((row) => normalizeQuestion(row)).filter(Boolean)

        // cloze: keep the questions in gap order (11, 12, 13 ...)
        if (type === "cloze") {
          questions = questions
            .map((question: any, index: number) => ({ question, index }))
            .sort((a, b) => {
              const ga = gapNumberOf(a.question.question) ?? 9999
              const gb = gapNumberOf(b.question.question) ?? 9999
              return ga - gb || a.index - b.index
            })
            .map((item) => item.question)
        }

        if (questions.length) {
          sets.push({ passageId: String(passage_id), type, questions })
        }
      }

      return sets
    } catch (err) {
      console.error("❌ get passage sets error:", err)
      error.value = err
      return []
    }
  }

  // ===================================================================
  // RETURN
  // ===================================================================

  return {
    // state
    results,
    currentQuestion,
    subjects,
    topics,
    subjectsLoading,
    loading,
    error,

    // search
    search,

    // questions
    getQuestions,
    getPassageSets,
    loadQuestion,
    addQuestion,
    updateQuestion,
    deleteQuestion,

    // subjects
    getAllSubjects,
    loadSubjects,

    // topics
    getTopicsBySubject,
    loadTopics,

    // utility
    clear,
  }
}
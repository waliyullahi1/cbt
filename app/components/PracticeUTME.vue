<template>
  <div
    class="absolute inset-0 flex min-h-0 w-full flex-col overflow-hidden bg-gradient-to-b from-[#ece8fb] via-[#f4f2fc] to-[#f7f7fb] text-[#0A2A66]"
  >
    <!-- MOBILE HEADER -->
    <header
      class="sticky top-0 z-20 block shrink-0 bg-white/80 backdrop-blur-[8px] sm:hidden"
    >
      <div class="flex h-12 items-center gap-1 px-2">
        <button
          type="button"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 p-0.5 shadow-[0_2px_8px_rgba(20,49,109,0.09)] active:bg-primary/20"
          aria-label="Open menu"
          @click="menuOpen = true"
        >
          <img src="/images/logos.svg" alt="" />
        </button>

        <span class="min-w-0 flex-1 truncate pl-1.5 text-[15px] font-bold tracking-tight">
          Exam Preparation
        </span>

        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0A2A66] active:bg-slate-100"
          aria-label="Go home"
          @click="goHome"
        >
          <Icon name="lucide:house" class="h-5 w-5" />
        </button>
      </div>
    </header>

    <!-- MAIN CONTENT -->
    <main class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div class="mx-auto w-full max-w-5xl pb-4">
        <!-- HERO + STATS -->
        <section
          class="relative mx-2 mt-2 overflow-hidden rounded-2xl bg-primary text-white shadow-[0_2px_8px_rgba(10,42,102,0.06)] sm:mx-4 sm:mt-4"
        >
          <div class="relative z-10 flex items-start justify-between gap-3 px-3.5 py-3.5 sm:p-5">
            <div class="min-w-0">
              <div class="mb-1 flex items-center gap-1.5 text-indigo-200">
                <Icon name="lucide:graduation-cap" class="h-3.5 w-3.5" />
                <span class="text-[10px] font-semibold">Exam Preparation</span>
              </div>

              <h1 class="text-[15px] font-extrabold leading-tight sm:text-2xl">
                Build your practice exam
              </h1>

              <p class="mt-1 text-[11px] leading-snug text-indigo-100/90 sm:text-sm">
                Pick your subjects, tune the settings, then start.
              </p>

              <button
                type="button"
                class="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-bold text-[#1e1b4b] transition active:brightness-90 sm:text-sm"
                @click="openSubjectModal"
              >
                <Icon name="lucide:plus" class="h-3.5 w-3.5" />
                Select Subjects
              </button>
            </div>

            <button
              type="button"
              class="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 sm:flex"
              aria-label="Go home"
              @click="goHome"
            >
              <Icon name="lucide:house" class="h-5 w-5" />
            </button>
          </div>

          <!-- stats strip -->
          <div class="relative z-10 grid grid-cols-2 border-t border-white/15 bg-black/10">
            <div class="flex items-center gap-2 px-3.5 py-2 sm:px-5">
              <Icon name="lucide:layers-3" class="h-4 w-4 text-indigo-200" />
              <p>
                <span class="text-[15px] font-extrabold">{{ selectedSubjects.length }}</span>
                <span class="ml-1 text-[10px] text-indigo-100">Subjects</span>
              </p>
            </div>

            <div class="flex items-center gap-2 border-l border-white/15 px-3.5 py-2 sm:px-5">
              <Icon name="lucide:file-text" class="h-4 w-4 text-emerald-200" />
              <p>
                <span class="text-[15px] font-extrabold">{{ totalQuestions }}</span>
                <span class="ml-1 text-[10px] text-indigo-100">Questions</span>
              </p>
            </div>
          </div>

          <!-- decoration -->
          <div
            class="pointer-events-none absolute -right-4 -top-4 h-28 w-28 text-indigo-300 opacity-15"
          >
            <Icon name="lucide:graduation-cap" class="h-full w-full" />
          </div>
        </section>

        <!-- SECTION TITLE -->
        <section class="mt-4 flex items-end justify-between px-2 sm:px-4">
          <div class="min-w-0">
            <h2 class="text-[13px] font-extrabold">Your Subjects</h2>
            <p class="text-[10px] text-[#5B6E8F]">Customize each subject before starting.</p>
          </div>

          <button
            type="button"
            class="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-[#0B63F6] active:bg-white/70"
            @click="openSubjectModal"
          >
            <Icon name="lucide:plus" class="h-3.5 w-3.5" />
            Add
          </button>
        </section>

        <!-- EMPTY STATE -->
        <section
          v-if="filteredSubjects.length === 0"
          class="mx-2 mt-2 rounded-2xl bg-white px-3 py-8 text-center shadow-[0_2px_8px_rgba(10,42,102,0.06)] sm:mx-4"
        >
          <div
            class="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#DCE9FF] text-[#1A66F5]"
          >
            <Icon name="lucide:book-open" class="h-5 w-5" />
          </div>

          <h3 class="text-[13px] font-extrabold">No subjects yet</h3>
          <p class="mt-1 text-[10px] text-[#5B6E8F]">Select a subject to get started.</p>

          <button
            type="button"
            class="mt-3 rounded-full bg-[#1A66F5] px-4 py-2 text-[11px] font-bold text-white active:brightness-90"
            @click="openSubjectModal"
          >
            Select Subject
          </button>
        </section>

        <!-- SUBJECT CARDS -->
        <section
          v-else
          class="mt-2 grid grid-cols-1 gap-3 px-2 sm:grid-cols-3 sm:px-4 xl:grid-cols-3"
        >
          <article
            v-for="subject in filteredSubjects"
            :key="subject.id"
            class="overflow-hidden rounded-2xl bg-white shadow-[0_2px_8px_rgba(10,42,102,0.06)]"
          >
            <!-- card header -->
            <div class="flex items-center gap-2.5 px-3 py-3">
              <div
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                :class="getSubjectColor(subject.id).bg"
              >
                <Icon
                  :name="getSubjectIcon(subject.id)"
                  class="h-5 w-5"
                  :class="getSubjectColor(subject.id).text"
                />
              </div>

              <div class="min-w-0 flex-1">
                <h3 class="truncate text-[13px] font-bold leading-tight">
                  {{ subject.name }}
                </h3>
                <p class="mt-0.5 text-[10px] text-[#5B6E8F]">
                  {{ subject.questions }} questions ·
                  {{ subject.year === "all" ? "All years" : subject.year }}
                </p>
              </div>

              <button
                type="button"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#8c8b96] transition hover:bg-red-50 hover:text-red-500"
                title="Remove subject"
                @click="removeSubject(subject)"
              >
                <Icon name="lucide:x" class="h-4 w-4" />
              </button>
            </div>

            <!-- card settings -->
            <div class="border-t border-gray-100 bg-[#f7f7fb] px-3 py-3">
              <div class="grid grid-cols-2 gap-2">
                <!-- year -->
                <div class="min-w-0">
                  <label
                    class="mb-1 flex items-center gap-1 text-[10px] font-semibold text-[#8A99B3]"
                  >
                    <Icon name="lucide:calendar-days" class="h-3 w-3" />
                    Year
                  </label>

                  <div class="relative">
                    <select
  v-model="subject.year"
  class="w-full appearance-none rounded-xl border border-slate-200/70 bg-white px-2.5 py-1.5 pr-6 text-[12px] text-[#0A2A66] outline-none focus:border-[#1A66F5]"
>
  <option value="all">All Years</option>
    {{subject.year}}
  <option
    v-for="year in getAvailableYears(subject)"
    :key="year"
    :value="year"
  >
    {{ year }}
  </option>
</select>

                    <Icon
                      name="lucide:chevron-down"
                      class="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8c8b96]"
                    />
                  </div>
                </div>

                <!-- question count -->
                <div class="min-w-0">
                  <label
                    class="mb-1 flex items-center gap-1 text-[10px] font-semibold text-[#8A99B3]"
                  >
                    <Icon name="lucide:list-ordered" class="h-3 w-3" />
                    Questions
                  </label>

                  <div class="relative">
                    <select
                      v-model="subject.questions"
                      class="w-full appearance-none rounded-xl border border-slate-200/70 bg-white px-2.5 py-1.5 pr-6 text-[12px] text-[#0A2A66] outline-none focus:border-[#1A66F5]"
                    >
                      <option
                        v-for="number in subject.questionOptions"
                        :key="number"
                        :value="number"
                      >
                        {{ number }} Questions
                      </option>
                    </select>

                    <Icon
                      name="lucide:chevron-down"
                      class="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8c8b96]"
                    />
                  </div>
                </div>
              </div>

              <!-- topics -->
              <button
                type="button"
                class="mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white px-2.5 py-2 text-left transition active:bg-slate-50"
                @click="openTopicModal(subject)"
              >
                <div class="flex min-w-0 items-center gap-2">
                  <Icon name="lucide:folder-open" class="h-4 w-4 shrink-0 text-[#1A66F5]" />

                  <div class="min-w-0">
                    <p class="text-[10px] font-semibold text-[#8A99B3]">Topics</p>
                    <p class="truncate text-[11px] text-[#0A2A66]">
                      {{ getTopicLabel(subject) }}
                    </p>
                  </div>
                </div>

                <div class="flex shrink-0 items-center gap-1">
                  <span
                    v-if="!isSubscribed"
                    class="flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-600"
                  >
                    <Icon name="lucide:lock" class="h-3 w-3" />
                    Pro
                  </span>

                  <span v-else class="text-[11px] font-bold text-[#0B63F6]">Edit</span>

                  <Icon name="lucide:chevron-right" class="h-3.5 w-3.5 text-[#8c8b96]" />
                </div>
              </button>
            </div>
          </article>
        </section>

        <!-- USER PROFILE (hidden for now) -->
        <section
          class="mx-2 mt-3 hidden rounded-2xl bg-white p-3 shadow-[0_2px_8px_rgba(10,42,102,0.06)] sm:mx-4"
        >
          <div class="mb-2 flex items-center gap-1.5">
            <Icon name="lucide:user-round" class="h-4 w-4 text-[#1A66F5]" />
            <div class="min-w-0">
              <h3 class="text-[13px] font-extrabold">Student Profile</h3>
              <p class="text-[10px] text-[#5B6E8F]">Save your name for your practice session.</p>
            </div>
          </div>

          <input
            v-model="appState.currentsuser"
            type="text"
            list="students"
            placeholder="Enter your name"
            class="w-full rounded-xl border border-slate-200/70 bg-[#f7f7fb] px-3 py-2 text-[12px] text-[#0A2A66] outline-none transition focus:border-[#1A66F5] focus:bg-white"
          />

          <datalist id="students">
            <option v-for="user in appState.users || []" :key="user" :value="user" />
          </datalist>
        </section>

        <!-- EXAM SETTINGS -->
        <section class="mt-3 px-2 sm:px-4">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-2xl bg-white px-3 py-3 shadow-[0_2px_8px_rgba(10,42,102,0.06)]"
            @click="showSettings = !showSettings"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <div
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E6E1FA] text-[#3B2BB8]"
              >
                <Icon name="lucide:settings-2" class="h-4 w-4" />
              </div>

              <div class="min-w-0 text-left">
                <h3 class="text-[13px] font-bold leading-tight">Exam Settings</h3>
                <p class="mt-0.5 text-[10px] text-[#5B6E8F]">
                  {{ examModeLabel }} · {{ formatDurationLabel(examDuration) }}
                </p>
              </div>
            </div>

            <Icon
              :name="showSettings ? 'lucide:chevron-up' : 'lucide:chevron-down'"
              class="h-4 w-4 shrink-0 text-[#8c8b96]"
            />
          </button>

          <div
            v-if="showSettings"
            class="mt-2 space-y-3 rounded-2xl bg-white p-3 shadow-[0_2px_8px_rgba(10,42,102,0.06)]"
          >
            <!-- mode -->
            <div>
              <label class="mb-1.5 block text-[11px] font-bold">Examination Mode</label>

              <div class="grid grid-cols-3 rounded-full bg-[#f0eff4] p-0.5">
                <button
                  v-for="mode in examModes"
                  :key="mode.value"
                  type="button"
                  class="rounded-full py-1.5 text-[11px] font-bold transition"
                  :class="
                    examMode === mode.value
                      ? 'bg-[#1A66F5] text-white shadow-sm'
                      : 'text-[#5B6E8F] active:bg-white'
                  "
                  @click="examMode = mode.value"
                >
                  {{ mode.label }}
                </button>
              </div>
            </div>

            <!-- duration -->
            <div>
              <label class="mb-1.5 block text-[11px] font-bold">Exam Duration</label>

              <div class="grid grid-cols-2 gap-2">
                <label class="text-[10px] font-semibold text-[#8A99B3]">
                  Hours
                  <select
                    v-model.number="examDurationHours"
                    class="mt-1 w-full rounded-xl border border-slate-200/70 bg-[#f7f7fb] px-2.5 py-1.5 text-[12px] font-normal text-[#0A2A66] outline-none focus:border-[#1A66F5] focus:bg-white"
                  >
                    <option v-for="hour in durationHours" :key="hour" :value="hour">
                      {{ String(hour).padStart(2, "0") }} hr
                    </option>
                  </select>
                </label>

                <label class="text-[10px] font-semibold text-[#8A99B3]">
                  Minutes
                  <select
                    v-model.number="examDurationMinutes"
                    class="mt-1 w-full rounded-xl border border-slate-200/70 bg-[#f7f7fb] px-2.5 py-1.5 text-[12px] font-normal text-[#0A2A66] outline-none focus:border-[#1A66F5] focus:bg-white"
                  >
                    <option v-for="minute in durationMinutes" :key="minute" :value="minute">
                      {{ String(minute).padStart(2, "0") }} min
                    </option>
                  </select>
                </label>
              </div>

              <p class="mt-1 text-[10px] text-[#5B6E8F]">
                Duration: {{ formatDurationLabel(examDuration) }}
              </p>
            </div>

            <!-- shuffle questions -->
            <label
              class="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-[#f7f7fb] px-2.5 py-2"
            >
              <div class="flex min-w-0 items-center gap-2">
                <Icon name="lucide:shuffle" class="h-4 w-4 shrink-0 text-[#3B2BB8]" />
                <div class="min-w-0">
                  <p class="text-[12px] font-bold">Shuffle Questions</p>
                  <p class="text-[10px] text-[#5B6E8F]">Randomize question order</p>
                </div>
              </div>

              <input
                v-model="shuffleQuestions"
                type="checkbox"
                class="h-4 w-4 rounded border-gray-300 accent-[#1A66F5]"
              />
            </label>

            <!-- shuffle options -->
            <label
              class="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-[#f7f7fb] px-2.5 py-2"
            >
              <div class="flex min-w-0 items-center gap-2">
                <Icon name="lucide:list-restart" class="h-4 w-4 shrink-0 text-emerald-600" />
                <div class="min-w-0">
                  <p class="text-[12px] font-bold">Shuffle Options</p>
                  <p class="text-[10px] text-[#5B6E8F]">Randomize answer choices</p>
                </div>
              </div>

              <input
                v-model="shuffleOptions"
                type="checkbox"
                class="h-4 w-4 rounded border-gray-300 accent-[#1A66F5]"
              />
            </label>
          </div>
        </section>
      </div>

      <!-- BOTTOM ACTION BAR -->
      <div
        class="sticky bottom-0 z-20 bg-white/90 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_14px_rgba(10,42,102,0.08)] backdrop-blur-[8px] sm:px-4"
      >
        <div class="mx-auto flex w-full max-w-5xl items-center gap-2">
          <button
            type="button"
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f0eff4] text-[#5B6E8F] transition active:bg-slate-200"
            title="Exam instructions"
            @click="openInstructions"
          >
            <Icon name="lucide:info" class="h-4 w-4" />
          </button>

          <div class="hidden min-w-0 shrink-0 text-[10px] leading-4 text-[#5B6E8F] sm:block">
            <p class="text-[12px] font-bold text-[#0A2A66]">{{ totalQuestions }} questions</p>
            <p>{{ selectedSubjects.length }} subject{{ selectedSubjects.length === 1 ? "" : "s" }}</p>
          </div>

          <button
            type="button"
            :disabled="isStarting"
            class="flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 text-[13px] font-bold text-white shadow-[0_4px_10px_rgba(20,49,109,0.25)] transition hover:bg-primary/95 active:brightness-125 disabled:cursor-not-allowed disabled:opacity-60"
            @click="startExam"
          >
            <Icon
              :name="isStarting ? 'lucide:loader-circle' : 'lucide:play'"
              class="h-4 w-4 shrink-0"
              :class="{ 'animate-spin': isStarting }"
            />

            <span class="truncate">
              {{ isStarting ? "Preparing Exam..." : "Start Exam" }}
            </span>

            <Icon v-if="!isStarting" name="lucide:arrow-right" class="h-4 w-4 shrink-0" />
          </button>
        </div>
      </div>
      <div class="h-20 w-full sm:h-0"></div>
    </main>

    <!-- INSTRUCTIONS MODAL -->
    <Teleport to="body">
      <div
        v-if="showInstructions"
        class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2 backdrop-blur-sm sm:items-center"
        @click.self="showInstructions = false"
      >
        <div class="w-full max-w-md rounded-2xl bg-white p-4 shadow-2xl sm:p-5">
          <div class="mb-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <div
                class="flex h-8 w-8 items-center justify-center rounded-full bg-[#DCE9FF] text-[#1A66F5]"
              >
                <Icon name="lucide:info" class="h-4 w-4" />
              </div>

              <h2 class="text-[15px] font-extrabold text-[#0A2A66]">Exam Instructions</h2>
            </div>

            <button
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-full bg-[#f0eff4] text-[#5B6E8F] active:bg-slate-200"
              @click="showInstructions = false"
            >
              <Icon name="lucide:x" class="h-4 w-4" />
            </button>
          </div>

          <ul class="space-y-2.5">
            <li class="flex items-start gap-2 text-[12px] leading-snug text-[#5B6E8F]">
              <Icon name="lucide:check-circle" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              Select the subjects you want to practice.
            </li>

            <li class="flex items-start gap-2 text-[12px] leading-snug text-[#5B6E8F]">
              <Icon name="lucide:calendar-days" class="mt-0.5 h-4 w-4 shrink-0 text-[#1A66F5]" />
              Choose your preferred year, topics, and question count.
            </li>

            <li class="flex items-start gap-2 text-[12px] leading-snug text-[#5B6E8F]">
              <Icon name="lucide:clock" class="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
              Complete the examination before the timer ends.
            </li>

            <li class="flex items-start gap-2 text-[12px] leading-snug text-[#5B6E8F]">
              <Icon name="lucide:shuffle" class="mt-0.5 h-4 w-4 shrink-0 text-purple-500" />
              You can shuffle questions and answer options.
            </li>
          </ul>

          <button
            type="button"
            class="mt-4 w-full rounded-full bg-[#1A66F5] py-2.5 text-[13px] font-bold text-white transition active:brightness-90"
            @click="showInstructions = false"
          >
            Got It
          </button>
        </div>
      </div>
    </Teleport>

    <!-- SUBJECT SELECTOR -->
    <SelectSubject
      v-model="showSubjectModal"
      v-model:modelSubjects="selectedSubjects"
      :subjects="available"
    />

    <!-- TOPIC SELECTOR (subscribers only) -->
    <TopicSelector
      v-if="activeSubject"
      v-model="showTopicModal"
      v-model:modelTopics="activeSubject.topics"
      :topics="activeSubjectTopics"
    />

    <!-- SUBSCRIBE PROMPT -->
    <SubscribePrompt
      v-model="showSubscribe"
      :message="subscribeMessage"
      to=""
      @subscribe="goToActivation"
    />
  </div>
</template>
 <script setup>

import { ref, computed, watch, onMounted } from "vue";
import subjectsdetails from "~/data/subjectdetail.js";
import { isSoftwareActivated } from "~/composables/useSoftwareSecurity";
import {
  durationToSeconds,
  formatDurationLabel,
  secondsToDuration,
} from "~/utils/examTime";
import {
  getSubjectIcon,
  getSubjectColor,
  normalizeSubjectId,
} from "~/utils/subjectMeta";

const { getQuestions, getPassageSets, getTopicsBySubject, loadSubjects } =
  useQuestionSearch();

/*
|--------------------------------------------------------------------------
| Emits & App State
|--------------------------------------------------------------------------
*/

const emit = defineEmits(["gohome"]);
const appState = useAppState();
const available = ref([]);

/*
|--------------------------------------------------------------------------
| Exam year rules (change these numbers when a new year is added)
|--------------------------------------------------------------------------
| English Language uses ENGLISH_YEAR, every other subject uses OTHER_YEAR.
| - This is the year that is selected when a subject is added.
| - Free users are always held to this year (they never get "All Years").
| - Subscribers can still pick any year or "All Years" from the dropdown.
|--------------------------------------------------------------------------
*/

const ENGLISH_YEAR = 2026;
const OTHER_YEAR = 2026;

/*
|--------------------------------------------------------------------------
| English passage settings (change these numbers to tune the exam)
|--------------------------------------------------------------------------
| Each English exam gets exactly ONE reading passage and ONE gap-fill
| (cloze) passage. Every question of a chosen passage is included, so the
| passage always shows with all its questions.
|--------------------------------------------------------------------------
*/

const COMPREHENSION_PASSAGES = [1, 1]; // min, max reading passages
const CLOZE_PASSAGES = [1, 1]; // min, max fill-the-gap passages
const PASSAGE_SHARE = 0.8; // passages use at most 80% of the questions

// true  = if the student picks ONLY passage topics, keep adding passages
//         until the exam is full
// false = never add more than the numbers above
const FILL_WITH_MORE_PASSAGES = false;

const COMPREHENSION_TOPIC = "Comprehension";
const CLOZE_TOPIC = "Cloze Passage (Gap Filling)";
const PASSAGE_TOPICS = [COMPREHENSION_TOPIC, CLOZE_TOPIC];

const isEnglish = (subject) =>
  normalizeSubjectId(subject.id) === "english-language";

// Set to false to silence the timing logs once you are done measuring
const DEBUG_TIMING = true;

/*
|--------------------------------------------------------------------------
| Subscription
|--------------------------------------------------------------------------
*/

// Opens the same page as the "Activate account" button on the index page
const goToActivation = () => {
  pendingExam.value = false; // don't open the exam after the prompt closes
  appState.value.currentPage = "ACTIVATEPRODUCT";
  appState.value.showSecond = true;
};

const checkSubscribed = () => {
  try {
    const v = isSoftwareActivated;
    return !!(typeof v === "function" ? v() : v?.value);
  } catch {
    return false;
  }
};

const isSubscribed = ref(false);

const refreshSubscription = () => {
  isSubscribed.value = checkSubscribed();
};

/*
|--------------------------------------------------------------------------
| UI State
|--------------------------------------------------------------------------
*/

const menuOpen = ref(false);
const searchQuery = ref("");
const activeCategory = ref("All");
const showSubjectModal = ref(false);
const showTopicModal = ref(false);
const showInstructions = ref(false);
const showSettings = ref(false);
const activeSubject = ref(null);
const activeSubjectTopics = ref([]);
const isStarting = ref(false);

// Subscribe prompt
const showSubscribe = ref(false);
const subscribeMessage = ref(
  "Please click the button below to subscribe and get full access."
);
const pendingExam = ref(false); // exam is ready, waiting for the prompt to close

const openSubscribePrompt = (message) => {
  subscribeMessage.value = message;
  showSubscribe.value = true;
};

// When the prompt closes (Maybe later, backdrop tap, or X) open the ready exam.
// If the user tapped Subscribe, pendingExam was cleared first, so no navigation.
watch(showSubscribe, async (open) => {
  if (!open && pendingExam.value) {
    pendingExam.value = false;
    await navigateTo("/exam");
  }
});

/*
|--------------------------------------------------------------------------
| Fetch Subjects
|--------------------------------------------------------------------------
*/

const fetchSubjects = async () => {
  try {
    const result = await loadSubjects();
    available.value = result;
  } catch (error) {
    console.error("Failed to load subjects:", error);
  }
};

/*
|--------------------------------------------------------------------------
| Exam Modes
|--------------------------------------------------------------------------
*/

const examModes = [
  { label: "Practice", value: "practice" },
  { label: "Exam", value: "exam" },
  { label: "Timed", value: "timed" },
];

/*
|--------------------------------------------------------------------------
| Default Questions & Marks
|--------------------------------------------------------------------------
| English Language: 60 questions = 100 marks
| Every other subject: 40 questions = 100 marks
|--------------------------------------------------------------------------
*/

const MARKS_PER_SUBJECT = 100;
const QUESTION_OPTIONS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const getDefaultQuestions = (id) =>
  normalizeSubjectId(id) === "english-language" ? 60 : 40;

const getSubjectMarks = (subject) =>
  Math.round(
    (Number(subject.questions || 0) / getDefaultQuestions(subject.id)) *
      MARKS_PER_SUBJECT
  );

/*
|--------------------------------------------------------------------------
| Selected Subjects
|--------------------------------------------------------------------------
*/

const selectedSubjects = ref([
  {
    id: "english-language",
    name: "English Language",
    icon: "lucide:book-open",
    description: "Test your knowledge of English language and comprehension.",
  },
]);

/*
|--------------------------------------------------------------------------
| Exam Settings
|--------------------------------------------------------------------------
*/

const examMode = ref("practice");
const examDurationHours = ref(2);
const examDurationMinutes = ref(0);
const durationHours = Array.from({ length: 100 }, (_, hour) => hour);
const durationMinutes = Array.from({ length: 60 }, (_, minute) => minute);
const examDuration = computed(() =>
  secondsToDuration(
    examDurationHours.value * 3600 + examDurationMinutes.value * 60
  )
);
const shuffleQuestions = ref(true);
const shuffleOptions = ref(true);

/*
|--------------------------------------------------------------------------
| Subject Helpers
|--------------------------------------------------------------------------
*/

const getSubjectDetails = (subject) => {
  return subjectsdetails.find((item) => item.id === subject.id);
};

// Years shown in the dropdown. Uses the same constants as the year rules above.
const getAvailableYears = (subject) => {
  const years = getSubjectDetails(subject)?.years ?? [];
  const latestAllowed = isEnglish(subject) ? ENGLISH_YEAR : OTHER_YEAR;

  return years
    .filter((year) => Number(year) <= latestAllowed)
    .sort((a, b) => Number(b) - Number(a));
};

// The year a subject starts with.
// If that year is not in the subject's year list, use its latest year.
const defaultYearFor = (subject) => {
  const years = getSubjectDetails(subject)?.years || [];
  const wanted = isEnglish(subject) ? ENGLISH_YEAR : OTHER_YEAR;

  const match = years.find((year) => String(year) === String(wanted));
  if (match !== undefined) return match;

  return years.at(-1) ?? "all";
};

/*
|--------------------------------------------------------------------------
| Topic cache
|--------------------------------------------------------------------------
| getTopicsBySubject used to be called again and again. Now each subject's
| topic list is fetched once and reused (the in-flight promise is cached too,
| so parallel callers share one request).
|--------------------------------------------------------------------------
*/

const topicsCache = new Map();

const getCachedTopics = (subjectId) => {
  if (!topicsCache.has(subjectId)) {
    const request = getTopicsBySubject(subjectId).catch((error) => {
      topicsCache.delete(subjectId); // don't cache failures
      throw error;
    });
    topicsCache.set(subjectId, request);
  }
  return topicsCache.get(subjectId);
};

/*
|--------------------------------------------------------------------------
| Filtered Subjects
|--------------------------------------------------------------------------
*/

const filteredSubjects = computed(() => {
  const query = searchQuery.value.toLowerCase().trim();

  return selectedSubjects.value.filter((subject) => {
    const matchesSearch =
      !query ||
      subject.name.toLowerCase().includes(query) ||
      subject.id.toLowerCase().includes(query);

    // "All" is the only category in use right now
    const matchesCategory = activeCategory.value === "All";

    return matchesSearch && matchesCategory;
  });
});

/*
|--------------------------------------------------------------------------
| Totals
|--------------------------------------------------------------------------
*/

const totalQuestions = computed(() => {
  return selectedSubjects.value.reduce(
    (total, subject) => total + Number(subject.questions || 0),
    0
  );
});

const totalMarks = computed(() => {
  return selectedSubjects.value.reduce(
    (total, subject) => total + getSubjectMarks(subject),
    0
  );
});

/*
|--------------------------------------------------------------------------
| Exam Mode Label
|--------------------------------------------------------------------------
*/

const examModeLabel = computed(() => {
  const mode = examModes.find((item) => item.value === examMode.value);
  return mode?.label || "Practice";
});

/*
|--------------------------------------------------------------------------
| Topic Helpers
|--------------------------------------------------------------------------
*/

const getTopicLabel = (subject) => {
  const count = subject.topics?.length || 0;

  if (!isSubscribed.value) return "All Topics (Subscribe to choose)";
  if (count === 0) return "All Topics";
  if (count === 1) return subject.topics[0];

  return `${count} Topics Selected`;
};

/*
|--------------------------------------------------------------------------
| Subject Creation
|--------------------------------------------------------------------------
*/

const createSubject = (subject) => {
  return {
    ...subject,
    year: defaultYearFor(subject),
    topics: [],
    questions: getDefaultQuestions(subject.id),
    questionOptions: [...QUESTION_OPTIONS],
  };
};

/*
|--------------------------------------------------------------------------
| Subject Selection
|--------------------------------------------------------------------------
*/

const isSelected = (subject) => {
  return selectedSubjects.value.some((item) => item.id === subject.id);
};

const toggleSubject = (subject) => {
  if (isSelected(subject)) {
    selectedSubjects.value = selectedSubjects.value.filter(
      (item) => item.id !== subject.id
    );
  } else {
    selectedSubjects.value.push(createSubject(subject));
  }
};

const removeSubject = (subject) => {
  selectedSubjects.value = selectedSubjects.value.filter(
    (item) => item.id !== subject.id
  );
};

const openSubjectModal = () => {
  showSubjectModal.value = true;
};

/*
|--------------------------------------------------------------------------
| Topic Modal
|--------------------------------------------------------------------------
| Free users see the subscribe prompt. Subscribers get topics loaded from
| the questions database, so names always match the `topic` column.
|--------------------------------------------------------------------------
*/

const openTopicModal = async (subject) => {
  refreshSubscription();

  if (!isSubscribed.value) {
    openSubscribePrompt(
      "Choosing topics is a subscriber feature. Subscribe to practice the topics you want."
    );
    return;
  }

  activeSubject.value = subject;

  try {
    const list = await getCachedTopics(subject.id);
    activeSubjectTopics.value = list.map((item) => item.topic);
  } catch (error) {
    console.error("Failed to load topics:", error);
    activeSubjectTopics.value = getSubjectDetails(subject)?.topics || [];
  }

  showTopicModal.value = true;
};

/*
|--------------------------------------------------------------------------
| Instructions
|--------------------------------------------------------------------------
*/

const openInstructions = () => {
  showInstructions.value = true;
};

/*
|--------------------------------------------------------------------------
| Shuffle Helpers
|--------------------------------------------------------------------------
*/

function shuffleArray(array) {
  const arr = [...array];

  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  return arr;
}

function shuffleQuestionOptions(question) {
  const entries = Object.entries(question.options || {}).filter(
    ([, value]) => value !== undefined && value !== null && value !== ""
  );

  const correctText = question.options?.[question.answer];

  for (let i = entries.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }

  const newOptions = {};
  let newAnswer = "";

  entries.forEach(([, value], index) => {
    const key = String.fromCharCode(97 + index);

    newOptions[key] = value;

    if (value === correctText) {
      newAnswer = key;
    }
  });

  return {
    ...question,
    options: newOptions,
    answer: newAnswer,
    userAnswer: null,
  };
}

/*
|--------------------------------------------------------------------------
| Question Picking Helpers
|--------------------------------------------------------------------------
| The pickers return "units": an array of arrays.
|   - a normal question is a unit of 1:        [q]
|   - a passage with its questions is a unit:  [q1, q2, q3, q4, q5]
| Units are shuffled as a whole, so passage questions always stay together.
|--------------------------------------------------------------------------
*/

const qid = (q) => String(q.id ?? q._id);

const randomBetween = (min, max) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const toUnits = (questions) => questions.map((question) => [question]);

const unitsSize = (units) => units.reduce((sum, unit) => sum + unit.length, 0);

// "all" or empty = no year filter
const yearOf = (subject) =>
  subject.year && subject.year !== "all" ? subject.year : null;

// English with a chosen year: use ONLY that year's questions, never borrow
const strictYear = (subject) => isEnglish(subject) && yearOf(subject) !== null;

// Free users can never get past years: "all" becomes the subject's year
const freeYearOf = (subject) => {
  const year = yearOf(subject);
  if (year !== null) return year;

  const fallback = defaultYearFor(subject);
  return fallback === "all" ? null : fallback;
};

// ---------- passage sets (English only) ----------

// No topics chosen = every topic is wanted
const wantsTopic = (subject, topic) =>
  !subject.topics?.length || subject.topics.includes(topic);

// The student chose topics, and every one of them is a passage topic
const onlyPassageTopics = (subject) =>
  !!subject.topics?.length &&
  subject.topics.every((topic) => PASSAGE_TOPICS.includes(topic));

const pickPassageUnits = async ({ subject, wanted, year, borrowYears }) => {
  const fillAll = onlyPassageTopics(subject);
  const budget = fillAll ? wanted : Math.floor(wanted * PASSAGE_SHARE);

  const units = [];
  const usedPassages = [];
  let used = 0;

  const jobs = [];

  if (wantsTopic(subject, COMPREHENSION_TOPIC)) {
    jobs.push({
      type: "comprehension",
      count: randomBetween(...COMPREHENSION_PASSAGES),
      minQuestions: 3,
    });
  }

  if (wantsTopic(subject, CLOZE_TOPIC)) {
    jobs.push({
      type: "cloze",
      count: randomBetween(...CLOZE_PASSAGES),
      minQuestions: 5,
    });
  }

  const addSets = (sets) => {
    for (const set of sets) {
      const size = set.questions.length;
      if (used + size > budget) continue; // would not fit, skip it

      units.push(set.questions);
      usedPassages.push(set.passageId);
      used += size;
    }
  };

  const fetchSets = async (job, count, exclude = []) => {
    let sets = await getPassageSets({
      subject: subject.id,
      type: job.type,
      count,
      year,
      minQuestions: job.minQuestions,
      excludeIds: [...usedPassages, ...exclude],
    });

    // Not enough in that year: borrow from other years (subscribers only)
    if (sets.length < count && borrowYears && year !== null) {
      const more = await getPassageSets({
        subject: subject.id,
        type: job.type,
        count: count - sets.length,
        year: null,
        minQuestions: job.minQuestions,
        excludeIds: [
          ...usedPassages,
          ...exclude,
          ...sets.map((set) => set.passageId),
        ],
      });

      sets = [...sets, ...more];
    }

    return sets;
  };

  // Comprehension and cloze are different passage types, so they can be
  // fetched at the same time. They are then added in a random order.
  const shuffledJobs = shuffleArray(jobs);
  const fetched = await Promise.all(
    shuffledJobs.map((job) => fetchSets(job, job.count))
  );

  fetched.forEach((sets) => addSets(sets));

  // Only passage topics were chosen and extra passages are allowed:
  // keep adding passages until the exam is full
  if (FILL_WITH_MORE_PASSAGES && fillAll && jobs.length) {
    let attempts = 0;

    while (used < wanted && attempts < 8) {
      attempts++;
      const job = jobs[randomBetween(0, jobs.length - 1)];
      const before = used;

      addSets(await fetchSets(job, 1));

      if (used === before && attempts >= jobs.length * 2) break;
    }
  }

  return units;
};

// ---------- normal questions ----------

// One request per topic, ALL AT ONCE. Then pick locally, round-robin,
// 2-3 questions per topic per visit, until wanted is reached.
const fillFromTopics = async ({
  subject,
  topics,
  wanted,
  year,
  picked,
  usedIds,
  excludePassages,
}) => {
  if (picked.length >= wanted || topics.length === 0) return;

  const results = await Promise.all(
    topics.map((topic) =>
      getQuestions({
        subject: subject.id,
        year,
        topic,
        limit: wanted + usedIds.size, // enough even if some are already picked
        excludePassages,
      })
        .then((rows) => shuffleArray(rows ?? []))
        .catch((error) => {
          console.error("Failed to load topic:", topic, error);
          return [];
        })
    )
  );

  let pools = shuffleArray(results.filter((pool) => pool.length));

  while (picked.length < wanted && pools.length > 0) {
    for (const pool of pools) {
      if (picked.length >= wanted) break;

      let take = randomBetween(2, 3);

      while (take > 0 && pool.length > 0 && picked.length < wanted) {
        const q = pool.shift();
        if (usedIds.has(qid(q))) continue;

        usedIds.add(qid(q));
        picked.push(q);
        take--;
      }
    }

    pools = pools.filter((pool) => pool.length > 0);
  }
};

// Fill from a year with NO topic filter (catches questions that have no topic set)
const fillWithoutTopic = async ({
  subject,
  wanted,
  year,
  picked,
  usedIds,
  excludePassages,
}) => {
  if (picked.length >= wanted) return;

  const rows =
    (await getQuestions({
      subject: subject.id,
      year,
      limit: wanted + usedIds.size, // over-fetch, some may be picked already
      excludePassages,
    })) ?? [];

  for (const q of shuffleArray(rows)) {
    if (picked.length >= wanted) break;
    if (usedIds.has(qid(q))) continue;
    usedIds.add(qid(q));
    picked.push(q);
  }
};

// Subscribed: selected year first, then borrow from other years until full
// (never for English with a chosen year)
const pickSubscribedSingles = async (subject, wanted) => {
  const english = isEnglish(subject);
  const picked = [];
  const usedIds = new Set();

  // English: the two passage topics are served as full sets, never as singles
  const dropPassageTopics = (list) =>
    english ? list.filter((topic) => !PASSAGE_TOPICS.includes(topic)) : list;

  const chosenTopics = dropPassageTopics(
    subject.topics?.length ? [...subject.topics] : []
  );

  let topics = chosenTopics;

  if (topics.length === 0) {
    const list = await getCachedTopics(subject.id);
    topics = dropPassageTopics(list.map((t) => t.topic));
  }

  const year = yearOf(subject); // null means "All Years"
  const excludePassages = english;

  // 1) Selected year, spread across topics
  await fillFromTopics({
    subject, topics, wanted, year, picked, usedIds, excludePassages,
  });

  // 2) Selected year, any question (only if the user didn't pick specific topics)
  if (chosenTopics.length === 0) {
    await fillWithoutTopic({
      subject, wanted, year, picked, usedIds, excludePassages,
    });
  }

  // 3) Still short: borrow from the other years (not for English with a chosen year)
  if (picked.length < wanted && year !== null && !strictYear(subject)) {
    await fillFromTopics({
      subject, topics, wanted, year: null, picked, usedIds, excludePassages,
    });

    if (chosenTopics.length === 0) {
      await fillWithoutTopic({
        subject, wanted, year: null, picked, usedIds, excludePassages,
      });
    }
  }

  return picked;
};

// ---------- one subject -> units ----------

const pickSubscribedUnits = async (subject, wanted) => {
  const english = isEnglish(subject);
  const year = yearOf(subject);

  const passageUnits = english
    ? await pickPassageUnits({
        subject,
        wanted,
        year,
        borrowYears: !strictYear(subject),
      })
    : [];

  // Only Comprehension / Cloze topics were chosen: the passages are the exam
  if (english && onlyPassageTopics(subject)) return passageUnits;

  const remaining = wanted - unitsSize(passageUnits);
  const singles =
    remaining > 0 ? await pickSubscribedSingles(subject, remaining) : [];

  return [...passageUnits, ...toUnits(singles)];
};

// Free: one fixed year only, never add more
const pickFreeUnits = async (subject, wanted) => {
  const english = isEnglish(subject);
  const year = freeYearOf(subject);

  const passageUnits = english
    ? await pickPassageUnits({ subject, wanted, year, borrowYears: false })
    : [];

  const remaining = wanted - unitsSize(passageUnits);

  const singles =
    remaining > 0
      ? (await getQuestions({
          subject: subject.id,
          year,
          limit: remaining,
          excludePassages: english,
        })) ?? []
      : [];

  return [...passageUnits, ...toUnits(singles)];
};

/*
|--------------------------------------------------------------------------
| Start Exam
|--------------------------------------------------------------------------
*/

const startExam = async () => {
  if (isStarting.value) return;

  appState.value.reviewQuestions = false;
  // Forget any old result that was being previewed
  appState.value.selectedSubjectsView = [];
  appState.value.examQuestionsView = [];
  appState.value.examResult = null;

  if (selectedSubjects.value.length === 0) {
    alert("Please select at least one subject.");
    return;
  }

  if (durationToSeconds(examDuration.value, 0) <= 0) {
    alert("Please choose an exam duration greater than zero.");
    return;
  }

  isStarting.value = true;

  try {
    if (DEBUG_TIMING) console.time("startExam total");

    refreshSubscription();
    const subscribed = isSubscribed.value;

    appState.value.selectedSubjects = selectedSubjects.value;

    appState.value.examSettings = {
      mode: examMode.value,
      duration: examDuration.value,
      shuffleQuestions: shuffleQuestions.value,
      shuffleOptions: shuffleOptions.value,
    };

    // All subjects are picked at the same time
    const perSubject = await Promise.all(
      selectedSubjects.value.map(async (subject) => {
        const wanted = Number(subject.questions) || 0;
        const label = `pick ${subject.id}`;

        if (DEBUG_TIMING) console.time(label);

        let units = subscribed
          ? await pickSubscribedUnits(subject, wanted)
          : await pickFreeUnits(subject, wanted);

        if (DEBUG_TIMING) console.timeEnd(label);

        // shuffle whole units, so passage questions stay together
        if (shuffleQuestions.value) {
          units = shuffleArray(units);
        }

        let questions = units.flat();

        if (shuffleOptions.value) {
          questions = questions.map((question) =>
            shuffleQuestionOptions(question)
          );
        }

        return { questions, wanted };
      })
    );

    // Promise.all keeps the order of selectedSubjects
    const examQuestions = perSubject.flatMap((item) => item.questions);
    const requested = perSubject.reduce((sum, item) => sum + item.wanted, 0);

    if (DEBUG_TIMING) console.timeEnd("startExam total");

    if (examQuestions.length === 0) {
      if (!subscribed) {
        openSubscribePrompt(
          "No free questions are available for this selection. Subscribe to unlock all years and topics."
        );
      } else {
        alert("No questions found for the selected subjects.");
      }
      return;
    }

    appState.value.examQuestions = examQuestions;

    // Free user got fewer questions than requested: show the prompt first.
    // The exam opens when the prompt closes (see the watch on showSubscribe).
    if (!subscribed && examQuestions.length < requested) {
      pendingExam.value = true;
      openSubscribePrompt(
        `Only ${examQuestions.length} of ${requested} questions are available on the free plan. Subscribe to get the full set.`
      );
      return;
    }

    if (DEBUG_TIMING) console.time("navigate to /exam");
    await navigateTo("/exam");
    if (DEBUG_TIMING) console.timeEnd("navigate to /exam");
  } catch (error) {
    console.error("Failed to start exam:", error);
    alert(
      `Unable to prepare the exam. Please try again.${
        error?.message ? ` Error: ${error.message}` : ""
      }`
    );
  } finally {
    isStarting.value = false;
  }
};

/*
|--------------------------------------------------------------------------
| Watch Selected Subjects
|--------------------------------------------------------------------------
*/

watch(
  selectedSubjects,
  (subjects) => {
    subjects.forEach((subject) => {
      if (!subject.year) {
        subject.year = defaultYearFor(subject);
      }

      if (!subject.topics) {
        subject.topics = [];
      }

      if (!subject.questions) {
        subject.questions = getDefaultQuestions(subject.id);
      }

      if (!subject.questionOptions) {
        subject.questionOptions = [...QUESTION_OPTIONS];
      }
    });
  },
  {
    immediate: true,
    deep: true,
  }
);

/*
|--------------------------------------------------------------------------
| Go Home
|--------------------------------------------------------------------------
*/

const goHome = () => {
  emit("gohome");
};

/*
|--------------------------------------------------------------------------
| Lifecycle
|--------------------------------------------------------------------------
*/

onMounted(() => {
  refreshSubscription();

  const savedSubjects = appState.value.selectedSubjects;

  if (savedSubjects?.length > 0) {
    selectedSubjects.value = savedSubjects.map((subject) =>
      normalizeSubjectId(subject.id ?? subject.subject ?? subject.name) ===
      "english-language"
        ? { ...subject, id: "english-language", name: "English Language" }
        : subject
    );

    const settings = appState.value.examSettings;

    if (settings) {
      examMode.value = settings.mode || "practice";
      const durationSeconds = durationToSeconds(settings.duration);
      examDurationHours.value = Math.floor(durationSeconds / 3600);
      examDurationMinutes.value = Math.floor((durationSeconds % 3600) / 60);
      shuffleQuestions.value = settings.shuffleQuestions ?? true;
      shuffleOptions.value = settings.shuffleOptions ?? true;
    }
  }

  fetchSubjects();
});

</script>
<style scoped>
/* Responsive, app-like layout polish for phones, tablets and desktop. */
:deep(*) {
  -webkit-tap-highlight-color: transparent;
}

:deep(button),
:deep(select),
:deep(input) {
  touch-action: manipulation;
}

:deep(button:focus-visible),
:deep(select:focus-visible),
:deep(input:focus-visible) {
  outline: 2px solid rgba(79, 70, 229, 0.7);
  outline-offset: 2px;
}

@media (max-width: 380px) {
  :deep(.grid.grid-cols-2) {
    gap: 0.5rem;
  }

  :deep(select) {
    padding-left: 0.5rem;
    padding-right: 1.35rem;
  }
}

.scrollbar-hide::-webkit-scrollbar {
  display: none;
}

.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

/* Keep every element inside its available width */
* {
  min-width: 0;
}

/* Compact form controls */
input,
select,
button {
  max-width: 100%;
}

/* Prevent long text from breaking the layout */
p,
h1,
h2,
h3,
span {
  overflow-wrap: anywhere;
}
</style>
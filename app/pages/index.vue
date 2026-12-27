<template>
  <div
    class="relative isolate block h-dvh w-full max-w-full overflow-hidden overscroll-none bg-[#F3F7FE] bg-cover bg-center sm:flex"
    style="background-image: url('/Image/background.png')"
  >
    <div
      class="relative flex h-full min-h-0 w-full flex-col bg-white/80 sm:bg-transparent"
    >
      <!-- Desktop / tablet background image (hidden on phones) -->
      <div
        class="fixed inset-0 -z-10 hidden bg-cover bg-center sm:block"
        style="background-image: url('/Image/background.png')"
      />
      <NotificationPrompt />
      <UpdateDialog />

      <!-- NAVIGATION (desktop / tablet only; phones use the header + tab bar below) -->
      <div class="hidden sm:contents">
        <NavigationNavbar
          @dictionary="openBook({ component: 'DICTIONARY' })"
          @bookmarks="openBook({ component: 'BOOKMARKS' })"
          @leaderboard="openBook({ component: 'LEADERBOARD' })"
        />
        <div class="h-28 w-full bg-amber-600"></div>
      </div>

      <!-- OVERLAY -->
      <div
        class="flex h-full min-h-0 w-full max-w-full items-center justify-center overflow-hidden p-0 sm:bg-black/10 sm:p-0"
      >
        <!-- MAIN BOOK CONTAINER -->
        <main
          class="relative h-dvh w-full max-w-full overflow-hidden rounded-none shadow-none [perspective:1800px] sm:h-[85vh] sm:max-w-[70%] sm:rounded-xl sm:shadow-[0_20px_45px_rgba(0,0,0,0.18)] md:h-[80vh] lg:h-[75vh]"
        >
          <!-- ====================================================== -->
          <!-- HOME PAGE -->
          <!-- ====================================================== -->
          <section
            :class="[
              'absolute inset-0 z-20 flex w-full max-w-full min-w-0 flex-col overflow-hidden bg-transparent p-0 transition-all duration-900 ease-in-out [transform-style:preserve-3d] [transform-origin:left_center]',
              appState.showSecond
                ? 'pointer-events-none rotate-y-[-110deg] opacity-0'
                : 'rotate-y-0 opacity-100',
            ]"
          >
            <!-- ================================================== -->
            <!-- MOBILE HOME (phones only) -->
            <!-- ================================================== -->
            <div
              class="relative flex h-full min-h-0 w-full flex-col pb-[calc(4rem+env(safe-area-inset-bottom,0px))] sm:hidden"
            >
              <!-- HEADER -->
              <header class="shrink-0">
                <div class="flex h-12 items-center gap-1 px-2">
                  <button
                    type="button"
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 p-0.5 shadow-[0_2px_8px_rgba(20,49,109,0.09)] active:bg-white/10"
                    aria-label="Open menu"
                    @click="menuOpen = true"
                  >
                    <img
                      src="/images/logos.svg"
                      alt="ExamTips"
                      class="h-full w-full object-contain"
                    />
                  </button>

                  <div class="flex min-w-0 flex-1 items-center gap-2.5">
                    <span class="truncate text-[15px] font-bold tracking-tight">
                      ExamTips
                    </span>
                  </div>

                  <button
                    type="button"
                    class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:bg-white/10"
                    aria-label="Notifications"
                    @click="openBook({ component: 'NOTIFICATIONS' })"
                  >
                    <Icon name="lucide:bell" class="h-5 w-5 text-black" />
                    <span
                      v-if="unreadTotal > 0"
                      class="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white"
                    >
                      {{ unreadTotal > 99 ? "99+" : unreadTotal }}
                    </span>
                  </button>
                </div>
              </header>

              <!-- SCROLL AREA -->
              <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
                <!-- Greeting + activate -->
                <div class="flex items-start justify-between gap-3 pt-4">
                  <div class="min-w-0">
                    <h1
                      class="text-[15px] font-extrabold leading-tight text-[#0A2A66]"
                    >
                      {{ greeting }} <span aria-hidden="true">👋</span>
                    </h1>
                    <p class="mt-0.5 text-xs text-[#5B6E8F]">
                      Ready to improve your score?
                    </p>
                  </div>

                  <button
                    type="button"
                    class="flex shrink-0 items-center gap-1.5 rounded-full bg-[#f5520c] px-3.5 py-2 text-[9px] font-semibold text-white shadow-[0_4px_10px_rgba(245,137,12,0.35)] active:bg-[#E07A05]"
                    @click="openBook({ component: 'ACTIVATEPRODUCT' })"
                  >
                    <Icon name="lucide:crown" class="h-3 w-3" />
                    Activate account
                  </button>
                </div>

                <!-- Banner carousel -->
                <div class="py-3">
                  <UiCarousel2 />
                </div>

                <!-- Feature cards -->
                <div class="mt-4 grid grid-cols-2 gap-1">
                  <button
                    v-for="item in dashboardItems"
                    :key="item.title"
                    type="button"
                    class="flex min-w-0 flex-col items-start rounded-sm border border-slate-200/70 bg-white p-2.5 text-left shadow-[0_2px_8px_rgba(10,42,102,0.06)] transition-transform duration-150 active:scale-[0.98]"
                    @click="openBook(item)"
                  >
                    <span
                      :class="[
                        'flex h-12 w-12 items-center justify-center rounded-full',
                        item.circle,
                      ]"
                    >
                      <Icon
                        :name="item.icon"
                        :class="['h-6 w-6', item.iconColor]"
                      />
                    </span>

                    <h2
                      class="mt-3 text-[12px] font-extrabold leading-tight text-[#0A2A66]"
                    >
                      {{ item.title }}
                    </h2>

                    <p
                      class="mt-1 line-clamp-2 text-[10px] leading-snug text-[#5B6E8F]"
                    >
                      {{ item.shortDescription }}
                    </p>
                  </button>
                </div>
              </div>

              <!-- SIDE MENU (drawer) -->
              <div
                :class="[
                  'absolute inset-0 z-50',
                  menuOpen ? '' : 'pointer-events-none',
                ]"
              >
                <div
                  :class="[
                    'absolute inset-0 bg-black/40 transition-opacity duration-300',
                    menuOpen ? 'opacity-100' : 'opacity-0',
                  ]"
                  @click="menuOpen = false"
                />

                <aside
                  :class="[
                    'absolute left-0 top-0 flex h-full w-[78%] max-w-[300px] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out',
                    menuOpen ? 'translate-x-0' : '-translate-x-full',
                  ]"
                >
                  <div
                    class="flex items-center gap-2.5 bg-[#0A2A66] px-4 pb-4 pt-[calc(env(safe-area-inset-top,0px)+1rem)] text-white"
                  >
                    <div
                      class="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1A66F5]"
                    >
                      <Icon name="lucide:graduation-cap" class="h-6 w-6" />
                    </div>
                    <span class="text-xl font-bold tracking-tight">ExamTips</span>
                  </div>

                  <nav class="flex-1 overflow-y-auto p-2">
                    <button
                      v-for="entry in menuItems"
                      :key="entry.component"
                      type="button"
                      class="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] font-semibold text-[#0A2A66] active:bg-slate-100"
                      @click="openFromMenu(entry.component)"
                    >
                      <Icon
                        :name="entry.icon"
                        class="h-5 w-5 text-[#1A66F5]"
                      />
                      {{ entry.label }}
                    </button>
                  </nav>
                </aside>
              </div>
            </div>

            <!-- ================================================== -->
            <!-- DESKTOP / TABLET HOME -->
            <!-- ================================================== -->
            <div class="hidden min-h-0 w-full flex-1 flex-col sm:flex">
              <!-- ACTIVATION BAR -->
              <section
                class="flex w-full max-w-full min-w-0 shrink-0 items-center justify-between gap-2 -xl  p-2 shadow-[0_2px_8px_rgba(0,0,0,0.05)] backdrop-blur-[8px] "
              >
                <div class="flex min-w-0 items-center gap-2">
                  <div
                    class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-yellow-400 text-white sm:h-10 sm:w-10"
                  >
                    <Icon
                      name="lucide:triangle-alert"
                      class="h-4 w-4 sm:h-5 sm:w-5"
                    />
                  </div>

                  <span
                    class="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] font-semibold text-green-700 sm:text-[13px]"
                  >
                    Welcome to your learning journey
                  </span>
                </div>

                <div class="flex min-w-0 shrink-0 items-center gap-1">
                  <span
                    class="hidden rounded-lg bg-yellow-400 px-3 py-2 text-center text-[11px] font-bold text-gray-900 md:block"
                  >
                    Unlock Premium Learning
                  </span>

                  <button
                    type="button"
                    class="rounded-full bg-orange-500 px-2.5 py-1.5 text-[10px] font-bold text-white transition-colors duration-200 hover:bg-orange-600 sm:px-3 sm:py-2 sm:text-xs"
                    @click="openBook({ component: 'ACTIVATEPRODUCT' })"
                  >
                    Activate
                  </button>
                </div>
              </section>

              <!-- DASHBOARD -->
              <section
                class="mt-2 flex min-h-0 w-full max-w-full flex-1 flex-col gap-2 overflow-hidden sm:mt-3 sm:grid sm:grid-cols-1 sm:gap-3 md:grid-cols-2"
              >
                <!-- FEATURE CARDS -->
                
<!-- FEATURE CARDS -->
<div
  class="order-2 grid min-h-0 w-full min-w-0 grid-cols-2 gap-3 overflow-y-auto overscroll-contain pb-2 sm:gap-2 md:order-1"
>
  <button
    v-for="item in dashboardItems"
    :key="item.title"
    type="button"
    :class="[
      'group relative flex min-h-[30px] min-w-0 flex-col items-start justify-between overflow-hidden rounded-xl border p-3 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg active:scale-[0.98] sm:min-h-[120px] sm:p-4',
      item.soft,
    ]"
    @click="openBook(item)"
  >
    <!-- Icon -->
    <div
      :class="[
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110 sm:h-12 sm:w-12',
        item.circle,
      ]"
    >
      <Icon
        :name="item.icon"
        :class="['h-5 w-5 sm:h-7 sm:w-7', item.iconColor]"
      />
    </div>

    <!-- Text -->
    <div class="mt-2 w-full min-w-0">
      <h2 class="truncate text-sm font-bold text-[#0A2A66] sm:text-base">
        {{ item.title }}
      </h2>

      <p class="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5B6E8F] sm:text-xs">
        {{ item.description }}
      </p>
    </div>

    <!-- Arrow -->
    <Icon
      name="lucide:arrow-up-right"
      :class="[
        'absolute right-3 top-3 h-4 w-4 opacity-60 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100',
        item.iconColor,
      ]"
    />
  </button>
</div>

                <!-- CAROUSEL -->
                <div
                  class="order-1 min-h-[120px] w-full max-w-full min-w-0 overflow-hidden rounded-xl bg-slate-950 sm:min-h-[160px] md:order-2 md:h-full md:min-h-0"
                >
                  <div
                    class="hidden h-full w-full max-w-full min-w-0 overflow-hidden md:block"
                  >
                    <UiCarousel />
                  </div>

                  <div
                    class="block h-[160px] w-full max-w-full min-w-0 overflow-hidden md:hidden"
                  >
                    <UiCarousel2 />
                  </div>
                </div>
              </section>

              <!-- QUICK ACCESS -->
              <section
                class="mt-2 hidden w-full max-w-full shrink-0 grid-cols-4 gap-2 pb-1 md:grid"
              >
                <div
                  v-for="item in quickAccess"
                  :key="item.to"
                  class="flex min-w-0 items-center gap-2 rounded-lg bg-amber-50 p-2 shadow-[0_2px_6px_rgba(0,0,0,0.05)]"
                >
                  <Icon
                    :name="item.icon"
                    :class="['h-6 w-6 shrink-0', item.iconClass]"
                  />

                  <div class="min-w-0">
                    <h3 class="truncate text-xs font-bold">
                      {{ item.title }}
                    </h3>

                    <p class="truncate text-[10px] text-gray-500">
                      {{ item.description }}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </section>

          <!-- ====================================================== -->
          <!-- SECOND PAGE -->
          <!-- ====================================================== -->
          <section
            :class="[
              'absolute inset-0 z-10 w-full max-w-full min-w-0 overflow-x-hidden overflow-y-auto bg-transparent transition-all duration-900 ease-in-out sm:pb-0 sm:pt-0',
              appState.showSecond
                ? 'translate-x-0 opacity-100'
                : 'translate-x-20 opacity-0',
            ]"
          >
            <!-- UTME -->
            <div
              v-if="appState.currentPage === 'UTME'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <PracticeUTME @gohome="closeBook" />
            </div>

            <!-- DICTIONARY -->
            <div
              v-else-if="appState.currentPage === 'DICTIONARY'"
              class="h-dvh w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <DictionarySearch @gohome="closeBook" />
            </div>

            <!-- RESULTS -->
            <div
              v-else-if="appState.currentPage === 'RESULTS'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <ResultHistory @gohome="closeBook" />
            </div>

            <!-- ACTIVATION -->
            <div
              v-else-if="appState.currentPage === 'ACTIVATEPRODUCT'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <ActivateProduct @gohome="closeBook" />
            </div>

            <!-- LESSON (enable when lessonViewer is built) -->
            <div
              v-else-if="appState.currentPage === 'LESSON'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <!-- <LessonViewer @gohome="closeBook" /> -->
            </div>

            <!-- QUESTION SEARCH -->
            <div
              v-else-if="appState.currentPage === 'QuestionSearch'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <QuestionSearch @gohome="closeBook" />
            </div>

            <!-- NOTIFICATIONS -->
            <div
              v-else-if="appState.currentPage === 'NOTIFICATIONS'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <Notifications @gohome="closeBook" />
            </div>

            <!-- CLASSROOM -->
            <div
              v-else-if="appState.currentPage === 'CLASS'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <Classroom @gohome="closeBook" />
            </div>

            <!-- LEADERBOARD -->
            <div
              v-else-if="appState.currentPage === 'LEADERBOARD'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <Leaderboard @gohome="closeBook" />
            </div>

            <!-- BOOKMARKS -->
            <div
              v-else-if="appState.currentPage === 'BOOKMARKS'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <Bookmarks @gohome="closeBook" />
            </div>

            <!-- PAST QUESTIONS -->
            <div
              v-else-if="appState.currentPage === 'ExamRuiz'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <ExamRuiz @gohome="closeBook" />
            </div>

            <!-- PROFILE -->
            <div
              v-else-if="appState.currentPage === 'PROFILE'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <UserProfile @gohome="closeBook" />
            </div>

            <!-- TEACHER MARKET -->
            <div
              v-else-if="appState.currentPage === 'TEACHERMARKETPLACE'"
              class="min-h-full w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <TeacherMarketPlace @gohome="closeBook" />
            </div>
          </section>

          <!-- ====================================================== -->
          <!-- BOTTOM TAB BAR (phones only) -->
          <!-- ====================================================== -->
          <nav
            class="absolute inset-x-0 bottom-0 z-30 border-t border-slate-200/70 bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-4px_14px_rgba(10,42,102,0.08)] sm:hidden"
            aria-label="Main"
          >
            <div class="grid h-14 grid-cols-4">
              <button
                v-for="tab in tabs"
                :key="tab.key"
                type="button"
                :class="[
                  'relative flex flex-col items-center justify-center gap-0.5 text-[12px] font-medium transition-colors',
                  activeTab === tab.key ? 'text-[#0B63F6]' : 'text-[#5B6E8F]',
                ]"
                @click="goToTab(tab)"
              >
                <Icon
                  :name="activeTab === tab.key ? tab.iconActive : tab.icon"
                  class="h-5 w-5"
                />
                {{ tab.label }}
                <span
                  v-if="activeTab === tab.key"
                  class="absolute bottom-2 h-[3px] w-12 rounded-full bg-[#0B63F6]"
                />
              </button>
            </div>
          </nav>
        </main>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue"

// ============================================================
// APP STATE
// ============================================================

const appState = useAppState()
const auth = useExamTipsAuth()
const route = useRoute()
const router = useRouter()

const currentUser = computed(() => {
  return auth.user?.value || auth.user || {}
})

// ============================================================
// MOBILE UI STATE
// ============================================================

const menuOpen = ref(false)

const { unreadTotal, load: loadNotifications } = useNotifications()


const refreshNotifications = () => {
  if (document.visibilityState === "visible") loadNotifications()
}

const greeting = ref("Hello")
const { refreshOldUser, init } = usePush()
const updateGreeting = () => {
  const hour = new Date().getHours()

  if (hour < 12) greeting.value = "Good morning"
  else if (hour < 17) greeting.value = "Good afternoon"
  else greeting.value = "Good evening"
}

// ============================================================
// DASHBOARD ITEMS
// ============================================================

const dashboardItems = [
  {
    title: "Practice for UTME",
    description: "Prepare for JAMB CBT",
    shortDescription: "Prepare for JAMB CBT",
    icon: "ph:note-pencil",
    class: "bg-indigo-100 text-indigo-900",
    circle: "bg-[#DCE9FF]",
    iconColor: "text-[#1A66F5]",
    soft: "bg-[#F3F8FF] border-[#DCE9FF] hover:border-[#1A66F5]/40",
    route: "/practice/utme",
    component: "UTME",
  },
  {
    title: "Classroom",
    description: "Learn from expert teachers",
    shortDescription: "Learn from expert teachers",
    icon: "ph:chalkboard-teacher",
    class: "bg-blue-100 text-blue-900",
    circle: "bg-[#E6E1FA]",
    iconColor: "text-[#3B2BB8]",
    soft: "bg-[#F6F4FD] border-[#E6E1FA] hover:border-[#3B2BB8]/40",
    route: "/classroom",
    component: "CLASS",
  },
  {
    title: "Dictionary",
    description: "Discover meanings, synonyms and new words",
    shortDescription: "Meanings and new words",
    icon: "ph:book-open",
    class: "bg-pink-100 text-pink-900",
    circle: "bg-[#FBD9CF]",
    iconColor: "text-[#D9391E]",
    soft: "bg-[#FEF4F0] border-[#FBD9CF] hover:border-[#D9391E]/40",
    route: "/dictionary",
    component: "DICTIONARY",
  },
  {
    title: "Result History",
    description: "View your past practice and exam results",
    shortDescription: "Track your progress",
    icon: "ph:clipboard-text",
    class: "bg-indigo-100 text-indigo-900",
    circle: "bg-[#DCE9FF]",
    iconColor: "text-[#1A66F5]",
    soft: "bg-[#F3F8FF] border-[#DCE9FF] hover:border-[#1A66F5]/40",
    route: "/results-history",
    component: "RESULTS",
  },
  {
    title: "Question Bank",
    description: "Discover courses and teachers",
    shortDescription: "Practice past questions",
    icon: "ph:storefront",
    class: "bg-purple-100 text-purple-900",
    circle: "bg-[#E6E1FA]",
    iconColor: "text-[#3B2BB8]",
    soft: "bg-[#F6F4FD] border-[#E6E1FA] hover:border-[#3B2BB8]/40",
    route: "/marketplace",
    component: "QuestionSearch",
  },
  {
    title: "Leaderboard",
    description: "See top students",
    shortDescription: "Top students",
    icon: "ph:trophy",
    class: "bg-pink-100 text-pink-900",
    circle: "bg-[#FBD9CF]",
    iconColor: "text-[#D9391E]",
    soft: "bg-[#FEF4F0] border-[#FBD9CF] hover:border-[#D9391E]/40",
    route: "/leaderboard",
    component: "LEADERBOARD",
  },
  {
    title: "Past Question",
    description: "Access exam preparation resources and practice questions.",
    shortDescription: "Prepare smarter and improve your exam performance.",
    icon: "ph:exam",
    class: "bg-purple-100 text-purple-900",
    circle: "bg-[#EDE9FE]",
    iconColor: "text-[#7C3AED]",
    soft: "bg-[#F8F6FF] border-[#EDE9FE] hover:border-[#7C3AED]/40",
    route: "/practice/utme",
    component: "ExamRuiz",
  },
  // {
  //   title: "Teacher Market",
  //   description: "Discover  teachers and connect with qualified tutors.",
  //   shortDescription: "Find experienced teachers for your preferred subjects.",
  //   icon: "ph:users-three",
  //   class: "bg-pink-100 text-pink-900",
  //   circle: "bg-[#FCE7F3]",
  //   iconColor: "text-[#DB2777]",
  //   soft: "bg-[#FEF4FA] border-[#FCE7F3] hover:border-[#DB2777]/40",
  //   route: "/teacher-market",
  //   component: "TEACHERMARKETPLACE",
  // },
]

// ============================================================
// QUICK ACCESS (desktop)
// ============================================================

const quickAccess = [
  {
    to: "/performance",
    icon: "lucide:chart-no-axes-combined",
    iconClass: "text-blue-600",
    title: "Performance",
    description: "Track your progress",
  },
  {
    to: "/leaderboard",
    icon: "lucide:trophy",
    iconClass: "text-yellow-600",
    title: "Leaderboard",
    description: "See top students",
  },
  {
    to: "/quizzes",
    icon: "lucide:brain",
    iconClass: "text-purple-600",
    title: "Quizzes",
    description: "Test your knowledge",
  },
  {
    to: "/teachers",
    icon: "lucide:users",
    iconClass: "text-green-600",
    title: "Teachers",
    description: "Find expert teachers",
  },
]

// ============================================================
// SIDE MENU ITEMS (mobile)
// ============================================================

const menuItems = [
  { label: "Dictionary", icon: "lucide:book-open", component: "DICTIONARY" },
  { label: "Bookmarks", icon: "lucide:bookmark", component: "BOOKMARKS" },
  { label: "Leaderboard", icon: "lucide:trophy", component: "LEADERBOARD" },
  {
    label: "Activate account",
    icon: "lucide:crown",
    component: "ACTIVATEPRODUCT",
  },
]

// ============================================================
// BOTTOM TABS (mobile)
// ============================================================

const tabs = [
  {
    key: "HOME",
    label: "Home",
    icon: "lucide:house",
    iconActive: "ph:house-fill",
    component: "",
  },
  {
    key: "CLASS",
    label: "Learn",
    icon: "lucide:book-open",
    iconActive: "ph:book-open-fill",
    component: "CLASS",
  },
  {
    key: "RESULTS",
    label: "Results",
    icon: "ph:chart-bar",
    iconActive: "ph:chart-bar-fill",
    component: "RESULTS",
  },
  {
    key: "PROFILE",
    label: "Profile",
    icon: "lucide:user",
    iconActive: "ph:user-fill",
    component: "PROFILE",
  },
]

const activeTab = computed(() =>
  appState.value.showSecond ? appState.value.currentPage : "HOME",
)

// ============================================================
// OPEN / CLOSE PAGE
// ============================================================

const openBook = (item: any) => {
  if (!item?.component) return

  appState.value.currentPage = item.component
  appState.value.showSecond = true
}

const closeBook = () => {
  appState.value.showSecond = false
}

const goToTab = (tab: { key: string; component: string }) => {
  if (tab.key === "HOME") {
    closeBook()
    return
  }

  openBook({ component: tab.component })
}

const openFromMenu = (component: string) => {
  menuOpen.value = false
  openBook({ component })
}

// ============================================================
// OPEN A PAGE FROM A LINK  (e.g. https://yoursite.com/?open=dictionary)
// ============================================================

// link name  ->  component name used by openBook()
const pageLinks: Record<string, string> = {
  utme: "UTME",
  dictionary: "DICTIONARY",
  results: "RESULTS",
  activate: "ACTIVATEPRODUCT",
  classroom: "CLASS",
  lesson: "CLASS", // change to "LESSON" once lessonViewer is ready
  questions: "QuestionSearch",
  "past-questions": "ExamRuiz",
  notifications: "NOTIFICATIONS",
  leaderboard: "LEADERBOARD",
  bookmarks: "BOOKMARKS",
  profile: "PROFILE",
  teachers: "TEACHERMARKETPLACE",
}

const openFromQuery = () => {
  const raw = route.query.open
  const key = String(Array.isArray(raw) ? raw[0] : (raw ?? "")).toLowerCase()
  const component = pageLinks[key]
  if (!component) return

  openBook({ component })

  // remove ?open=... so going back to Home doesn't reopen it
  const { open, ...rest } = route.query
  router.replace({ query: rest })
}

// link opened while the app/page is already running
watch(() => route.query.open, openFromQuery)

// ============================================================
// ANDROID BACK BUTTON
// ============================================================

let lastBack = 0
const onAndroidBack = (event: Event) => {
  // 1. Side menu open: close it
  if (menuOpen.value) {
    event.preventDefault()
    menuOpen.value = false
    return
  }

  // 2. Any page open (lesson, questions, results...): go straight home
  if (appState.value.showSecond) {
    event.preventDefault()
    closeBook()
    return
  }

  // 3. At home. On the website the back-button plugin does the double press.
  const bridge = (window as any).AndroidBridge
  if (!bridge) return

  event.preventDefault()

  if (Date.now() - lastBack < 2000) {
    bridge.exitApp?.()
    return
  }

  lastBack = Date.now()
  bridge.toast?.("Press back again to exit")
}

// ============================================================
// LIFECYCLE
// ============================================================

onMounted(() => {
  updateGreeting()
  loadNotifications()
  openFromQuery()
  init((path) => navigateTo(path))
  refreshOldUser()
  document.addEventListener("visibilitychange", refreshNotifications)
  window.addEventListener("android-back", onAndroidBack)
})

onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", refreshNotifications)
  window.removeEventListener("android-back", onAndroidBack)
})
</script>
<script setup>
const filters = [
  { key: 'all', label: 'All' },
  { key: 'news', label: 'News' },
  { key: 'property', label: 'Properties' }
]

const filter = ref('all')
const items = ref([])
const page = ref(1)
const hasNext = ref(true)
const loading = ref(false)
const failed = ref(false)

async function load(reset = false) {
  if (loading.value) return
  if (reset) {
    items.value = []
    page.value = 1
    hasNext.value = true
  }
  if (!hasNext.value) return

  loading.value = true
  failed.value = false
  try {
    const type = filter.value === 'all' ? '' : `&type=${filter.value}`
    const res = await useApiFetch(`api/content?page=${page.value}&limit=20${type}`)
    const body = res?.data                       // { success, data, pagination }

    if (!body?.success) throw new Error('failed')

    items.value.push(...body.data)
    hasNext.value = !!body.pagination?.hasNextPage
    page.value++
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

function setFilter(key) {
  if (filter.value === key) return
  filter.value = key
  load(true)
}

const dateText = (d) =>
  d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

await load()
</script>

<template>
  <div class="min-h-screen bg-gray-50 pb-10">
    <!-- Filter chips -->
    <div class="sticky top-0 z-10 bg-gray-50 px-3 py-3 flex gap-2 overflow-x-auto">
      <button
        v-for="f in filters"
        :key="f.key"
        class="px-4 py-1.5 rounded-full border text-sm whitespace-nowrap"
        :class="filter === f.key ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700'"
        @click="setFilter(f.key)"
      >
        {{ f.label }}
      </button>
    </div>

    <div class="px-3 space-y-3">
      <NuxtLink
        v-for="c in items"
        :key="c.type + c.slug"
        :to="`/news/${c.slug}`"
        class="flex gap-3 bg-white border rounded-xl p-2 active:bg-gray-50"
      >
        <img
          v-if="c.image"
          :src="c.image"
          loading="lazy"
          class="w-28 h-24 object-cover rounded-lg shrink-0"
        />
        <div v-else class="w-28 h-24 rounded-lg bg-gray-100 shrink-0" />

        <div class="min-w-0 flex flex-col">
          <div class="flex items-center gap-2 mb-1">
            <span
              class="text-[10px] font-semibold px-2 py-0.5 rounded"
              :class="c.type === 'news' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'"
            >
              {{ c.type === 'news' ? 'News' : 'Property' }}
            </span>
            <span v-if="c.badge" class="text-[11px] text-gray-500 truncate">{{ c.badge }}</span>
          </div>

          <h2 class="font-semibold text-sm leading-snug line-clamp-2">{{ c.title }}</h2>

          <p v-if="c.highlight" class="text-green-600 font-bold text-sm mt-1">{{ c.highlight }}</p>
          <p v-if="c.summary" class="text-xs text-gray-500 line-clamp-1 mt-0.5">{{ c.summary }}</p>
          <p class="text-[11px] text-gray-400 mt-auto">{{ dateText(c.date) }}</p>
        </div>
      </NuxtLink>

      <!-- States -->
      <div v-if="loading && !items.length" class="space-y-3 animate-pulse">
        <div v-for="i in 5" :key="i" class="h-28 bg-gray-200 rounded-xl" />
      </div>

      <p v-else-if="!items.length && !failed" class="text-center text-gray-500 py-16">
        Nothing here yet.
      </p>

      <div v-if="failed" class="text-center py-6">
        <p class="text-sm text-red-600 mb-2">Could not load. Check your connection.</p>
        <button class="border rounded-lg px-4 py-2 text-sm" @click="load()">Try again</button>
      </div>

      <button
        v-else-if="hasNext && items.length"
        class="w-full py-3 border rounded-xl bg-white text-sm"
        :disabled="loading"
        @click="load()"
      >
        {{ loading ? 'Loading...' : 'Load more' }}
      </button>
    </div>
  </div>
</template>
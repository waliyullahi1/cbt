<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

const isApp = import.meta.client && '__TAURI_INTERNALS__' in window
const is404 = props.error.statusCode === 404

// Inside the app: unknown page -> go home, no error screen
if (isApp && is404) {
  clearError({ redirect: '/' })
}

const goHome = () => clearError({ redirect: '/' })
</script>

<template>
  <!-- App: blank for a split second while redirecting -->
  <div v-if="isApp && is404" />

  <!-- Website, or a real error (500 etc.) -->
  <div
    v-else
    class="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-white"
  >
    <p class="text-8xl font-extrabold text-slate-900 leading-none">
      {{ error.statusCode || 500 }}
    </p>
    <h1 class="mt-6 text-2xl font-bold text-slate-900">
      {{ is404 ? 'Page not found' : 'Something went wrong' }}
    </h1>
    <button
      class="mt-8 px-6 py-3 rounded-xl bg-blue-600 text-white font-medium"
      @click="goHome"
    >
      Take me home
    </button>
  </div>
</template>
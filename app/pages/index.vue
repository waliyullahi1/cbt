<script setup lang="ts">
import { testNotification } from '~/utils/notifications'

const loading = ref(false)

async function test() {
  loading.value = true

  try {
    await testNotification()
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <button
    @click="test"
    :disabled="loading"
    class="rounded-lg bg-blue-700 px-5 py-3 text-white"
  > djnfkfjkldhfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff  {{ loading ? 'Testing...' : 'Test Notification' }}
  </button>
</template>
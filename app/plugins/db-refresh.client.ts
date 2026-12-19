// app/plugins/db-refresh.client.ts
import { refreshWebDatabases, isTauriApp } from '~/utils/web/webSqlite' // <- your loader file path

export default defineNuxtPlugin(() => {
  // The Tauri app ships its own files and uses the native SQLite plugin
  if (isTauriApp()) return

  const MIN_GAP_MS = 10 * 60 * 1000 // check at most once every 10 minutes
  let lastCheck = Date.now() // the app start already checked
  let running = false

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return
    if (running || Date.now() - lastCheck < MIN_GAP_MS) return

    running = true

    try {
      await refreshWebDatabases()
    } catch (error) {
      console.warn('[ExamTips DB] Refresh failed:', error)
    } finally {
      lastCheck = Date.now()
      running = false
    }
  })
})
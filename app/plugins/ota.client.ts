// app/plugins/ota.client.ts
import { isTauri } from "@tauri-apps/api/core"
import { notifyAppReady, download } from "tauri-plugin-hot-update-api"

export default defineNuxtPlugin((nuxtApp) => {
  if (!isTauri()) return

  nuxtApp.hook("app:mounted", async () => {
    try {
      await notifyAppReady() // "this version works", or it gets rolled back
      await download() // used the next time the app is opened
      console.log("[OTA] check finished")
    } catch (error) {
      console.log("[OTA] no update:", error) // offline is fine
    }
  })
})

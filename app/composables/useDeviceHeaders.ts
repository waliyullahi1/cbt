// ~/composables/useDeviceHeaders.ts

import { getSystemId } from '~/utils/softwareSecurity'
import { getPlatform, getAppVersion } from '~/utils/deviceInfo'

// Shared device ID promise to prevent generating multiple IDs.
let deviceIdPromise: Promise<string> | null = null

function getDeviceId(): Promise<string> {
  if (!deviceIdPromise) {
    deviceIdPromise = getSystemId().catch((error) => {
      deviceIdPromise = null
      throw error
    })
  }

  return deviceIdPromise
}

export function useDeviceHeaders() {
  const auth = useExamTipsAuth()

  // Get the currently logged-in user ID.
  function getUserId(): string {
    const authUser = (auth as any).user
    const user = authUser?.value ?? authUser

    return String(user?._id ?? user?.id ?? '')
  }

  // Headers required by the backend.
  async function requestHeaders(
    userId = getUserId()
  ): Promise<Record<string, string>> {
    return {
      'X-Device-Id': await getDeviceId(),
      'X-Platform': await getPlatform(),
      'X-App-Version': await getAppVersion(),

      ...(userId ? { Userid: userId } : {})
    }
  }

  return { getUserId, requestHeaders }
}
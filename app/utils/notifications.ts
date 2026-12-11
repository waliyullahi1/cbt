
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
  createChannel,
  Importance,
  Visibility
} from '@tauri-apps/plugin-notification'

const CHANNEL_ID = 'examtips-reminders'

let channelCreated = false

export async function requestNotificationPermission() {
  try {
    let granted = await isPermissionGranted()

    if (!granted) {
      const permission = await requestPermission()
      granted = permission === 'granted'
    }

    if (!granted) {
      console.warn('Notification permission denied')
      return false
    }

    if (!channelCreated) {
      await createChannel({
        id: CHANNEL_ID,
        name: 'ExamTips Reminders',
        description: 'Study reminders and examination updates',
        importance: Importance.High,
        visibility: Visibility.Public,
        vibration: true
      })

      channelCreated = true
    }

    return true
  } catch (error) {
    console.error('Notification setup failed:', error)
    return false
  }
}

export async function showNotification(
  title: string,
  body: string
) {
  try {
    const granted = await requestNotificationPermission()

    if (!granted) return false

    if (!title.trim() || !body.trim()) {
      console.error('Notification title or body is empty')
      return false
    }

    sendNotification({
      id: Math.floor(Date.now() % 2147483647),
      title,
      body,
      largeBody: body,
      channelId: CHANNEL_ID,
      autoCancel: true
    })

    console.log('Notification sent:', { title, body })

    return true
  } catch (error) {
    console.error('Notification failed:', error)
    return false
  }
}

export async function testNotification() {
  return showNotification(
    'Your Study Reminder',
    'It is time to study! Open ExamTips and complete your personal study plan today.'
  )
}

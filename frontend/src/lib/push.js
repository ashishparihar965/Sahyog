import { getToken, onMessage } from 'firebase/messaging'
import api from './api'
import {
  firebasePublicConfig,
  isFirebaseConfigured,
  messaging,
} from './firebase'

const FCM_TOKEN_CACHE_KEY = 'sahyog_fcm_token'

const buildServiceWorkerUrl = () => {
  const params = new URLSearchParams()
  Object.entries(firebasePublicConfig).forEach(([key, value]) => {
    if (value) params.set(key, value)
  })
  return `/firebase-messaging-sw.js?${params.toString()}`
}

const ensureNotificationPermission = async () => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }

  if (Notification.permission === 'default') {
    try {
      return await Notification.requestPermission()
    } catch {
      return Notification.permission
    }
  }

  return Notification.permission
}

export const syncFcmToken = async () => {
  if (!isFirebaseConfigured || !messaging) {
    console.warn('[FCM] Firebase web config missing; token sync skipped.')
    return null
  }
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    console.warn('[FCM] Service Worker not available; token sync skipped.')
    return null
  }

  const permission = await ensureNotificationPermission()
  if (permission !== 'granted') {
    console.warn(`[FCM] Notification permission is '${permission}'; token sync skipped.`)
    return null
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
  if (!vapidKey) {
    console.warn('[FCM] VITE_FIREBASE_VAPID_KEY missing; token sync skipped.')
    return null
  }

  const registration = await navigator.serviceWorker.register(
    buildServiceWorkerUrl(),
    { scope: '/' }
  )

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  })

  if (!token) {
    console.warn('[FCM] Firebase returned empty token.')
    return null
  }

  try {
    await api.post('/user/fcm-token', {
      token,
      platform: 'web',
      device_id: navigator.userAgent,
    })
  } catch (error) {
    console.error(
      '[FCM] Failed to save token to backend:',
      error?.response?.data || error?.message || error
    )
    throw error
  }
  localStorage.setItem(FCM_TOKEN_CACHE_KEY, token)

  return token
}

export const listenForForegroundPush = (handler) => {
  if (!messaging) return () => {}
  return onMessage(messaging, handler)
}

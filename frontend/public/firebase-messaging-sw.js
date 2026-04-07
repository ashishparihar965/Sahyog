/* global importScripts, firebase */

const params = new URLSearchParams(self.location.search)
const firebaseConfig = {
  apiKey: params.get('apiKey'),
  authDomain: params.get('authDomain'),
  projectId: params.get('projectId'),
  storageBucket: params.get('storageBucket'),
  messagingSenderId: params.get('messagingSenderId'),
  appId: params.get('appId'),
}

if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  importScripts('https://www.gstatic.com/firebasejs/12.11.0/firebase-app-compat.js')
  importScripts('https://www.gstatic.com/firebasejs/12.11.0/firebase-messaging-compat.js')

  firebase.initializeApp(firebaseConfig)
  const messaging = firebase.messaging()

  messaging.onBackgroundMessage((payload) => {
    const title = payload?.notification?.title || payload?.data?.title || 'SAHYOG Notification'
    const body = payload?.notification?.body || payload?.data?.message || ''
    const data = payload?.data || {}

    self.registration.showNotification(title, {
      body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      data,
    })
  })
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification?.data?.url || '/dashboard'
  event.waitUntil(clients.openWindow(targetUrl))
})
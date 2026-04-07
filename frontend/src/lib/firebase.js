import { initializeApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from 'firebase/auth'
import { getMessaging } from 'firebase/messaging'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebasePublicConfig = firebaseConfig

const requiredFirebaseKeys = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
]

const isFirebaseConfigured = requiredFirebaseKeys.every(
  (key) => !!firebaseConfig[key]
)

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null
export const auth = app ? getAuth(app) : null
export const googleProvider = app ? new GoogleAuthProvider() : null
export const messaging = app ? getMessaging(app) : null
export { isFirebaseConfigured }

if (!isFirebaseConfigured && import.meta.env.DEV) {
  console.warn(
    '[Firebase] Config missing. Google auth disabled. Add VITE_FIREBASE_* vars in frontend/.env.'
  )
}

export const signInWithGoogle = async () => {
  if (!auth || !googleProvider) {
    throw new Error(
      'Google sign-in is not configured. Please set VITE_FIREBASE_* variables in frontend/.env.'
    )
  }

  try {
    const result = await signInWithPopup(auth, googleProvider)
    return result.user
  } catch (error) {
    console.error('Firebase Google Sign-In Error', error)
    throw error
  }
}

export { signInWithEmailAndPassword, createUserWithEmailAndPassword }

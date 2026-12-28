import { initializeApp } from 'firebase/app'
import { browserSessionPersistence, connectAuthEmulator, initializeAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions'

function setup() {
  const env = import.meta.env
  const local = env.VITE_FIREBASE_TARGET === 'emulator'
  const config = local ? {
    projectId: 'demo-smartbukatsu', apiKey: 'demo-only', appId: 'demo-smartbukatsu',
  } : {
    projectId: env.VITE_FIREBASE_PROJECT_ID?.trim(),
    apiKey: env.VITE_FIREBASE_API_KEY?.trim(),
    appId: env.VITE_FIREBASE_APP_ID?.trim(),
  }
  if (!local && (env.DEV || env.MODE !== 'production' || env.VITE_FIREBASE_TARGET !== 'production' ||
    !config.projectId || !config.apiKey || !config.appId)) return null

  const app = initializeApp(config)
  const auth = initializeAuth(app, { persistence: browserSessionPersistence })
  const functions = getFunctions(app, 'asia-northeast1')
  const db = getFirestore(app)
  if (local) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFunctionsEmulator(functions, '127.0.0.1', 5001)
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  return { auth, functions, db, local }
}

export type Client = NonNullable<ReturnType<typeof setup>>
export function startClient() {
  try { return setup() } catch { return null }
}

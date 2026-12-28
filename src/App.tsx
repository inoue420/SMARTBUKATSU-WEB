import { useEffect, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { startClient } from './firebase'
import QrLogin from './QrLogin'

const client = startClient()

export default function App() {
  const [state, setState] = useState<'checking' | 'guest' | 'signed' | 'failed'>('checking')
  const [logoutFailed, setLogoutFailed] = useState(false)
  useEffect(() => {
    if (!client) return
    return onAuthStateChanged(client.auth, user => {
      setLogoutFailed(false)
      setState(user ? 'signed' : 'guest')
    }, () => setState('failed'))
  }, [])

  if (!client) return <main className="login" role="alert">接続設定を確認できないため、ログインを停止しました。</main>
  return <>
    {client.local && <div className="environment">検証環境 · ローカルエミュレーター</div>}
    {state === 'guest' ? <QrLogin client={client}/> :
      <main className="login">
        {state === 'signed' ? <>
          <h1>ログインしました</h1>
          <p>共用のパソコンでは、利用後にログアウトしてください。</p>
          <button className="refresh" onClick={() => signOut(client.auth).catch(() => setLogoutFailed(true))}>ログアウト</button>
          {logoutFailed && <p role="alert">ログアウトできませんでした。もう一度お試しください。</p>}
        </> : <p role="status">{state === 'checking' ? 'ログイン状態を確認しています…' : '認証に失敗しました。再読み込みしてください。'}</p>}
      </main>}
  </>
}

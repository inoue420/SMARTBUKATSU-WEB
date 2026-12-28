import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { startClient } from './firebase'
import TeamSelect, { clearTeam } from './TeamSelect'
import QrLogin from './QrLogin'

const client = startClient()

export default function App() {
  const [state, setState] = useState<'checking' | 'guest' | 'signed' | 'failed'>('checking')
  const [uid, setUid] = useState('')
  useEffect(() => {
    if (!client) return
    return onAuthStateChanged(client.auth, user => {
      if (!user) clearTeam()
      setUid(user?.uid ?? '')
      setState(user ? 'signed' : 'guest')
    }, () => setState('failed'))
  }, [])

  if (!client) return <main className="login" role="alert">接続設定を確認できないため、ログインを停止しました。</main>
  return <>
    {client.local && <div className="environment">検証環境 · ローカルエミュレーター</div>}
    {state === 'guest' ? <QrLogin client={client}/> :
      state === 'signed' ? <TeamSelect key={uid} client={client} uid={uid}/> :
      <main className="login"><p role="status">{state === 'checking' ? 'ログイン状態を確認しています…' : '認証に失敗しました。再読み込みしてください。'}</p></main>}
  </>
}

import { useEffect, useRef, useState } from 'react'
import { httpsCallable } from 'firebase/functions'
import { signInWithCustomToken } from 'firebase/auth'
import QRCode from 'qrcode'
import type { Client } from './firebase'
import './qrLogin.css'

const labels = {
  issuing: 'QRコードを発行しています…',
  scan: '読み取り待ち',
  pending: '承認待ち',
  redeeming: 'ログインしています…',
  denied: 'ログインが拒否されました',
  expired: '有効期限が切れました',
  error: '通信に失敗しました',
  limited: '発行回数の上限に達しました',
}
type Phase = keyof typeof labels
type Key = { id: string, secret: string }
type Request = Key & { number: string, lifetime: number }

function Instructions() {
  return <section className="instructions">
    <h1>QRコードでログイン</h1>
    <p>スマホのアカウントでWeb版を利用できます。</p>
    <ol>
      <li>ログイン済みのスマホで<br/>カメラを起動します</li>
      <li>この画面のQRコードを読み取り、<br/>アプリを開きます</li>
      <li>確認番号が一致していることを確認し、<br/>スマホで「許可」を選びます</li>
    </ol>
    <svg className="court" viewBox="0 0 460 140" aria-hidden="true">
      <g transform="translate(20 86) rotate(-14)" fill="none" stroke="white" strokeWidth="2" opacity=".23">
        <path d="M-80 0H510M190 0v200M310 0v100h200"/>
        <circle cx="190" cy="83" r="54"/>
      </g>
      <path d="M52 128Q136 30 216 83T385 46" fill="none" stroke="#abf4bd" strokeWidth="2.5" strokeDasharray="6 8" strokeLinecap="round"/>
      <g fill="none" stroke="#c5fd8e" strokeWidth="4" strokeLinecap="round">
        <path d="M363 46l24-6-3 24M127 49l16 16m0-16-16 16"/>
        <circle cx="236" cy="94" r="10" fill="#08794f"/>
      </g>
    </svg>
  </section>
}

export default function QrLogin({ client }: { client: Client }) {
  const [phase, setPhase] = useState<Phase>('issuing')
  const [image, setImage] = useState('')
  const [number, setNumber] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [generation, setGeneration] = useState(0)
  const previous = useRef<Key | null>(null)
  const active = phase === 'scan' || phase === 'pending'
  const busy = phase === 'issuing' || phase === 'redeeming'

  useEffect(() => {
    let cancelled = false
    let timer: number
    let countdown: number
    const options = { timeout: 15000 }
    const issue = httpsCallable<{previous: Key | null}, Request>(client.functions, 'issueQrLogin', options)
    const status = httpsCallable<Key & {action: 'status'}, {state: 'scan' | 'pending' | 'approved' | 'expired' | 'denied'}>(client.functions, 'checkQrLogin', options)
    const redeem = httpsCallable<Key & {action: 'redeem'}, {token: string}>(client.functions, 'checkQrLogin', options)

    function stop() {
      cancelled = true
      clearTimeout(timer)
      clearInterval(countdown)
    }

    function finish(next: Phase) {
      if (cancelled) return
      stop()
      setPhase(next)
    }

    async function run() {
      const started = Date.now()
      const { data } = await issue({ previous: previous.current })
      if (cancelled) return
      const key = { id: data.id, secret: data.secret }
      previous.current = key
      const url = 'https://sharprise.jp/smartbukatsu/web-login/?id=' + encodeURIComponent(key.id)
      const src = await QRCode.toDataURL(url, { width: 408, margin: 4 })
      if (cancelled) return
      setImage(src)
      setNumber(data.number)
      setPhase('scan')
      function tick() {
        const left = Math.ceil((started + data.lifetime - Date.now()) / 1000)
        if (left <= 0) {
          previous.current = null
          finish('expired')
        } else setSeconds(left)
      }
      countdown = window.setInterval(tick, 500)
      tick()

      async function poll() {
        if (cancelled) return
        const { data: { state } } = await status({ ...key, action: 'status' })
        if (cancelled) return
        if (state === 'expired' || state === 'denied') {
          previous.current = null
          return finish(state)
        }
        if (state === 'approved') {
          clearInterval(countdown)
          setPhase('redeeming')
          const result = await redeem({ ...key, action: 'redeem' })
          if (!cancelled) await signInWithCustomToken(client.auth, result.data.token)
          return
        }
        setPhase(state)
        schedule(state === 'pending' ? 2000 : 4000)
      }
      function schedule(delay: number) {
        if (!cancelled) timer = window.setTimeout(() => poll().catch(() => finish('error')), delay)
      }
      schedule(3000)
    }
    timer = window.setTimeout(() => run().catch(error => {
      if (error.code === 'functions/permission-denied') previous.current = null
      finish(error.code === 'functions/resource-exhausted' ? 'limited' : 'error')
    }), 0)
    return stop
  }, [client, generation])

  function refresh() {
    setPhase('issuing')
    setGeneration(value => value + 1)
  }

  return <main className="login">
    <header>
      <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
        <symbol id="mark" viewBox="0 0 30 30">
          <path d="M28 4H10L2 16h17l-3 4H5l-4 6h18l8-12H10l3-4h11z"/>
        </symbol>
        <rect width="38" height="38" rx="10" fill="#098454"/>
        <use href="#mark" width="30" height="30" x="4" y="4" fill="white"/>
      </svg>
      SMARTBUKATSU <small>Web版</small>
    </header>
    <div className="card">
      <Instructions/>
      <section className="panel" aria-label="ログイン状況">
        <strong role="status" className={active || busy ? 'status' : 'status warning'}>{labels[phase]}</strong>
        <div className="stage">
          {phase === 'scan' && <div className="frame"><img className="code" src={image} alt="スマホで読み取るログイン用QRコード"/></div>}
          {phase === 'pending' && <div>確認番号<b>{number}</b><p>スマホと番号が一致する場合だけ、ログインを許可してください。</p></div>}
          {!active && !busy && <p>{phase === 'limited' ? '1分ほど待ってからお試しください。' : '新しいQRコードを発行して、もう一度お試しください。'}</p>}
        </div>
        {active && <div className="timer">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 5v5l3 2"/></svg>
          残り時間 <strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>
        </div>}
        <button className="refresh" disabled={busy} onClick={refresh}>
          <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3" fill="none" aria-hidden="true"><path d="M20 4v6h-6M20 10a8.3 8.3 0 1 0 0 5"/></svg>
          {phase === 'error' ? '再試行' : 'QRコードを更新'}
        </button>
      </section>
    </div>
  </main>
}

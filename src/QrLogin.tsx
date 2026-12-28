import { useEffect, useState } from 'react'
import './qrLogin.css'

const labels = {
  scan: '読み取り待ち',
  pending: '承認待ち',
  success: 'ログイン成功',
  denied: 'ログインが拒否されました',
  expired: '有効期限が切れました',
  error: '通信エラー',
}
type Phase = keyof typeof labels
const messages = {
  pending: 'スマホで確認番号を照合し、ログインを許可してください。',
  success: '模擬ログインが完了しました。実際のログインは行われていません。',
  denied: 'もう一度ログインするには、新しいQRコードを発行してください。',
  expired: 'QRコードを更新して、もう一度読み取ってください。',
  error: '接続を確認してから、もう一度お試しください。',
}
const lifetime = 180

// Decorative modules only. No payload, URL or QR encoder.
function SampleCode({ seed }: { seed: number }) {
  let bits = seed
  let path = ''
  for (let y = 0; y < 29; y++) {
    for (let x = 0; x < 29; x++) {
      if ((x < 8 && y > 20) || (y < 8 && (x < 8 || x > 20))) continue
      bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0
      if (bits >>> 31) path += `M${x} ${y}h1v1h-1z`
    }
  }
  return <svg className="code" viewBox="0 0 29 29" role="img" aria-label="読み取れない見本のQRコード">
    <path d={path} />
    {[[0,0],[22,0],[0,22]].map(([x,y]) =>
      <g key={x+y*29} transform={`translate(${x} ${y})`}>
        <rect width="7" height="7" rx=".6" />
        <rect x="1" y="1" width="5" height="5" fill="white" />
        <rect x="2" y="2" width="3" height="3" rx=".3" />
      </g>)}
    <rect x="10.5" y="10.5" width="8" height="8" rx="1.6" fill="white"/>
    <rect x="11.2" y="11.2" width="6.6" height="6.6" rx="1.2" fill="#098454"/>
    <use href="#mark" x="12" y="12" width="5" height="5" fill="white"/>
  </svg>
}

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

export default function QrLogin() {
  const [phase, setPhase] = useState<Phase>('scan')
  const [deadline, setDeadline] = useState(() => Date.now() + lifetime * 1000)
  const [seconds, setSeconds] = useState(lifetime)
  const active = phase === 'scan' || phase === 'pending'

  useEffect(() => {
    if (!active) return
    function tick() {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(left)
      if (!left) setPhase('expired')
    }
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [active, deadline])

  function refresh() {
    setDeadline(Date.now() + lifetime * 1000)
    setSeconds(lifetime)
    setPhase('scan')
  }

  function simulate(next: Phase) {
    setPhase(Date.now() >= deadline ? 'expired' : next)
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
        <strong role="status" className={active || phase === 'success' ? 'status' : 'status warning'}>{labels[phase]}</strong>
        <div className="stage">
          {phase === 'scan' ? <div className="frame"><SampleCode seed={deadline}/></div> :
            <>
              {phase === 'pending' ? <div>確認番号<b>{1000 + deadline % 9000}</b></div> :
                <span className={phase === 'success' ? 'ok' : 'issue'} aria-hidden="true">{phase === 'success' ? '✓' : '!'}</span>}
              <p>{messages[phase]}</p>
            </>}
        </div>
        {active && <div className="timer">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 5v5l3 2"/></svg>
          残り時間 <strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>
        </div>}
        <button className="refresh" onClick={refresh}>
          <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3" fill="none" aria-hidden="true"><path d="M20 4v6h-6M20 10a8.3 8.3 0 1 0 0 5"/></svg>
          {phase === 'error' ? '再試行' : phase === 'success' ? '最初に戻る' : 'QRコードを更新'}
        </button>
      </section>
    </div>
    <section className="demo" aria-label="模擬操作">
      <div><strong>デモ操作</strong>見本のため、実際の読み取りや認証はできません。</div>
      <div className="actions">
        {phase === 'scan' && <button onClick={() => simulate('pending')}>読み取りを模擬</button>}
        {phase === 'pending' && <>
          <button onClick={() => simulate('success')}>許可</button>
          <button onClick={() => simulate('denied')}>拒否</button>
        </>}
        {active && <>
          <button onClick={() => simulate('expired')}>期限切れ</button>
          <button onClick={() => simulate('error')}>通信エラー</button>
        </>}
      </div>
    </section>
  </main>
}

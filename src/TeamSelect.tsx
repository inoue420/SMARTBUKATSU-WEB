import { useEffect, useRef, useState } from 'react'
import { signOut } from 'firebase/auth'
import type { Client } from './firebase'
import { watchTeams, type Team, type TeamState } from './teamMembership'
import './teamSelect.css'

const selectionKey = 'smartbukatsu.web.team'
export function clearTeam() {
  try { sessionStorage.removeItem(selectionKey) } catch { /* Storage may be disabled. */ }
}

function readTeam(uid: string): string | null {
  try {
    const choice = JSON.parse(sessionStorage.getItem(selectionKey) || 'null')
    if (choice?.uid === uid && typeof choice.id === 'string' && choice.id) return choice.id
  } catch { /* Continue without a saved selection. */ }
  return null
}

function TeamMark({ team }: { team: Team }) {
  return <span className="team-mark" aria-hidden="true">
    <svg width="46" height="50" viewBox="0 0 46 50" fill="none">
      <path d="M23 1 44 8v15c0 12-8 20-21 26C10 43 2 35 2 23V8Z" fill="#dff5e9"/>
      <path d="M23 5 40 11v12c0 10-7 17-17 22C13 40 6 33 6 23V11Z" stroke="#9ed8bb"/>
    </svg>
    <b>{Array.from(team.name)[0]}</b>
  </span>
}

function TeamInfo({ team }: { team: Team }) {
  return <>
    <TeamMark team={team}/>
    <span className="team-name">{team.name}</span>
    <span className="team-role">{team.role}</span>
  </>
}

export default function TeamSelect({ client, uid }: { client: Client, uid: string }) {
  const [selected, setSelected] = useState(() => readTeam(uid))
  const [state, setState] = useState<TeamState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [logout, setLogout] = useState<'idle' | 'busy' | 'failed'>('idle')
  const heading = useRef<HTMLHeadingElement>(null)
  const signingOut = logout === 'busy'

  useEffect(() => {
    if (signingOut) return
    let active = true
    const stop = watchTeams(client.db, uid, selected, result => {
      if (!active || client.auth.currentUser?.uid !== uid) return
      if (result.status === 'removed') clearTeam()
      if (result.status === 'ready' && selected) {
        try { sessionStorage.setItem(selectionKey, JSON.stringify({ uid, id: selected })) } catch { /* tab only */ }
      }
      setState(result)
    })
    return () => { active = false; stop() }
  }, [client, uid, selected, attempt, signingOut])

  useEffect(() => { heading.current?.focus() }, [selected, attempt])

  function open(id: string | null) {
    clearTeam()
    setState({ status: 'loading' })
    setSelected(id)
    setAttempt(n => n + 1)
  }

  async function leave() {
    clearTeam()
    setLogout('busy')
    setState({ status: 'loading' })
    try { await signOut(client.auth) } catch { setLogout('failed') }
  }

  const chosen = selected && state.status === 'ready' ? state.teams[0] : null
  return <main className="teams">
    <header className="teams-header">
      <div className="teams-brand">
        <svg width="34" height="34" viewBox="0 0 38 38" aria-hidden="true">
          <rect width="38" height="38" rx="10" fill="#098454"/>
          <path transform="translate(4 4)" fill="white" d="M28 4H10L2 16h17l-3 4H5l-4 6h18l8-12H10l3-4h11z"/>
        </svg>
        SMARTBUKATSU <small>Web版</small>
      </div>
      <button className="teams-logout" disabled={signingOut} onClick={leave}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M10 3H4v18h6M9 12h12m-5-5 5 5-5 5"/>
        </svg>ログアウト
      </button>
    </header>
    <section className="teams-content" aria-labelledby="team-title">
      <h1 id="team-title" ref={heading} tabIndex={-1}>{selected ? '選択中のチーム' : 'チームを選択'}</h1>
      {logout === 'failed' && <p role="alert">ログアウトできませんでした。もう一度お試しください。</p>}
      <div className="teams-panel" aria-live="polite">
        {signingOut ? <p>ログアウトしています…</p> :
          state.status === 'loading' ? <p role="status">所属情報を確認しています…</p> :
          state.status === 'failed' ? <>
            <p role="alert">所属情報を取得できませんでした。通信状態を確認してください。</p>
            <button className="team-action" onClick={() => open(selected)}>再試行</button>
          </> : state.status === 'removed' ? <p role="alert">このチームへの所属を確認できません。もう一度チームを選択してください。</p> :
          chosen ? <div className="team-row chosen"><TeamInfo team={chosen}/></div> :
          state.status === 'ready' && state.teams.length ? <>
            <p>所属チームから、このタブで利用するチームを選んでください。</p>
            <ul>{state.teams.map(team => <li key={team.id}>
              <button className="team-row" onClick={() => open(team.id)}>
                <TeamInfo team={team}/>
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2"/>
                </svg>
              </button>
            </li>)}</ul>
          </> : <>
            <p>所属しているチームがありません。スマホ版でチームに参加してください。</p>
            <button className="team-action" onClick={() => open(null)}>再読み込み</button>
          </>}
        {selected && !signingOut && <button className="team-action" onClick={() => open(null)}>
          {chosen ? 'チームを切り替える' : 'チーム一覧に戻る'}
        </button>}
      </div>
      <p className="teams-note">共用のパソコンでは、利用後にログアウトしてください。</p>
    </section>
  </main>
}

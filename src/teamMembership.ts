import { doc, onSnapshot, type Firestore, type FirestoreError, type Unsubscribe } from 'firebase/firestore'

const labels = new Map([
  ['owner', '監督'], ['admin', '管理者'], ['staff', 'スタッフ'], ['captain', 'キャプテン'],
  ['guardian', '保護者'], ['alumni', 'OB・OG'], ['member', '部員'],
])

export type Team = { id: string, name: string, role: string }
export type TeamState =
  | { status: 'loading' | 'failed' | 'removed' }
  | { status: 'ready', teams: Team[] }

function teamIds(profile: Record<string, unknown>) {
  const candidates = Array.isArray(profile.teamIds) ? profile.teamIds : []
  return [...new Set([...candidates, profile.activeTeamId].filter(
    (id): id is string => typeof id === 'string' && !!id.trim() && !id.includes('/') && id !== '.' && id !== '..',
  ))]
}

// The profile is only a list of candidates. A team is visible only while its
// member document and team document have both been confirmed by the server.
export function watchTeams(db: Firestore, uid: string, selected: string | null, show: (state: TeamState) => void) {
  let stopped = false
  let generation = 0
  let previous: string[] | undefined
  let timer: number
  let stopProfile: Unsubscribe | undefined
  const children: Unsubscribe[] = []

  function clearChildren() {
    generation++
    previous = undefined
    for (const stop of children.splice(0)) stop()
  }
  function stop() {
    stopped = true
    clearTimeout(timer)
    clearChildren()
    stopProfile?.()
  }
  function fail() {
    if (stopped) return
    stop()
    show({ status: 'failed' })
  }
  function loading() {
    clearTimeout(timer)
    timer = window.setTimeout(fail, 12000)
    show({ status: 'loading' })
  }

  loading()
  stopProfile = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, profile => {
    if (stopped) return
    if (profile.metadata.fromCache || profile.metadata.hasPendingWrites) {
      if (previous) { clearChildren(); loading() }
      return
    }
    if (!profile.exists()) return fail()
    const ids = teamIds(profile.data())
    const targets = selected ? ids.filter(id => id === selected) : ids
    if (previous && previous.length === targets.length && targets.every((id, i) => previous?.[i] === id)) return
    clearChildren()
    previous = targets
    const version = generation
    const current = () => !stopped && version === generation
    const rows = new Map<string, Team | null>()

    function publish() {
      if (!current()) return
      if (rows.size !== targets.length) return loading()
      clearTimeout(timer)
      const teams = targets.map(id => rows.get(id)).filter((row): row is Team => !!row)
      if (selected && !teams.length) {
        stop()
        show({ status: 'removed' })
      } else show({ status: 'ready', teams })
    }

    publish()
    for (const id of targets) {
      let role = ''
      let name = ''
      let stopTeam: Unsubscribe | undefined
      let revision = 0
      function detachTeam() {
        revision++
        stopTeam?.()
        stopTeam = undefined
        name = ''
      }
      function unavailable(error?: FirestoreError) {
        if (!current()) return
        if (error && error.code !== 'permission-denied') return fail()
        detachTeam()
        rows.set(id, null)
        publish()
      }
      function update() {
        if (name && role) rows.set(id, { id, name, role })
        else rows.delete(id)
        publish()
      }
      const stopMember = onSnapshot(doc(db, 'teams', id, 'members', uid), { includeMetadataChanges: true }, member => {
        if (!current()) return
        if (member.metadata.fromCache || member.metadata.hasPendingWrites) {
          detachTeam()
          role = ''
          return update()
        }
        if (!member.exists()) return unavailable()
        role = labels.get(member.data().role) ?? '部員'
        if (stopTeam) return update()
        update()
        const attached = ++revision
        stopTeam = onSnapshot(doc(db, 'teams', id), { includeMetadataChanges: true }, team => {
          if (!current() || attached !== revision) return
          if (team.metadata.fromCache || team.metadata.hasPendingWrites) {
            name = ''
          } else {
            if (!team.exists()) return unavailable()
            const value = team.data().name
            name = typeof value === 'string' && value.trim() ? value.trim() : '名称未設定のチーム'
          }
          update()
        }, error => { if (attached === revision) unavailable(error) })
      }, unavailable)
      children.push(stopMember, detachTeam)
    }
  }, fail)
  return stop
}

import assert from 'node:assert/strict'

// The Vite test server exposes the existing SDK instance to this test only.
export function qrTestPlugin() {
  return {
    name: 'qr-emulator-test',
    apply: 'serve',
    transform(code, id) {
      if (id.endsWith('/src/App.tsx')) {
        return code + '\nexport { client }; export { doc, getDocFromServer } from "firebase/firestore";'
      }
      if (id.endsWith('/src/QrLogin.tsx')) return code + '\nexport { QRCode };'
    },
  }
}

export async function verifyImage(page, url) {
  const matches = await page.evaluate(async expected => {
    const { QRCode } = await import('/src/QrLogin.tsx')
    const image = document.querySelector('img.code')
    return image?.src === await QRCode.toDataURL(expected, { width: 408, margin: 4 })
  }, url)
  assert.ok(matches, 'rendered QR must contain only the expected link')
}

export async function verifySession(page, uid, team, request) {
  const result = await page.evaluate(async ({ uid, team, request }) => {
    const { client, doc, getDocFromServer } = await import('/src/App.tsx')
    const same = client.auth.currentUser?.uid === uid
    async function read(path) {
      try { return (await getDocFromServer(doc(client.db, path))).exists() }
      catch (error) { return error.code }
    }
    return {
      same,
      own: await read('teams/' + team),
      other: await read('teams/unrelated'),
      privateRequest: await read('qrLoginRequests/' + request),
    }
  }, { uid, team, request })
  assert.deepEqual(result, { same: true, own: true, other: 'permission-denied', privateRequest: 'permission-denied' })
  if (process.env.QR_TEAM_TEST === '1') {
    const { verifyTeamSelection } = await import('./teamSelection.mjs')
    await verifyTeamSelection(page, uid, team)
  }
}

export async function verifyGuest(page) {
  await page.locator('img.code').waitFor({ timeout: 15000 })
  assert.ok(await page.evaluate(async () => {
    const { client } = await import('/src/App.tsx')
    return client.auth.currentUser === null &&
      sessionStorage.getItem('smartbukatsu.web.team') === null &&
      !Object.keys(sessionStorage).some(key => key.startsWith('firebase:authUser:')) &&
      !Object.keys(localStorage).some(key => key.startsWith('firebase:authUser:'))
  }))
}

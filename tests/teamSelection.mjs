// Runs inside the mobile repository's QR browser test, after verified sign-in.
// The Admin SDK is only used to seed isolated fixtures in the local emulator.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import path from 'node:path'

const seen = new Set()
export async function verifyTeamSelection(page, uid, first) {
  assert.equal(process.env.GCLOUD_PROJECT, 'demo-smartbukatsu')
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
  const require = createRequire(path.resolve('functions/index.js'))
  const db = require('firebase-admin/firestore').getFirestore()
  const profile = db.doc('users/' + uid)
  const row = page.locator('button.team-row')
  const selected = page.locator('.chosen')
  const button = name => page.getByRole('button', { name })
  const waitForText = text => page.getByText(text, { exact: true }).waitFor()
  const firstName = '青葉高校 バスケットボール部'
  const secondName = 'みどりジュニアクラブ'

  if (!seen.has(uid)) {
    await page.getByText(/所属しているチームがありません/).waitFor()
    assert.equal(await row.count(), 0)
    await db.doc('teams/' + first).update({ name: firstName })
    await profile.update({ teamIds: [first, first, 'bad/id', 'unrelated'], activeTeamId: first })
    await button(/青葉高校/).waitFor()
    assert.equal(await row.count(), 1)
    await row.focus()
    await page.keyboard.press('Enter')
    await selected.waitFor()
    await waitForText('部員')
    seen.add(uid)
    return
  }

  // The parent reloads the page before its second verification of each UID.
  await selected.waitFor()
  await waitForText(firstName)
  if (seen.size > 1) return

  const second = randomUUID()
  const member = db.doc('teams/' + second + '/members/' + uid)
  await db.doc('teams/' + second).set({ name: secondName })
  await member.set({ role: 'guardian' })
  await profile.update({ activeTeamId: second })
  await button('チームを切り替える').click()
  await button(/みどりジュニアクラブ/).waitFor()
  assert.equal(await row.count(), 2)
  await page.setViewportSize({ width: 360, height: 740 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  if (process.env.QR_TEAM_PREVIEW === '1') {
    await page.screenshot({ path: path.join(process.env.QR_WEB_ROOT, 'dist/team-narrow.png') })
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  if (process.env.QR_TEAM_PREVIEW === '1') {
    await page.screenshot({ path: path.join(process.env.QR_WEB_ROOT, 'dist/team-list.png') })
  }
  await button(/みどりジュニアクラブ/).click()
  await selected.waitFor()
  await waitForText('保護者')
  await member.update({ role: 'staff' })
  await waitForText('スタッフ')
  await db.doc('teams/' + first).update({ name: '切替前のチーム' })
  assert.equal(await page.getByText('切替前のチーム').count(), 0)

  // A stale activeTeamId may still permit team reads in the legacy Rules.
  // The screen must require a current member document independently.
  await member.delete()
  await page.getByText(/所属を確認できません/).waitFor()
  assert.equal(await selected.count(), 0)
  await button('チーム一覧に戻る').click()
  await button(/切替前のチーム/).waitFor()
  assert.equal(await row.count(), 1)
  assert.equal(await page.getByText(secondName).count(), 0)
  await page.goto(new URL('/?team=unrelated#team=unrelated', page.url()).href)
  await button(/切替前のチーム/).waitFor()
  assert.equal(await selected.count(), 0)
  assert.equal(await page.getByText('Other').count(), 0)
  await page.goBack()
  await button(/切替前のチーム/).waitFor()
  await page.evaluate(({ uid, id }) => {
    sessionStorage.setItem('smartbukatsu.web.team', JSON.stringify({ uid, id }))
  }, { uid, id: second })
  await page.reload()
  await page.getByText(/所属を確認できません/).waitFor()
  assert.equal(await selected.count(), 0)
  await button('チーム一覧に戻る').click()
  await button(/切替前のチーム/).waitFor()

  const saved = (await profile.get()).data()
  await profile.delete()
  await button('再試行').waitFor()
  assert.equal(await row.count(), 0)
  await profile.set(saved)
  await button('再試行').click()
  await button(/切替前のチーム/).click()
  await selected.waitFor()
  assert.equal((await profile.get()).get('activeTeamId'), second)
  await profile.update({ teamIds: [] })
  await page.getByText(/所属を確認できません/).waitFor()
  await profile.set(saved)
  await button('チーム一覧に戻る').click()
  await button(/切替前のチーム/).click()
  await selected.waitFor()
}

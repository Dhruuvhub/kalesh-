import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { chromium } from '@playwright/test'
import { catalog, change, files } from './catalog.mjs'
import { startAdmin } from './server.mjs'

function copyPacks(t) {
  const root = mkdtempSync(join(tmpdir(), 'kalesh-question-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const name of files) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    copyFileSync(name, join(root, name))
  }
  return root
}
test('edits and removals round trip across every source without touching a different pack', (t) => {
  const root = copyPacks(t)
  const initial = catalog(root).decks
  const kinds = new Set()
  for (const deck of initial) {
    const key = [deck.group, deck.game, deck.kind, deck.place].join('/')
    if (kinds.has(key)) continue
    kinds.add(key)
    const sample =
      deck.game === 1
        ? 'Never have I ever made up a test.'
        : deck.game === 3
          ? ['Test one', 'Test two']
          : 'What is the test?'
    const updated = change(root, { ...deck, action: 'add', value: sample }).find((d) => d.id === deck.id)
    assert.deepEqual(updated.entries, [sample, ...deck.entries])
    assert.throws(() => change(root, { ...deck, action: 'remove', index: 0 }), /changed/)
    assert.throws(
      () =>
        change(root, {
          ...updated,
          action: 'add',
          value: Array.isArray(sample) ? [...sample].reverse() : sample.toUpperCase(),
        }),
      /already/,
    )
    change(root, { ...updated, action: 'remove', index: 0 })
  }
  assert.deepEqual(catalog(root).decks, initial)
})
test('protects pack sizes and rejects malformed entries', (t) => {
  const root = copyPacks(t)
  const { decks } = catalog(root)
  const full = decks.find((d) => d.minimum === 10 && d.entries.length === 10)
  assert.throws(() => change(root, { ...full, action: 'remove', index: 1 }), /at least 10/)
  const pair = decks.find((d) => d.game === 3)
  for (const value of ['One', ['One', 'one'], ['x'.repeat(199), 'y'], null])
    assert.throws(() => change(root, { ...pair, action: 'edit', index: 1, value }))
  assert.throws(() => change(root, { ...pair, id: '../../package.json', action: 'remove', index: 0 }))
  assert.deepEqual(catalog(root).decks, decks)
})
test('Custom checks tokens, expanded length and both revisions before moving a question', (t) => {
  const root = copyPacks(t)
  const { decks } = catalog(root)
  const singles = decks.find((d) => d.group === 'Singles' && d.game === 3)
  const couples = decks.find((d) => d.group === 'Couples' && d.game === 3)
  for (const bad of ['{count}', '{name}', '{{player}}', '{match', 'x'.repeat(178) + '{match}'])
    assert.throws(() => change(root, { ...singles, action: 'add', value: ['First', bad] }), /only|200/)
  const move = {
    ...singles,
    action: 'edit',
    index: 0,
    value: ['Cook for {player}', 'Cook for {match}'],
    targetId: couples.id,
  }
  assert.throws(() => change(root, { ...move, targetRevision: 'stale' }), /changed/)
  assert.throws(() => change(root, { ...move, targetId: decks[0].id }), /Custom pack/)
  assert.deepEqual(catalog(root).decks, decks)
})
test('server requires the local key, serves only bundled assets and rejects foreign origins', async (t) => {
  const root = copyPacks(t)
  const { server, link } = await startAdmin(root)
  t.after(() => server.close())
  const { origin, hash } = new URL(link)
  const url = origin + '/api/questions'
  const unlock = (from) =>
    fetch(origin + '/api/unlock', {
      method: 'POST',
      headers: { Origin: from, Authorization: 'Bearer ' + hash.slice(1) },
    })
  assert.equal((await unlock('https://example.org')).status, 403)
  const response = await unlock(origin)
  assert.equal(response.status, 200)
  assert.equal((await unlock(origin)).status, 403)
  const { key } = await response.json()
  const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  assert.equal(server.address().address, '127.0.0.1')
  assert.equal((await fetch(url)).status, 403)
  assert.equal((await fetch(url, { headers })).status, 200)
  assert.equal((await fetch(origin + '/worker/truth-prompts.json', { headers })).status, 404)
  const deck = catalog(root).decks[0]
  const body = JSON.stringify({ id: deck.id, revision: deck.revision, action: 'remove', index: 0 })
  for (const h of [{ Origin: origin }, headers, { ...headers, Origin: 'https://example.org' }]) {
    assert.equal((await fetch(url, { method: 'POST', headers: h, body })).status, 403)
  }
  assert.deepEqual(catalog(root).decks[0], deck)
})
test('developer can manage questions privately on desktop and mobile', async (t) => {
  const root = copyPacks(t)
  const { server, link } = await startAdmin(root)
  t.after(() => server.close())
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined })
  t.after(() => browser.close())
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  page.setDefaultTimeout(4000)
  const button = (name, container = page) =>
    container.getByRole('button', { name, exact: typeof name === 'string' })
  const dialog = page.getByRole('dialog')
  const folder = () => catalog(root).decks
  await page.goto(new URL(link).origin)
  await page.getByText(/Open the private link/).waitFor()
  await page.goto('about:blank')
  await page.goto(link)
  await page.getByRole('button', { name: /Custom/, pressed: true }).waitFor()
  const bookmark = new URL(link).origin + '/custom'
  assert.equal(page.url(), bookmark)
  const reopened = await context.newPage()
  await reopened.goto(bookmark)
  await reopened.getByRole('button', { name: /Custom/, pressed: true }).waitFor({ timeout: 4000 })
  await reopened.close()
  await button(/Standard/).click()
  await button(/Would You Rather/).click()
  assert.equal(new URL(page.url()).hash, '')
  await button('Add question').click()
  await dialog.getByLabel('Option A').fill('Do a local test')
  await dialog.getByLabel('Option B').fill('Do two local tests')
  await button('Add question', dialog).click()
  await page.getByText('Do a local test or Do two local tests?').waitFor()
  await page.reload()
  await button(/Standard/).click()
  await button(/Would You Rather/).click()
  await page.getByRole('searchbox').fill('two local tests')
  await button('Edit question').click()
  await dialog.getByLabel('Option A').fill('Run a test')
  await button('Save changes', dialog).click()
  await page.getByText('Run a test or Do two local tests?').waitFor()
  await button('Remove question').first().click()
  await button('Cancel', dialog).click()
  await button('Remove question').first().click()
  await button('Remove', dialog).click()
  await page.getByText('Removed from local pack').waitFor()
  assert.deepEqual(folder(), catalog('.').decks)
  await button(/Custom/).click()
  await button(/Would You Rather/).click()
  await button('Add question').click()
  await button('Couples', dialog).click()
  await dialog.getByLabel('Option A').fill('Sing with ')
  await button(/player\}/, dialog).click()
  await dialog.getByLabel('Option B').fill('Dance with ')
  await button(/match\}/, dialog).click()
  await dialog.getByText(/Sing with Asha or Dance with Kabir/).waitFor()
  await button('Add question', dialog).click()
  const added = page.getByText('Sing with {player} or Dance with {match}?')
  await added.waitFor()
  assert.equal(await page.getByLabel('Audience').inputValue(), 'Couples')
  await button('Edit question').first().click()
  await button('Singles', dialog).click()
  await button('Save changes', dialog).click()
  await page.getByText('Changes saved locally').waitFor()
  assert.equal(await page.getByLabel('Audience').inputValue(), 'Singles')
  await added.waitFor()
  await button('Remove question').first().click()
  await button('Remove', dialog).click()
  await page.getByText('Removed from local pack').waitFor()
  assert.deepEqual(folder(), catalog('.').decks)
  await page.setViewportSize({ width: 375, height: 812 })
  await button(/Group packs/).click()
  await button('Add question').click()
  await dialog.getByLabel('Player group').selectOption('Party')
  await dialog.getByLabel('Type').selectOption('dare')
  await dialog.getByLabel('Setting').selectOption('call')
  await dialog.getByRole('textbox').fill('Welcome {count} people to the test call.')
  await button('Add question', dialog).click()
  await page.getByText('Welcome {count} people to the test call.').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  for (const name of files.slice(0, 3))
    assert.deepEqual(readFileSync(join(root, name)), readFileSync(name))
  assert.equal(
    folder().find((d) => d.group === 'Party' && d.kind === 'dare' && d.place === 'call').entries[0],
    'Welcome {count} people to the test call.',
  )
})

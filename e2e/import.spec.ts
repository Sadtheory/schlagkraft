import { expect, test } from '@playwright/test'
import { classicFiles, classicRecord, stream } from '../tests/chessbase-files'

const year = new Date().getFullYear()
const MOVES = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6'
const pgn = (white: string, black: string, date: string, result: string) =>
  `[Event "Club"]\n[White "${white}"]\n[Black "${black}"]\n[Date "${date}"]\n[Result "${result}"]\n\n${MOVES} ${result}\n\n`
const FILE = {
  name: 'club.pgn',
  mimeType: 'text/plain',
  buffer: Buffer.from(
    pgn('Muster, Anna', 'Ben', `${year - 1}.12.01`, '1-0') + pgn('Carlo', 'Muster, Anna', `${year - 2}.05.01`, '1-0') + pgn('Dora', 'Emil', '2020.01.01', '0-1'),
  ),
}

test('imports a PGN file, keeps it after a reload and removes it on request', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Turnierpartien' })
  await card.locator('input[type=file]').setInputFiles(FILE)
  await expect(card.getByRole('checkbox', { name: /Muster, Anna/ })).toBeChecked()
  await card.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(card.getByRole('status')).toHaveText('2 neue Partien · 1 ohne dich')

  await page.reload()
  await expect(page.getByRole('heading', { name: '2 Partien' })).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(2)

  // Once there are games the import is folded away
  await expect(card).toBeHidden()
  await page.getByRole('heading', { name: 'Partien holen' }).click()
  await card.locator('input[type=file]').setInputFiles(FILE)
  await card.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(card.getByRole('status')).toContainText('2 schon vorhanden')

  await page.getByRole('button', { name: 'Am Brett entfernen' }).click()
  await page.getByRole('button', { name: 'Entfernen', exact: true }).click()
  await expect(page.locator('tbody tr')).toHaveCount(0)
  await expect(card).toBeVisible()
})

test('imports a ChessBase database and asks for the files that are missing', async ({ page }) => {
  // 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6
  const moves = classicRecord(0, stream(0xff, 0xff, 0xfe, 0xdd, 0x71, 0x2d, 0xf6, 0x90))
  const game = { white: 0, black: 1, moves, date: [year - 1, 12, 1] as [number, number, number], result: 2 }
  const files = classicFiles('Partien', { players: [['Muster', 'Anna'], ['Ben', '']], event: 'Club', place: 'Musterstadt', games: [game] }).map((f) => ({
    name: f.name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(f.bytes),
  }))
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Turnierpartien' })
  await card.locator('input[type=file]').setInputFiles(files.slice(0, 1))
  await expect(card.getByRole('status')).toContainText('Es fehlt noch: Partien.cbg, Partien.cbp, Partien.cbt')
  // The first file is remembered
  await card.locator('input[type=file]').setInputFiles(files.slice(1))
  await card.getByRole('checkbox', { name: /Muster, Anna/ }).check()
  await card.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(card.getByRole('status')).toHaveText('1 neue Partie')
})

test('loads Lichess games and weighs over-the-board games higher', async ({ page }) => {
  const players = { white: { user: { id: 'tester', name: 'Tester' } }, black: { user: { id: 'other', name: 'Other' } } }
  const game = { id: 'abcdefgh', variant: 'standard', speed: 'rapid', status: 'mate', createdAt: Date.now(), winner: 'white', moves: MOVES.replace(/\d+\. /g, ''), players }
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: JSON.stringify(game) + '\n', headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await expect(card.getByRole('status')).toHaveText('1 neue Partie von 1 geladenen.')
  await expect(page.locator('tbody tr').first()).toContainText('1,00')
})

test('explains an unknown account, also in English', async ({ page }) => {
  await page.route('https://api.chess.com/**', (route) => route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Chess.com' })
  await card.getByLabel('Benutzername').fill('nobody')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await expect(card.getByRole('status')).toHaveText('Dieses Konto gibt es bei Chess.com nicht.')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(card.getByRole('status')).toHaveText('This account does not exist on Chess.com.')
})

test('does not scroll sideways', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('region', { name: 'Turnierpartien' }).locator('input[type=file]').setInputFiles(FILE)
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('takes everything to another browser with a backup', async ({ page, browser }) => {
  await page.goto('/')
  await page.getByRole('region', { name: 'Turnierpartien' }).locator('input[type=file]').setInputFiles(FILE)
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(page.getByRole('heading', { name: '2 Partien' })).toBeVisible()
  const waiting = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Sicherung speichern' }).click()
  const download = await waiting
  expect(download.suggestedFilename()).toMatch(/^schlagkraft-\d{4}-\d\d-\d\d\.json$/)

  const other = await (await browser.newContext({ locale: 'de-DE' })).newPage()
  await other.goto(page.url())
  const card = other.getByRole('region', { name: 'Sicherung' })
  await card.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(card.getByRole('status')).toHaveText('Das ist keine Sicherung von Schlagkraft.')
  await card.locator('input[type=file]').setInputFiles(await download.path())
  await expect(card.getByRole('status')).toHaveText('2 neue Partien')
  await expect(other.getByRole('heading', { name: '2 Partien' })).toBeVisible()
  await other.context().close()
})

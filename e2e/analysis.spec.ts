import { expect, test, type Page } from '@playwright/test'

// One after the other, because each page already starts several engines
test.describe.configure({ mode: 'default' })

const MOVES = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7'
/** Games that differ from the first moves on, because the engine looks at a shared opening only once. */
const START = ['a3', 'g3', 'Na3'].flatMap((white) => ['h6', 'h5', 'g6', 'g5'].map((black) => `1. ${white} ${black}`))
const REST = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 Nh2 Nb6 Nf1 Nbd7 Ng3 Nb6'
const different = (i: number) => `${START[i]} ${i < 4 || i > 7 ? REST : REST.replaceAll('g3', 'e3')}`
const year = new Date().getFullYear()
const file = (count: number, moves: string | ((i: number) => string) = MOVES) => ({
  name: 'club.pgn',
  mimeType: 'text/plain',
  buffer: Buffer.from(
    Array.from({ length: count }, (_, i) => `[White "Muster, Anna"]\n[Black "Gegner ${i}"]\n[Date "${year - 1}.12.01"]\n[Result "1-0"]\n\n${typeof moves === 'string' ? moves : moves(i)} 1-0\n\n`).join(''),
  ),
})

async function importGames(page: Page, count: number, moves?: string | ((i: number) => string)) {
  await page.goto('/')
  await page.getByRole('region', { name: 'Turnierpartien' }).locator('input[type=file]').setInputFiles(file(count, moves))
  const me = page.getByRole('checkbox', { name: /Muster, Anna/ })
  await me.check()
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(page.getByRole('heading', { name: count === 1 ? '1 Partie' : `${count} Partien` })).toBeVisible()
}

const panel = (page: Page) => page.getByRole('region', { name: 'Analyse' })
const analysed = async (page: Page) => Number((await panel(page).getByText(/analysiert\. Das/).textContent())!.trim().split(' ')[0])

test('analyses a game with the real engine and keeps the result', async ({ page }) => {
  test.setTimeout(90_000)
  // White leaves the queen en prise on move 4
  await importGames(page, 1, '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxe5+ Nxe5 5. Bb3 d5')
  const cell = page.locator('tbody tr td:nth-child(5)')
  await expect(cell).toHaveText('–')
  await panel(page).getByRole('button', { name: 'Analyse starten' }).click()
  await expect(panel(page)).toContainText('1 von 1 Partie analysiert. Das sind 100', { timeout: 20_000 })
  await expect(cell).toHaveText(/^[1-3]$/)
  await expect(panel(page).getByRole('button')).toHaveCount(0)

  // A higher level offers the same game again and keeps the old result until then
  await panel(page).getByRole('radio', { name: /^Sehr genau/ }).check()
  await expect(panel(page).getByRole('button', { name: 'Genauer analysieren' })).toBeVisible()
  await expect(cell).toHaveText(/^[1-3]$/)
  await panel(page).getByRole('button', { name: 'Genauer analysieren' }).click()
  await expect(panel(page)).toContainText('1 von 1 Partie analysiert. Das sind 100', { timeout: 40_000 })
  const count = await cell.textContent()

  await page.reload()
  await expect(panel(page).getByRole('radio', { name: /^Sehr genau/ })).toBeChecked()
  await expect(panel(page)).toContainText('1 von 1 Partie analysiert')
  await expect(cell).toHaveText(count!)
})

test('pauses, stays paused after a reload and finishes after going on', async ({ page }) => {
  // Real analysis of twelve games, small machines need more than the usual 30 seconds
  test.setTimeout(120_000)
  await importGames(page, 12, different)
  await panel(page).getByRole('button', { name: 'Analyse starten' }).click()
  await expect.poll(() => analysed(page), { timeout: 20_000 }).toBeGreaterThan(0)
  await panel(page).getByRole('button', { name: 'Pause' }).click()
  await expect(panel(page).getByRole('button', { name: 'Weiter analysieren' })).toBeVisible()
  const before = await analysed(page)
  expect(before).toBeLessThan(12)

  await page.reload()
  await expect(panel(page).getByRole('button', { name: 'Weiter analysieren' })).toBeVisible()
  expect(await analysed(page)).toBe(before)
  await panel(page).getByRole('button', { name: 'Weiter analysieren' }).click()
  await expect(panel(page)).toContainText('12 von 12 Partien analysiert', { timeout: 90_000 })
})

test('goes on by itself after a reload in the middle', async ({ page }) => {
  test.setTimeout(120_000)
  await importGames(page, 8, different)
  await panel(page).getByRole('button', { name: 'Analyse starten' }).click()
  await expect.poll(() => analysed(page), { timeout: 20_000 }).toBeGreaterThan(0)
  await page.reload()
  await expect(panel(page)).toContainText('8 von 8 Partien analysiert', { timeout: 90_000 })
})

test('says so when the engine does not start', async ({ page }) => {
  await page.route('**/engine/*.js', (route) => route.abort())
  await importGames(page, 2)
  await panel(page).getByRole('button', { name: 'Analyse starten' }).click()
  await expect(panel(page).getByRole('alert')).toContainText('Stockfish läuft in diesem Browser gerade nicht')
  await expect(panel(page).getByRole('button', { name: 'Analyse starten' })).toBeVisible()
})

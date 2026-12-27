import { expect, test } from '@playwright/test'

const PGN = '[White "A"]\n[Black "B"]\n[WhiteElo "1500"]\n[BlackElo "1500"]\n[Date "2026.11.01"]\n[Result "0-1"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxe5+ Nxe5 5. Bb3 d5 0-1\n'

test('works under its security policy', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  await page.goto('./')
  await page.getByRole('region', { name: 'Turnierpartien' }).locator('input[type=file]').setInputFiles({ name: 'a.pgn', mimeType: 'text/plain', buffer: Buffer.from(PGN) })
  await page.getByRole('checkbox', { name: /^A/ }).check()
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await page.getByRole('button', { name: 'Analyse starten' }).click()
  await expect(page.getByText('1 von 1 Partie analysiert')).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('.skills').first()).toBeVisible()
  expect(problems).toEqual([])
})

test('reaches the two chess sites and nothing else', async ({ page }) => {
  await page.route(/^https:/, (route) => route.fulfill({ status: 200, body: '', headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('./')
  const reached = (url: string) => page.evaluate((u) => fetch(u).then(() => true, () => false), url)
  expect(await reached('https://lichess.org/api/games/user/x')).toBe(true)
  expect(await reached('https://api.chess.com/pub/player/x/games/archives')).toBe(true)
  expect(await reached('https://example.com/')).toBe(false)
})

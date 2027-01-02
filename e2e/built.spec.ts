import { expect, test, type Page } from '@playwright/test'
import { section } from './sections'

const PGN = '[White "A"]\n[Black "B"]\n[WhiteElo "1500"]\n[BlackElo "1500"]\n[Date "2026.11.01"]\n[Result "0-1"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxe5+ Nxe5 5. Bb3 d5 0-1\n'

async function analyse(page: Page, pgn: string, count: string) {
  await page.getByRole('region', { name: 'Turnierpartien' }).locator('input[type=file]').setInputFiles({ name: 'a.pgn', mimeType: 'text/plain', buffer: Buffer.from(pgn) })
  await page.getByRole('checkbox', { name: /^A/ }).check()
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await page.getByRole('button', { name: /^(Analyse starten|Weiter analysieren)$/ }).click()
  await expect(page.getByText(`${count} analysiert`)).toBeVisible({ timeout: 25_000 })
}

test('works under its security policy', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  await page.goto('./')
  await analyse(page, PGN, '1 von 1 Partie')
  await section(page, 'skills')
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

test('starts and analyses without the internet after the first visit', async ({ page, context }) => {
  test.setTimeout(60_000)
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await analyse(page, PGN, '1 von 1 Partie')
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Schlagkraft' })).toBeVisible()
  await section(page, 'games')
  await page.getByRole('heading', { name: 'Partien holen' }).click()
  await analyse(page, PGN.replace('2026.11.01', '2026.11.02').replace('5. Bb3 d5', '5. Be2 d5'), '2 von 2 Partien')
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json())
  expect(manifest.name).toBe('Schlagkraft')
})

test('does not start inside a frame of another site', async ({ page, baseURL }) => {
  await page.setContent(`<iframe src="${baseURL}"></iframe>`)
  const frame = page.frameLocator('iframe')
  await expect(frame.getByRole('link', { name: 'Schlagkraft' })).toHaveAttribute('target', '_blank')
  await expect(frame.getByRole('button')).toHaveCount(0)
})

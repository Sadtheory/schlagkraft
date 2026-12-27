import { expect, test } from '@playwright/test'

const DAY = 86_400_000
const MOVES = 'e4 e5 Qg4 Nf6 Nc3 a6 Qd1 Nc6 Nf3 d6 Be2 Be7 O-O O-O a3 h6 h3 Be6 d3 Qd7'
const player = (name: string) => ({ user: { id: name.toLowerCase(), name }, rating: 1500 })
/** The queen hangs on move 3 in every older and every fifth recent game */
const games = Array.from({ length: 160 }, (_, i) => {
  const recent = i < 80
  const hangs = !recent || i % 5 === 0
  return {
    id: `game${String(i).padStart(4, '0')}`, variant: 'standard', speed: 'rapid', status: 'resign', winner: 'white', moves: MOVES,
    clock: { initial: 600, increment: 5 }, clocks: MOVES.split(' ').map((_, ply) => 60_000 - ply * 500), createdAt: Date.now() - (recent ? 5 : 200 + (i % 3) * 30) * DAY,
    players: { white: player('Tester'), black: player(`Other${i}`) },
    analysis: MOVES.split(' ').map((_, ply) => (hangs && ply === 4 ? { eval: -900 } : hangs && ply === 5 ? { eval: 0, best: 'f6g4' } : { eval: 0 })),
  }
})

test('names a weakness, shows its trend and links to examples', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  const tactics = page.getByRole('region', { name: 'Stärken und Schwächen' })
  const row = tactics.locator('li > details').first()
  await expect(row).toContainText('Schwäche')
  await expect(row).toContainText('Figur eingestellt')
  await expect(row).toContainText('wird besser')
  await expect(tactics).toContainText('Zu wenig Daten')

  await expect(tactics.getByRole('row', { name: /mit Weiß/ })).toContainText('160')
  await expect(tactics.getByRole('heading', { name: 'Zeit und Vorteil' })).toBeVisible()
  // Every topic shows something, the rest is folded away
  for (const name of ['Taktik', 'Eröffnungsphase', 'Mittelspiel', 'Endspiel']) await expect(tactics.getByRole('heading', { name, exact: true })).toBeVisible()
  expect(await tactics.locator('.skills > li').count()).toBeLessThan(10)
  await expect(tactics.getByRole('heading', { name: 'Mittelspiel nach Lage' })).toHaveCount(0)
  for (const summary of await tactics.locator('.more > summary').all()) await summary.click()
  for (const name of ['Teilgebiete der Eröffnungsphase', 'Mittelspiel nach Lage', 'Mittelspiel nach Fehlerart', 'Mittelspiel nach Plan', 'Taktische Fehler nach Motiv', 'Wer hatte die Chance?', 'Andere Schlagzüge genauer', 'Falscher Abtausch nach Tauschart', 'Endspiele nach Material']) {
    await expect(tactics.getByRole('heading', { name })).toBeVisible()
  }

  await expect(tactics.getByRole('heading', { name: 'Wo passieren die meisten Fehler?' })).toBeVisible()
  await expect(tactics.locator('.lists li').first()).toContainText(/Taktik\s*96 · 100\s%/)
  await tactics.getByRole('button', { name: 'Nach Menge' }).click()
  await expect(tactics.getByRole('button', { name: 'Nach Menge' })).toHaveAttribute('aria-pressed', 'true')
  await expect(row).toContainText(/\d\s%\s*der Partien/)
  await expect(row).toContainText('Andere')
  await expect(row.getByRole('img', { name: 'Stellung vor deinem Zug' })).toHaveCount(0)

  await row.locator('summary').click()
  await expect(row.getByRole('img', { name: 'Stellung vor deinem Zug' })).toHaveCount(5)
  await expect(row.locator('circle').first()).toBeVisible()
  await expect(row.getByRole('link').first()).toHaveAttribute('href', /lichess\.org\/game\d+#4$/)
  await expect(row).toContainText(/Dein Zug: 3\.\sSc3.*Starke Antwort: Sxg4/s)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('region', { name: 'Strengths and weaknesses' })).toContainText('Strong answer: Nxg4')
})

test('keeps the results of each game, but only as long as the rules are the same', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  const amounts = page.getByRole('region', { name: 'Stärken und Schwächen' }).locator('.lists')
  await expect(amounts).toContainText('96')

  /** Removes all mistakes from the stored results, which shows whether they are used */
  const empty = (version?: string) => page.evaluate((version) => new Promise<number>((resolve, reject) => {
    const request = indexedDB.open('schachplan')
    request.onsuccess = () => {
      const tx = request.result.transaction('results', 'readwrite')
      const store = tx.objectStore('results')
      let count = 0
      store.openCursor().onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result
        if (!cursor) return
        count++
        cursor.update({ ...cursor.value, version: version ?? cursor.value.version, results: { ...cursor.value.results, tactics: { ...cursor.value.results.tactics, errors: [] } } })
        cursor.continue()
      }
      tx.oncomplete = () => { request.result.close(); resolve(count) }
      tx.onerror = () => reject(tx.error)
    }
  }), version)

  await expect.poll(() => empty('older')).toBe(160)
  await page.reload()
  await expect(amounts).toContainText('96')

  await expect.poll(() => empty()).toBe(160)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Stärken und Schwächen' })).toContainText('Das Wichtigste zu jedem Thema')
  await expect(amounts).toHaveCount(0)
})

test('shows the type of player with its scales', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  const style = page.getByRole('region', { name: 'Dein Spielertyp' })
  await expect(style).toContainText('Allrounder')
  await expect(style.locator('.traits > li')).toHaveCount(6)
  // The test games end after ten moves
  await expect(style).toContainText('Dafür reichen deine Partien noch nicht.')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('makes a weekly plan for the weakness and remembers the time', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  const plan = page.getByRole('region', { name: 'Dein Wochenplan' })
  await expect(plan).toContainText('Figur eingestellt')
  await expect(plan.getByRole('link', { name: 'Hängende Figur' }).first()).toHaveAttribute('href', 'https://lichess.org/training/hangingPiece')
  await expect(plan.locator('.days > li')).toHaveCount(4)

  await plan.getByLabel('Stunden pro Woche').fill('3')
  await plan.getByLabel('Stunden pro Woche').blur()
  await plan.getByLabel('Tage pro Woche').selectOption('3')
  await expect(plan.locator('.days > li')).toHaveCount(3)
  await expect(plan.locator('.days h3').first()).toContainText('1 h')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  await page.reload()
  await expect(plan.getByLabel('Stunden pro Woche')).toHaveValue('3')
  await expect(plan.locator('.days > li')).toHaveCount(3)
})

test('shows over-the-board and online games side by side', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  const section = page.getByRole('region', { name: 'Stärken und Schwächen' })
  await expect(section).toContainText('aus 160 Partien')
  // Online games only
  await expect(section.locator('.sides')).toHaveCount(0)

  // The first 60 games become games over the board
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('schachplan')
    request.onsuccess = () => {
      const tx = request.result.transaction('games', 'readwrite')
      let count = 0
      tx.objectStore('games').openCursor().onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result
        if (!cursor || count++ === 60) return
        cursor.update({ ...cursor.value, source: 'otb' })
        cursor.continue()
      }
      tx.oncomplete = () => { request.result.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }))
  await page.reload()
  await expect(section.locator('.sides thead')).toContainText(/Am Brett\s*60 Partien\s*Online\s*100 Partien/)
  await expect(section.locator('.sides tbody')).toContainText('Mittelspiel')
  await section.getByRole('button', { name: 'Nur am Brett' }).click()
  await expect(section).toContainText('aus 60 Partien')
  await section.getByRole('button', { name: 'Nur online' }).click()
  await expect(section).toContainText('aus 100 Partien')
  await section.getByRole('button', { name: 'Alles zusammen' }).click()
  await expect(section).toContainText('aus 160 Partien')

  const style = page.getByRole('region', { name: 'Dein Spielertyp' })
  await expect(style.getByRole('heading', { name: 'Deine derzeitigen Eröffnungen' })).toBeVisible()
  await expect(style.locator('tbody tr')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

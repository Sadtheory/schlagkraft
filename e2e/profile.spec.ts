import { expect, test } from '@playwright/test'
import { section } from './sections'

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

  await section(page, 'skills')
  const tactics = page.getByRole('region', { name: 'Stärken und Schwächen' })
  const row = tactics.locator('li > details').first()
  await expect(row).toContainText('Schwäche')
  await expect(row).toContainText('Figuren sichern')
  await expect(row).toContainText('96 Fehler, vermutlich')
  await expect(row).toContainText('wird besser')
  await expect(tactics).toContainText('Keine Daten')

  await expect(tactics.getByRole('row', { name: /mit Weiß/ })).toContainText('160')
  await expect(tactics.getByRole('heading', { name: 'Zeit und Vorteil' })).toBeVisible()
  // Every topic shows something, the rest is folded away
  for (const name of ['Taktik', 'Eröffnungsphase', 'Mittelspiel', 'Endspiel']) await expect(tactics.getByRole('heading', { name, exact: true })).toBeVisible()
  expect(await tactics.locator('.skills > li').count()).toBeLessThan(10)
  await expect(tactics.getByRole('heading', { name: 'Mittelspiel nach Lage' })).toHaveCount(0)
  for (const summary of await tactics.locator('.more > summary').all()) await summary.click()
  for (const name of ['Teilgebiete der Eröffnungsphase', 'Mittelspiel nach Lage', 'Mittelspiel nach Art', 'Mittelspiel nach Plan', 'Taktik nach Motiv', 'Wer hatte die Chance?', 'Andere Schlagzüge genauer', 'Andere Fehler beim Abtausch', 'Falsch getauschte Figuren nach Art', 'Endspiele nach Material']) {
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
  await section(page, 'skills')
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

test('shows what the player is good at, what to work on and how they play', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  await section(page, 'style')
  const style = page.getByRole('region', { name: 'Dein Spielertyp' })
  await expect(style.locator('.areas > li')).toHaveCount(7)
  await expect(style).toContainText('Daran solltest du arbeiten')
  await expect(style).toContainText('Figur eingestellt')
  await style.getByText('So spielst du').click()
  await expect(style.locator('.traits > li')).toHaveCount(6)
  // The test games end after ten moves
  await expect(style).toContainText('Dafür reichen deine Partien noch nicht.')
  // The engine checks the puzzle first
  await style.getByRole('button', { name: /Aufgabe/ }).first().click()
  await expect(page.getByRole('region', { name: 'Deine Fehler als Aufgaben' })).toContainText('Thema: Figur eingestellt', { timeout: 20_000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('makes a weekly plan for the weakness and remembers the time', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  await section(page, 'plan')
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

test('builds the own books into the weekly plan', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  await section(page, 'plan')
  const plan = page.getByRole('region', { name: 'Dein Wochenplan' })
  await plan.getByRole('button', { name: 'Meine Literatur' }).click()
  const form = plan.getByRole('form', { name: 'Buch hinzufügen' })
  await form.getByRole('combobox', { name: 'Buch' }).selectOption('1001 Chess Exercises for Beginners')
  await form.getByRole('button', { name: 'Hinzufügen' }).click()
  await form.getByRole('combobox', { name: 'Buch' }).selectOption('Anderes Buch eintippen')
  await form.getByLabel('Titel').fill('Mein altes Endspielbuch')
  await form.getByLabel('Thema').selectOption('Endspiel')
  await form.getByRole('button', { name: 'Hinzufügen' }).click()

  const own = plan.getByRole('list', { name: 'Deine Bücher' })
  await expect(own.getByRole('listitem')).toHaveCount(2)
  const exercises = own.getByRole('listitem').filter({ hasText: '1001' })
  await exercises.getByLabel('Seiten insgesamt').fill('300')
  await exercises.getByLabel('Seiten insgesamt').blur()
  await exercises.getByLabel('Ich bin auf Seite').fill('120')
  await exercises.getByLabel('Ich bin auf Seite').blur()
  // Emptying the field does not lose the place
  await exercises.getByLabel('Ich bin auf Seite').fill('')
  await exercises.getByLabel('Ich bin auf Seite').blur()
  await expect(exercises.getByLabel('Ich bin auf Seite')).toHaveValue('120')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  const days = plan.locator('.days')
  await plan.getByRole('button', { name: 'Plan', exact: true }).click()
  await expect(days).toContainText(/Lies weiter in 1001 Chess Exercises for Beginners, ab Seite 120\.\s*Noch 180 Seiten/)
  await expect(days).toContainText('Beginne mit Mein altes Endspielbuch')
  // The weakness keeps its puzzles
  await expect(days.getByRole('link', { name: 'Hängende Figur' }).first()).toBeVisible()
  await section(page, 'books')
  await expect(page.getByRole('region', { name: 'Bücher und Kurse' })).toContainText('hast du')
  await section(page, 'plan')

  await page.reload()
  await expect(days).toContainText('ab Seite 120')
  await plan.getByRole('button', { name: 'Meine Literatur (2)' }).click()
  await exercises.getByLabel('Im Wochenplan').uncheck()
  await own.getByRole('button', { name: 'Mein altes Endspielbuch entfernen' }).click()
  await expect(own.getByRole('listitem')).toHaveCount(1)
  await plan.getByRole('button', { name: 'Plan', exact: true }).click()
  await expect(days).not.toContainText('1001 Chess')
  await expect(days).not.toContainText('Endspielbuch')
})

test('ticks units, keeps the week and measures the practice', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await section(page, 'plan')
  const plan = page.getByRole('region', { name: 'Dein Wochenplan' })
  await expect(plan.getByRole('link', { name: 'Hängende Figur' }).first()).toBeVisible()
  await plan.getByRole('checkbox', { name: 'Taktik an Tag 1 erledigt' }).check()
  await expect(plan).toContainText(/Deine Woche läuft\.\s*1 von \d+ Einheiten erledigt/)
  await expect(plan.getByLabel('Stunden pro Woche')).toHaveCount(0)

  // The first tick was 100 days ago, so the recent games came after it
  await page.evaluate((since) => {
    const practice = JSON.parse(localStorage.getItem('schachplan-practice')!)
    for (const p of Object.values(practice.skills) as { since: number }[]) p.since = since
    localStorage.setItem('schachplan-practice', JSON.stringify(practice))
  }, Date.now() - 100 * DAY)
  await page.reload()
  await expect(plan.getByRole('checkbox', { name: 'Taktik an Tag 1 erledigt' })).toBeChecked()
  await plan.getByRole('button', { name: 'Woche abschließen' }).click()
  await expect(plan.getByRole('checkbox', { name: 'Taktik an Tag 1 erledigt' })).not.toBeChecked()
  await plan.getByRole('button', { name: 'Fortschritt' }).click()
  await expect(plan.getByRole('list', { name: 'Geübte Bereiche' })).toContainText(/Figur eingestellt.*Besser geworden/s)
  await expect(plan.getByRole('list', { name: 'Letzte Wochen' }).getByRole('listitem')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('offers no openings if no game counts', async ({ page }) => {
  const older = games.map((g) => ({ ...g, createdAt: g.createdAt - 40 * DAY }))
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: older.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  const openings = page.getByRole('navigation', { name: 'Bereiche' }).getByRole('link', { name: 'Eröffnungen' })
  await expect(openings).toBeVisible()
  const analysis = page.getByRole('region', { name: 'Analyse', exact: true })
  await analysis.getByLabel('Nur Partien ab einem Datum').check()
  await analysis.getByLabel('Jahr').selectOption(String(new Date().getFullYear()))
  await analysis.getByLabel('Monat').selectOption(String(new Date().getMonth()))
  await expect(analysis).toContainText('160 ältere Partien zählen nirgends mit')
  await expect(openings).toHaveCount(0)
})

test('leaves out games before a date', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  const analysis = page.getByRole('region', { name: 'Analyse', exact: true })
  const skills = page.getByRole('region', { name: 'Stärken und Schwächen' })
  await section(page, 'skills')
  await expect(skills).toContainText('aus 160 Partien')
  await section(page, 'games')
  await analysis.getByLabel('Nur Partien ab einem Datum').check()
  const from = new Date(Date.now() - 100 * DAY)
  await analysis.getByLabel('Monat').selectOption(String(from.getMonth()))
  await analysis.getByLabel('Jahr').selectOption(String(from.getFullYear()))
  await expect(analysis).toContainText('80 ältere Partien zählen nirgends mit')
  await expect(analysis).toContainText('80 von 80 Partien analysiert')
  await section(page, 'skills')
  await expect(skills).toContainText('aus 80 Partien')
  await page.reload()
  await expect(skills).toContainText('aus 80 Partien')
  // Fewer games may be too few for a verdict, so the section says why and offers all of them
  await expect(skills).toContainText('zählen nur 80 von 160 Partien')
  await skills.getByRole('button', { name: 'Alle Partien zählen' }).click()
  await expect(skills).toContainText('aus 160 Partien')
  await section(page, 'games')
  await expect(analysis.getByLabel('Nur Partien ab einem Datum')).not.toBeChecked()
})

test('gets new games by itself', async ({ page }) => {
  let list = games.slice(1)
  const asked: string[] = []
  await page.route('https://lichess.org/**', (route) => {
    asked.push(route.request().url())
    return route.fulfill({ body: list.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } })
  })
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  const list1 = page.getByRole('heading', { name: '159 Partien' })
  await expect(list1).toBeVisible()
  // Shown as soon as everything is stored
  await expect(card.getByRole('status')).toContainText('159 neue Partien')
  list = [games[0]]
  // Not again right after the import
  await page.reload()
  await expect(list1).toBeVisible()
  expect(asked).toHaveLength(1)

  const hoursAgo = () => page.evaluate(() => localStorage.setItem('schachplan-fetched-lichess', '0'))
  await hoursAgo()
  await page.reload()
  await expect(page.getByText('1 neue Partie von Lichess.')).toBeVisible()
  await expect(page.getByRole('heading', { name: '160 Partien' })).toBeVisible()
  expect(new URL(asked[1]).searchParams.get('since')).not.toBeNull()
  expect(new URL(asked[2]).searchParams.get('perfType')).toBe('correspondence')

  await page.locator('summary', { hasText: 'Partien holen' }).click()
  await page.getByLabel(/beim Öffnen der Seite selbst holen/).uncheck()
  await hoursAgo()
  await page.reload()
  await expect(page.getByRole('heading', { name: '160 Partien' })).toBeVisible()
  expect(asked).toHaveLength(3)
})

test('makes up for correspondence games that could not be loaded', async ({ page }) => {
  const DAY = 86_400_000
  const now = Date.now()
  const at = (id: string, started: number, ended: number, speed: string) => ({ ...games[0], id, createdAt: now - started * DAY, lastMoveAt: now - ended * DAY, speed })
  const first = at('firstone', 10, 10, 'blitz')
  const slow = at('slowgame', 40, 6, 'correspondence')
  const newest = at('newestxx', 1, 1, 'blitz')
  let quick = [first]
  let status = 429
  await page.route('https://lichess.org/**', (route) => {
    const headers = { 'access-control-allow-origin': '*' }
    if (!new URL(route.request().url()).searchParams.has('perfType')) return route.fulfill({ body: quick.map((g) => JSON.stringify(g)).join('\n'), headers })
    return route.fulfill({ status, body: status === 200 ? JSON.stringify(slow) : '', headers })
  })
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await expect(card.getByRole('status')).toContainText('1 neue Partie')

  const again = async () => {
    await page.evaluate(() => localStorage.setItem('schachplan-fetched-lichess', '0'))
    await page.reload()
  }
  quick = [newest]
  await again()
  await expect(page.getByRole('heading', { name: '2 Partien' })).toBeVisible()
  // The newest game is younger than the end of the slow one, which is still found
  status = 200
  await again()
  await expect(page.getByRole('heading', { name: '3 Partien' })).toBeVisible()
})

test('shows over-the-board and online games side by side', async ({ page }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await section(page, 'skills')
  const skills = page.getByRole('region', { name: 'Stärken und Schwächen' })
  await expect(skills).toContainText('aus 160 Partien')
  // Online games only
  await expect(skills.locator('.sides')).toHaveCount(0)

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
  await expect(skills.locator('.sides thead')).toContainText(/Am Brett\s*60 Partien\s*Online\s*100 Partien/)
  await expect(skills.locator('.sides tbody')).toContainText('Mittelspiel')
  await skills.getByRole('button', { name: 'Nur am Brett' }).click()
  await expect(skills).toContainText('aus 60 Partien')
  await skills.getByRole('button', { name: 'Nur online' }).click()
  await expect(skills).toContainText('aus 100 Partien')
  await skills.getByRole('button', { name: 'Alles zusammen' }).click()
  await expect(skills).toContainText('aus 160 Partien')

  await section(page, 'style')
  const style = page.getByRole('region', { name: 'Dein Spielertyp' })
  await expect(style.getByRole('heading', { name: 'Deine derzeitigen Eröffnungen' })).toBeVisible()
  await expect(style.locator('tbody tr')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('opens each section from the menu, by link and with the back button', async ({ page, isMobile }) => {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: games.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Bereiche' })
  await expect(page.getByRole('heading', { name: 'Partien holen' })).toBeVisible()
  await expect(nav).toHaveCount(0)
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await expect(nav.getByRole('link')).toHaveCount(8)
  // The message of the import can still be read, and the way on is offered
  await expect(card.getByRole('status')).toContainText('160 neue Partien')
  await page.getByRole('link', { name: 'Stärken und Schwächen ansehen' }).click()
  await expect(page.getByRole('heading', { name: 'Stärken und Schwächen', exact: true })).toBeVisible()
  await expect(card).toBeHidden()

  for (const [name, heading] of [['Wochenplan', 'Dein Wochenplan'], ['Spielertyp', 'Dein Spielertyp'], ['Eröffnungen', 'Deine derzeitigen Eröffnungen'], ['Nächstes Level', 'Dein nächstes Level'], ['Bücher und Kurse', 'Bücher und Kurse']]) {
    const link = nav.getByRole('link', { name })
    await link.click()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeInViewport()
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(link).toBeInViewport()
  }
  await expect(page.getByRole('region', { name: 'Dein Wochenplan' })).toBeHidden()
  await page.goBack()
  await expect(page.getByRole('region', { name: 'Dein nächstes Level' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Dein nächstes Level' })).toBeVisible()
  await page.getByRole('link', { name: 'Alternativen und Sprachen' }).first().click()
  await expect(page.getByRole('region', { name: 'Bücher und Kurse' })).toBeVisible()

  const box = (await nav.boundingBox())!
  if (isMobile) expect(box.height).toBeLessThan(80)
  else expect(box.width).toBeLessThan(280)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  // A later visit starts with the result
  await page.goto('about:blank')
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Stärken und Schwächen' })).toBeVisible()
})

test('shows the next level without any weakness, and books for the rating that is typed in', async ({ page }) => {
  // Everybody hangs something now and then, this player as often as others
  const usual = games.map((g, i) => ({ ...g, analysis: MOVES.split(' ').map((_, ply) => (i % 14 === 0 && ply === 4 ? { eval: -900 } : i % 14 === 0 && ply === 5 ? { eval: 0, best: 'f6g4' } : { eval: 0 })) }))
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: usual.map((g) => JSON.stringify(g)).join('\n'), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  await section(page, 'level')
  const level = page.getByRole('region', { name: 'Dein nächstes Level' })
  await expect(level).toContainText('Von etwa 1550 auf 1650')
  await expect(level).toContainText('Größter Hebel')
  await expect(level).toContainText(/So übst du es: \S/)

  await section(page, 'books')
  const books = page.getByRole('region', { name: 'Bücher und Kurse' })
  await expect(books).toContainText('grob geschätzt aus deinen Online-Wertungen')
  // The estimate is about 1550, too early for opening theory
  await section(page, 'plan')
  const zugkraft = page.getByRole('region', { name: 'Dein Wochenplan' }).getByRole('link', { name: 'Zugkraft' })
  await expect(page.getByRole('region', { name: 'Dein Wochenplan' })).toContainText('Entwickle zuerst alle Leichtfiguren')
  await expect(zugkraft).toHaveCount(0)
  await section(page, 'books')
  await books.getByLabel('Deine heutige DWZ oder Elo').fill('1778')
  await books.getByLabel('Deine heutige DWZ oder Elo').blur()
  await section(page, 'level')
  await expect(level).toContainText('Von etwa 1800 auf 1900')
  await section(page, 'plan')
  await expect(zugkraft.first()).toHaveAttribute('href', 'https://sadtheory.github.io/zugkraft/')
  await section(page, 'books')
  await expect(books).toContainText('1001 Chess Exercises for Club Players')
  await expect(books).toContainText('entspricht deine heutige dort etwa 1590')
  await expect(books).toContainText('Alternative auf Deutsch')
  await expect(books).toContainText('100 Endspiele, die Sie kennen müssen')
  await expect(books).not.toContainText('Stufe 3')
  await expect(books).not.toContainText('Lichess Practice')
})

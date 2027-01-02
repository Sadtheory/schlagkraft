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

test('reads a PGN file although a ChessBase database is incomplete', async ({ page }) => {
  const part = { name: 'Partien.cbh', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Turnierpartien' })
  const input = card.locator('input[type=file]')
  // Chosen together: the games are there, and the page says what is missing
  await input.setInputFiles([part, FILE])
  await expect(card.getByRole('status')).toContainText('Es fehlt noch: Partien.cbg')
  await expect(card.getByRole('checkbox', { name: /Muster, Anna/ })).toBeChecked()
  await card.getByRole('button', { name: 'Abbrechen' }).click()
  // Chosen afterwards: nobody waits for the database any more
  await input.setInputFiles(part)
  await expect(card.getByRole('status')).toContainText('Es fehlt noch')
  await input.setInputFiles(FILE)
  await expect(card.getByRole('status')).toHaveCount(0)
  await card.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(card.getByRole('status')).toHaveText('2 neue Partien · 1 ohne dich')
})

test('keeps an analysis that another tab has stored', async ({ page, context }) => {
  const take = async (tab: typeof page) => {
    const card = tab.getByRole('region', { name: 'Turnierpartien' })
    if (!(await card.isVisible())) await tab.getByRole('heading', { name: 'Partien holen' }).click()
    await card.locator('input[type=file]').setInputFiles(FILE)
    await card.getByRole('button', { name: 'Übernehmen' }).click()
  }
  const evals = (change: boolean) =>
    page.evaluate((change) => new Promise<number>((resolve, reject) => {
      const request = indexedDB.open('schachplan')
      request.onsuccess = () => {
        const tx = request.result.transaction('games', 'readwrite')
        const store = tx.objectStore('games')
        let count = 0
        store.getAll().onsuccess = (event) => {
          for (const game of (event.target as IDBRequest<{ moves: string[]; evals?: unknown[] }[]>).result) {
            if (game.evals) count++
            if (change) store.put({ ...game, evals: game.moves.map(() => ({ cp: 0 })), best: {}, depth: 2 })
          }
        }
        tx.oncomplete = () => { request.result.close(); resolve(count) }
        tx.onerror = () => reject(tx.error)
      }
    }), change)
  await page.goto('/')
  await take(page)
  await expect(page.getByRole('region', { name: 'Turnierpartien' }).getByRole('status')).toContainText('2 neue Partien')
  const old = await context.newPage()
  await old.goto('/')
  await expect(old.getByRole('heading', { name: '2 Partien' })).toBeVisible()
  // The first tab analyses, the other one does not know about it and imports again
  await evals(true)
  await expect(old.getByRole('navigation').locator('a[href="#skills"]')).toHaveCount(0)
  await take(old)
  // It takes over what it finds
  await expect(old.getByRole('navigation').locator('a[href="#skills"]')).toBeVisible()
  expect(await evals(false)).toBe(2)
})

test('offers no example while games are being loaded', async ({ page }) => {
  let answer = () => {}
  const waiting = new Promise<void>((resolve) => (answer = resolve))
  await page.route('https://lichess.org/**', async (route) => {
    await waiting
    await route.fulfill({ body: '', headers: { 'access-control-allow-origin': '*' } })
  })
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  const example = page.getByRole('button', { name: /^Beispiel ansehen/ })
  await expect(example).toBeEnabled()
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await expect(example).toBeDisabled()
  answer()
  await expect(example).toBeEnabled()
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

test('imports tournament games from a Lichess study', async ({ page }) => {
  let asked = ''
  let status = 403
  const chapter = (n: number, result: string) => pgn('Muster, Anna', `Ben ${n}`, `${year - 1}.12.0${n}`, result).replace('\n\n', `\n[ChapterURL "https://lichess.org/study/AbCd1234/chapter${n}"]\n\n`)
  await page.route('https://lichess.org/api/study/**', (route) => {
    asked = route.request().url()
    return route.fulfill({ status, body: chapter(1, '1-0') + chapter(2, '0-1') + chapter(3, '*'), headers: { 'access-control-allow-origin': '*' } })
  })
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Turnierpartien' })
  const link = card.getByLabel('Oder Link zu deiner Lichess-Studie')
  const load = card.getByRole('button', { name: 'Studie laden' })
  await link.fill('https://lichess.org/abcdefgh')
  await load.click()
  await expect(card.getByRole('status')).toContainText('Das ist kein Link zu einer Studie')

  await link.fill('https://lichess.org/study/AbCd1234/EfGh5678')
  await load.click()
  await expect(card.getByRole('status')).toContainText('nicht öffentlich')
  await expect(card.getByRole('button', { name: 'Bei Lichess anmelden' })).toBeVisible()

  status = 200
  await load.click()
  await expect(card.getByRole('checkbox', { name: /Muster, Anna/ })).toBeChecked()
  expect(asked).toContain('/api/study/AbCd1234.pgn')
  await card.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(card.getByRole('status')).toContainText('2 neue Partien · 1 ohne Ergebnis. Lade die Studie noch einmal')
  await expect(page.locator('tbody tr')).toHaveCount(2)
  // The link stays for the next tournament
  await page.reload()
  await page.getByRole('heading', { name: 'Partien holen' }).click()
  await expect(link).toHaveValue('https://lichess.org/study/AbCd1234/EfGh5678')
})

test('asks for colour, result and month where a study does not tell them', async ({ page }) => {
  const made = `${year - 1}.11.20`
  const chapter = (n: number) => `[Event "Club: Kapitel ${n}"]\n[Date "${made}"]\n[Result "*"]\n[ChapterName "Kapitel ${n}"]\n[ChapterURL "https://lichess.org/study/AbCd1234/chapter${n}"]\n[UTCDate "${made}"]\n\n${MOVES} *\n\n`
  await page.route('https://lichess.org/api/study/**', (route) => route.fulfill({ body: chapter(1) + chapter(2) + chapter(3), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Turnierpartien' })
  const load = async () => {
    await card.getByLabel('Oder Link zu deiner Lichess-Studie').fill('https://lichess.org/study/AbCd1234')
    await card.getByRole('button', { name: 'Studie laden' }).click()
  }
  await load()
  const take = card.getByRole('button', { name: 'Übernehmen' })
  await expect(take).toBeDisabled()
  await expect(card.getByLabel('Kapitel 1: Jahr')).toHaveCount(0)
  // A date for all is forgotten with the rest
  for (const n of [1, 2]) await card.getByLabel(`Kapitel ${n}: Deine Farbe`).selectOption('Schwarz')
  await card.getByLabel('Alle: Jahr').fill(String(year - 3))
  await card.getByLabel('Alle: Jahr').blur()
  await card.getByRole('button', { name: 'Abbrechen' }).click()
  await load()
  await expect(card.getByLabel('Alle: Jahr')).toHaveValue('')
  await card.getByRole('button', { name: 'Abbrechen' }).click()
  // A backup fills in what was not answered here
  const settings = { 'study-answers': Object.fromEntries([1, 2].map((n) => [`https://lichess.org/study/AbCd1234/chapter${n}`, { me: 'white', result: '1-0' }])) }
  const buffer = Buffer.from(JSON.stringify({ app: 'schlagkraft', version: 1, games: [], progress: [], settings }))
  await page.getByRole('region', { name: 'Sicherung' }).locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer })
  await expect(page.getByRole('region', { name: 'Sicherung' }).getByRole('status')).toBeVisible()
  await load()
  await expect(card.getByLabel('Kapitel 1: Deine Farbe')).toHaveValue('black')
  await expect(card.getByLabel('Kapitel 1: Ergebnis')).toHaveValue('1-0')
  await card.getByLabel('Kapitel 1: Deine Farbe').selectOption('Schwarz')
  await card.getByLabel('Kapitel 1: Ergebnis').selectOption('0-1')
  await card.getByLabel('Kapitel 1: Monat').selectOption('März')
  await card.getByLabel('Kapitel 1: Jahr').fill(String(year - 1))
  await card.getByLabel('Kapitel 2: Deine Farbe').selectOption('Weiß')
  await card.getByLabel('Kapitel 2: Ergebnis').selectOption('1/2-1/2')
  await card.getByLabel('Kapitel 2: Monat').selectOption('Mai')
  await card.getByLabel('Kapitel 3: Deine Farbe').selectOption('Überspringen')
  await expect(card.getByLabel('Kapitel 3: Ergebnis')).toHaveCount(0)
  await card.getByLabel('Alle: Jahr').fill(String(year - 2))
  await take.click()
  await expect(card.getByRole('status')).toHaveText('2 neue Partien · 1 übersprungen')
  await expect(page.locator('tbody tr').first()).toContainText(`15.3.${year - 1}`)
  await expect(page.locator('tbody tr').last()).toContainText(`15.5.${year - 2}`)

  // Another time the answers are still there
  await page.reload()
  await page.getByRole('heading', { name: 'Partien holen' }).click()
  await load()
  await expect(card.getByLabel('Kapitel 1: Deine Farbe')).toHaveValue('black')
  await expect(card.getByLabel('Kapitel 3: Deine Farbe')).toHaveValue('skip')
  await expect(card.getByLabel('Kapitel 2: Jahr')).toHaveValue(String(year - 2))
  await expect(card.getByLabel('Kapitel 2: Monat')).toHaveValue('5')
  await card.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(card.getByRole('status')).toContainText('2 schon vorhanden')
})

for (const allowed of [true, false]) {
  test(`${allowed ? 'loads a private study after a login' : 'loads nothing if the access is refused'} on Lichess`, async ({ page }) => {
    const calls: string[] = []
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Authorization', 'access-control-allow-methods': 'GET, POST, DELETE' }
    await page.route('https://lichess.org/**', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (url.pathname === '/oauth') {
        const query = url.searchParams
        calls.push(`ask ${query.get('scope')} ${query.get('code_challenge_method')}`)
        const answer = new URLSearchParams({ state: query.get('state')!, ...(allowed ? { code: 'secret' } : { error: 'access_denied' }) })
        return route.fulfill({ contentType: 'text/html', body: `<script>location.href = ${JSON.stringify(`${query.get('redirect_uri')}?${answer}`)}</script>` })
      }
      const permitted = request.headers().authorization === 'Bearer token1'
      if (url.pathname === '/api/token') {
        if (request.method() === 'DELETE') calls.push(`give back ${permitted}`)
        else calls.push(`token ${new URLSearchParams(request.postData()!).get('code')}`)
        return route.fulfill({ json: { access_token: 'token1' }, headers: cors })
      }
      calls.push(`study ${permitted}`)
      return route.fulfill({ status: permitted ? 200 : 403, body: pgn('Muster, Anna', 'Ben', `${year - 1}.12.01`, '1-0'), headers: cors })
    })
    await page.goto('/')
    const card = page.getByRole('region', { name: 'Turnierpartien' })
    await card.getByLabel('Oder Link zu deiner Lichess-Studie').fill('https://lichess.org/study/AbCd1234')
    await card.getByRole('button', { name: 'Studie laden' }).click()
    await card.getByRole('button', { name: 'Bei Lichess anmelden' }).click()
    if (allowed) {
      await card.getByRole('checkbox', { name: /Muster, Anna/ }).check()
      await card.getByRole('button', { name: 'Übernehmen' }).click()
      await expect(card.getByRole('status')).toHaveText('1 neue Partie')
      expect(calls).toEqual(['study false', 'ask study:read S256', 'token secret', 'study true', 'give back true'])
    } else {
      await expect(card.getByRole('status')).toContainText('Du hast den Zugriff nicht erlaubt')
      expect(calls).toEqual(['study false', 'ask study:read S256'])
    }
    // Nothing of the login stays in the address or in the browser
    expect(new URL(page.url()).search).toBe('')
    expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toMatch(/token1|secret|verifier/)
  })
}

test('ignores a login nobody asked for', async ({ page }) => {
  let asked = false
  await page.route('https://lichess.org/**', (route) => {
    asked = true
    return route.abort()
  })
  await page.goto('/?code=foreign&state=foreign')
  await expect(page.getByRole('region', { name: 'Turnierpartien' }).getByRole('status')).toContainText('nicht mehr gültig')
  expect(asked).toBe(false)
  expect(new URL(page.url()).search).toBe('')
})

test('links a chapter only to the chess sites', async ({ page }) => {
  const chapter = (title: string, url: string) => `[Event "${title}"]\n[Date "????.??.??"]\n[Result "*"]\n[ChapterName "${title}"]\n[ChapterURL "${url}"]\n\n${MOVES} *\n\n`
  const text = chapter('Real', 'https://lichess.org/study/AbCd1234/chapter1') + chapter('Fake', 'https://lichess.org.example.com/study/AbCd1234/chapter2') + chapter('Script', 'javascript:alert(1)')
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Turnierpartien' })
  await card.locator('input[type=file]').setInputFiles({ name: 'a.pgn', mimeType: 'text/plain', buffer: Buffer.from(text) })
  const questions = card.getByRole('group', { name: 'Was fehlt in der Studie?' })
  for (const title of ['Real', 'Fake', 'Script']) await expect(questions.getByText(title, { exact: true })).toBeVisible()
  await expect(questions.getByRole('link')).toHaveText(['Real'])
})

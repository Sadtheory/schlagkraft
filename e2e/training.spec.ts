import { expect, test, type Page } from '@playwright/test'
import { section } from './sections'

/** White leaves the queen en prise on move 3, Black does the same in the second game */
const WHITE = 'e4 e5 Qg4 Nf6 Nc3 a6 Qd1 Nc6 Nf3 d6 Be2 Be7'.split(' ')
const game = {
  id: 'game0001', variant: 'standard', speed: 'classical', status: 'resign', winner: 'white', moves: WHITE.join(' '), createdAt: Date.now() - 86_400_000,
  players: { white: { user: { id: 'tester', name: 'Tester' }, rating: 1500 }, black: { user: { id: 'other', name: 'Other' }, rating: 1500 } },
  analysis: WHITE.map((_, ply) => (ply === 4 ? { eval: -900 } : ply === 5 ? { eval: 0, best: 'f6g4' } : { eval: 0 })),
}

async function open(page: Page) {
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: JSON.stringify(game), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()
  await section(page, 'training')
  const training = page.getByRole('region', { name: 'Deine Fehler als Aufgaben' })
  await training.getByRole('button', { name: '1 Aufgabe starten' }).click()
  const board = training.getByRole('application')
  await expect(board).toBeVisible({ timeout: 20_000 })
  const at = async (square: string) => {
    const box = (await board.boundingBox())!
    return { x: box.x + ((square.charCodeAt(0) - 96.5) * box.width) / 8, y: box.y + ((8.5 - Number(square[1])) * box.height) / 8 }
  }
  const click = async (square: string) => {
    const { x, y } = await at(square)
    await page.mouse.click(x, y)
  }
  return { training, board, at, click }
}

test('checks a wrong and a right move on the board with the real engine', async ({ page }) => {
  const { training, board, at, click } = await open(page)
  await expect(training).toContainText('Du bist mit Weiß am Zug')
  await board.scrollIntoViewIfNeeded()

  await click('b1')
  await click('c3')
  await expect(training).toContainText('Sc3 ist nicht gut genug.', { timeout: 20_000 })
  await expect(training).toContainText('Das hast du auch in der Partie gespielt. Der Gegner antwortet mit Sxg4.')

  // The second move is dragged
  const [from, to] = [await at('g4'), await at('f3')]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2)
  await page.mouse.move(to.x, to.y)
  await page.mouse.up()
  await expect(training).toContainText('Richtig! Df3', { timeout: 20_000 })
  await expect(training).toContainText('Figur eingestellt')
  await expect(training.getByRole('link', { name: 'Zur Partie' })).toHaveAttribute('href', /game0001#4$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  await training.getByRole('button', { name: 'Zum Ergebnis' }).click()
  await expect(training).toContainText('0 von 1 beim ersten Versuch gelöst.')

  // The first try was wrong, so it is not due before tomorrow
  await page.reload()
  await expect(training).toContainText('Für heute ist alles geübt.')
  // The page stays open overnight
  await page.clock.setFixedTime(Date.now() + 86_400_000)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(training).toContainText('1 Wiederholung fällig')
})

test('can be played with the keyboard', async ({ page }) => {
  const { training, board } = await open(page)
  await board.focus()
  // The first key puts the marker on e4
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await expect(training.locator('[aria-live=polite]').first()).toHaveText('g4, Dame weiß, gewählt')
  for (const key of ['ArrowLeft', 'ArrowDown', 'Enter']) await page.keyboard.press(key)
  await expect(training).toContainText('Richtig! Df3', { timeout: 20_000 })
})

test('the weekly plan starts a round about the most frequent mistake', async ({ page }) => {
  // After move 15 the middlegame begins, there White gives a knight for a pawn
  const moves = [...'e4 e5 Nf3 Nc6 Nc3 Nf6'.split(' '), ...Array(6).fill(['Rg1', 'Rg8', 'Rh1', 'Rh8']).flat(), 'Nxe5', 'Nxe5', 'd4', 'Nc6']
  const long = { ...game, moves: moves.join(' '), analysis: moves.map((_, ply) => (ply < 30 ? { eval: 0 } : ply === 30 ? { eval: -300, best: 'f1b5' } : { eval: -300 })) }
  await page.route('https://lichess.org/**', (route) => route.fulfill({ body: JSON.stringify(long), headers: { 'access-control-allow-origin': '*' } }))
  await page.goto('/')
  const card = page.getByRole('form', { name: 'Lichess' })
  await card.getByLabel('Benutzername').fill('Tester')
  await card.getByRole('button', { name: 'Partien laden' }).click()

  await section(page, 'plan')
  const plan = page.getByRole('region', { name: 'Dein Wochenplan' })
  await expect(plan).toContainText('Dein häufigster Fehler im Mittelspiel ist „Antwort des Gegners übersehen“ (1 Fall)')
  await expect(plan).toContainText('Auch dazu übst du Stellungen aus deinen Partien.')
  // A short week has no room for it, so the text does not promise it
  const hours = plan.getByLabel('Stunden pro Woche')
  await hours.fill('1')
  await hours.blur()
  await expect(plan).toContainText('Dafür reicht die Zeit in dieser Woche nicht.')
  await expect(plan).not.toContainText('Auch dazu übst du')
  await expect(plan).toContainText(/Für eine lange Partie reicht die Zeit nicht\. Ab [\d,]+ Stunden pro Woche an 4 Tagen kommt eine dazu\./)
  await hours.fill('4')
  await hours.blur()
  await plan.getByRole('button', { name: 'Runde starten' }).first().click()
  const training = page.getByRole('region', { name: 'Deine Fehler als Aufgaben' })
  await expect(training).toContainText('Thema: Antwort des Gegners übersehen', { timeout: 20_000 })
  await expect(training.getByRole('application')).toBeInViewport()
})

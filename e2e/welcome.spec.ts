import { expect, test, type Page } from '@playwright/test'
import { section } from './sections'

/** Texts with less than 4.5:1 contrast to what is behind them */
const weakTexts = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const rgba = (colour: string) => {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = colour
      canvas.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }
    const light = (c: number[]) => {
      const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const over = (top: number[], below: number[]) => below.slice(0, 3).map((v, i) => top[i] * top[3] + v * (1 - top[3]))
    const found = new Set<string>()
    for (const e of document.querySelectorAll<HTMLElement>('body *')) {
      const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join('')
      if (!text || !e.checkVisibility() || e.closest('svg, :disabled, option')) continue
      const layers: number[][] = []
      for (let p: HTMLElement | null = e; p; p = p.parentElement) {
        const c = rgba(getComputedStyle(p).backgroundColor)
        if (c[3] > 0) layers.push(c)
        if (c[3] === 1) break
      }
      const ground = layers.reverse().reduce((below, top) => over(top, below), rgba(getComputedStyle(document.documentElement).backgroundColor))
      const [a, b] = [light(over(rgba(getComputedStyle(e).color), ground)), light(ground)].sort((x, y) => y - x)
      const contrast = (a + 0.05) / (b + 0.05)
      if (contrast < 4.45) found.add(`${contrast.toFixed(1)} ${e.className} ${text.slice(0, 30)}`)
    }
    return [...found]
  })

test('shows the example without storing anything', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Beispiel ansehen/ }).click()
  const note = page.getByRole('note')
  await expect(note).toContainText('Das ist ein Beispiel')
  const skills = page.getByRole('region', { name: 'Stärken und Schwächen' })
  await expect(skills).toContainText('aus 240 Partien')
  await expect(skills.locator('.group').first()).toContainText('Schwächen')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  await section(page, 'plan')
  await page.getByRole('checkbox', { name: /an Tag 1 erledigt/ }).first().check()
  await expect(page.getByRole('region', { name: 'Dein Wochenplan' })).toContainText('Deine Woche läuft')
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: 'Get my own games' }).click()

  await expect(page.getByRole('heading', { name: 'Find out which mistakes cost you points' })).toBeVisible()
  await expect(note).toHaveCount(0)
  // Only the language was worth keeping
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['schachplan-language'])
  const stored = await page.evaluate(() => new Promise<number>((resolve) => {
    const request = indexedDB.open('schachplan')
    request.onsuccess = () => {
      const count = request.result.transaction(['games', 'results']).objectStore('results').count()
      count.onsuccess = () => resolve(count.result)
    }
  }))
  expect(stored).toBe(0)
})

test('keeps the boards of a row if the same one is closed elsewhere', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Beispiel ansehen/ }).click()
  const skills = page.getByRole('region', { name: 'Stärken und Schwächen' })
  const top = skills.locator('ul.skills > li > details').filter({ has: page.locator('ul.examples') }).first()
  const name = (await top.locator('summary strong').first().textContent())!
  await skills.locator('details.more > summary').first().click()
  const same = skills.locator('details.more').first().locator('li > details').filter({ has: page.locator('summary strong', { hasText: new RegExp(`^${name}$`) }) }).first()
  const boardsIn = (row: typeof top) => row.locator('ul.examples li > :not(div:last-child)')
  const boards = boardsIn(top)
  await top.locator('summary').first().click()
  await expect(boards.first()).toBeVisible()
  const shown = await boards.count()
  await same.locator('summary').first().click()
  await expect(boardsIn(same).first()).toBeVisible()
  await same.locator('summary').first().click()
  await expect(boardsIn(same)).toHaveCount(0)
  await expect(boards).toHaveCount(shown)
})

test('leads new visitors to the right field', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Lichess oder Chess.com/ }).click()
  const field = page.getByRole('form', { name: 'Lichess' }).getByLabel('Benutzername')
  await expect(field).toBeFocused()
  await expect(field).toBeInViewport()
})

test('keeps the chosen colours, and every text can be read in all of them', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveCSS('background-color', 'rgb(24, 36, 42)')
  const choose = (name: string) => page.getByRole('group', { name: 'Farbwelt' }).getByRole('button', { name }).click()
  for (const name of ['Nebel', 'Nachtblau', 'Petrol']) {
    await choose(name)
    await expect.poll(() => weakTexts(page), { message: name }).toEqual([])
  }
  await page.getByRole('button', { name: /^Beispiel ansehen/ }).click()
  for (const id of ['skills', 'style', 'level', 'plan', 'training', 'books', 'games']) {
    await section(page, id)
    await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('main details').forEach((d) => d.checkVisibility() && (d.open = true)))
    for (const name of ['Nebel', 'Nachtblau', 'Petrol']) {
      await choose(name)
      await expect.poll(() => weakTexts(page), { message: `${id}, ${name}` }).toEqual([])
    }
  }

  await choose('Nebel')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#cdd8d6')
  // The small script in the head sets them before the page is loaded
  await page.route('**/src/main.ts', (route) => route.abort())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(html).toHaveAttribute('data-theme', 'mist')
})

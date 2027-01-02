<script lang="ts">
  import { afterRaise, beforeRaise } from '../analysis/reference'
  import { leversOf, STEP, type Lever } from '../plan/level'
  import { materialFor } from '../plan/material'
  import { focusesOf } from '../plan/plan'
  import { clock } from '../state/clock.svelte'
  import { language, locale, t } from '../state/i18n.svelte'
  import { profile } from '../state/profile.svelte'
  import { HABITS, PRINCIPLES, THEMES } from './advice'
  import Zugkraft from './Zugkraft.svelte'
  import { needsTheory } from '../plan/theory'
  import { abilityName, topicName } from './names'
  import { puzzlesAbout, topicOf } from '../training/topics'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { view } from '../state/view.svelte'
  import { countsOf } from '../training/puzzles'

  const result = $derived(profile.current)
  const levers = $derived(leversOf(result))
  const board = $derived(result?.board?.rating ?? null)
  const rounded = (n: number) => (Math.round(n / 50) * 50).toLocaleString('en', { useGrouping: false })
  const theory = $derived(needsTheory(result?.board))
  const goal = $derived(board === null ? '' : rounded(afterRaise(beforeRaise(board) + STEP)))
  const topics = $derived([...new Set(levers.map((l) => l.topic))])
  const books = $derived(board === null ? [] : materialFor(board, language.current, topics))

  // One decimal is enough, but two equal numbers would look like no difference
  const amount = (n: number, digits: number) => n.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })
  function gap({ own, next }: Lever, short = false): string {
    if (own <= next) return t(`Du machst hier etwa ${amount(own, 1)} Fehler in 10 Partien. Damit bist du hier schon besser als Spieler mit ${goal}, aber hier passieren dir die meisten.`, `You make about ${amount(own, 1)} mistakes here in 10 games. You are already better at this than players with ${goal}, but this is where most of yours happen.`)
    const digits = own.toFixed(1) === next.toFixed(1) ? 2 : 1
    if (short) return t(`etwa ${amount(own, digits)} Fehler in 10 Partien, Spieler mit ${goal} etwa ${amount(next, digits)}.`, `about ${amount(own, digits)} mistakes in 10 games, players with ${goal} about ${amount(next, digits)}.`)
    return t(`Du machst hier etwa ${amount(own, digits)} Fehler in 10 Partien, Spieler mit ${goal} etwa ${amount(next, digits)}.`, `You make about ${amount(own, digits)} mistakes here in 10 games, players with ${goal} about ${amount(next, digits)}.`)
  }

  function advice({ skill }: Lever): string {
    if (HABITS[skill]) return HABITS[skill]()
    if (skill === 'opening' && !theory) return PRINCIPLES()
    if (skill === 'opening') return t('Lerne zu deinen zwei häufigsten Eröffnungen den Plan nach den ersten zehn Zügen und wiederhole die Züge in Zugkraft.', 'For your two most frequent openings learn the plan after the first ten moves and repeat the moves in Zugkraft.')
    if (skill === 'endgame') return t('Lerne jede Woche eine Grundstellung und spiele sie gegen den Computer aus, bis sie sitzt.', 'Learn one basic position every week and play it against the computer until you know it.')
    return t('Prüfe vor jedem Zug drei Dinge: Schachs, Schlagzüge und Drohungen, erst für den Gegner, dann für dich.', 'Before each move check three things: checks, captures and threats, first for the opponent, then for you.')
  }
  const steps = $derived(
    levers.map((l) => {
      const list = puzzlesAbout(puzzles.all, topicOf(l.skill))
      const { fresh, due } = countsOf(list, training.progress, clock.today)
      const theme = focusesOf([{ ...result!.skills.find((s) => s.skill === l.skill)!, verdict: 'weakness' }], result!.rating ?? 1500)[0]?.theme
      return { ...l, list, open: fresh + due, theme }
    }),
  )
  /** One card for each topic, so that no advice and no book comes twice */
  const cards = $derived(
    topics.map((topic) => {
      const parts = steps.filter((l) => l.topic === topic)
      const names = parts.map((l) => abilityName(l.skill)).join(t(' und ', ' and '))
      return {
        topic, parts,
        title: topic === 'tactics' ? `${t('Taktik im Mittelspiel', 'Tactics in the middlegame')}: ${names}` : names,
        advice: [...new Set(parts.map(advice))],
        themes: [...new Set(parts.flatMap((l) => l.theme ?? []))],
        book: books.find((b) => b.topic === topic)?.best,
      }
    }),
  )
  function practise({ skill, list }: (typeof steps)[number]) {
    void training.start(list, topicOf(skill))
    view.go('training')
  }
</script>

<section aria-labelledby="level">
  <h2 id="level">{t('Dein nächstes Level', 'Your next level')}</h2>
  {#if !levers.length || board === null}
    <p class="note">{levers.length || !result?.games ? t('Sobald Partien analysiert sind, siehst du hier, was dir zum nächsten Level fehlt.', 'As soon as games are analysed, this shows what you lack for the next level.') : t('In deinen Partien steht noch kein Fehler, an dem sich das ablesen lässt. Hol mehr Partien dazu.', 'Your games contain no mistake yet that could show this. Add more games.')}</p>
  {:else}
    <p>
      {t(
        `Von etwa ${rounded(board)} auf ${goal}: Hier holst du am meisten heraus. Das gilt auch, wenn du für deine Wertung keine Schwäche hast.`,
        `From about ${rounded(board)} to ${goal}: this is where you gain the most. It holds even if you have no weakness for your rating.`,
      )}
    </p>
    <ol>
      {#each cards as c, i (c.topic)}
        <li class="card">
          <h3>{i ? '' : t('Größter Hebel: ', 'Largest gain: ')}{c.title}</h3>
          {#each c.parts as l (l.skill)}<p>{#if c.parts.length > 1}<strong>{abilityName(l.skill)}:</strong>{' '}{/if}{gap(l, c.parts.length > 1)}</p>{/each}
          {#each c.advice as text, n (text)}<p>{#if !n}<strong>{t('So übst du es:', 'How to practise it:')}</strong>{' '}{/if}{text}</p>{/each}
          {#if c.book}<p><strong>{t('Dazu passt:', 'Suitable for it:')}</strong> {c.book.title}, {c.book.author}. <a href="#books">{t('Alternativen und Sprachen', 'Alternatives and languages')}</a></p>{/if}
          {#if c.themes.length || c.parts.some((l) => l.open) || (c.topic === 'openings' && theory)}
            <div class="row">
              {#each c.parts.filter((l) => l.open) as l (l.skill)}<button type="button" aria-label={t(`Eigene Fehler üben: ${topicName(topicOf(l.skill))}`, `Practise own mistakes: ${topicName(topicOf(l.skill))}`)} onclick={() => practise(l)}>{t('Eigene Fehler üben', 'Practise own mistakes')}{c.parts.length > 1 ? `: ${topicName(topicOf(l.skill))}` : ''}</button>{/each}
              {#each c.themes as theme (theme)}<a class="button" href="https://lichess.org/training/{theme}" target="_blank" rel="noreferrer">Lichess: {THEMES[theme]()}</a>{/each}
              {#if c.topic === 'openings' && theory}<Zugkraft button text={t('Eröffnungszüge üben: Zugkraft', 'Practise opening moves: Zugkraft')} />{/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    <p class="note">{t(`Verglichen wird mit den Fehlerraten von Spielern, die auf Lichess ${STEP} Punkte stärker sind. Am Brett ist der Abstand seit der DWZ-Anhebung 2026 kleiner. Oben steht, was oft vorkommt und worin du besonders abweichst. Eine Garantie für Punkte ist es nicht.`, `The comparison uses the mistake rates of players who are ${STEP} points stronger on Lichess. Over the board the distance is smaller since the ratings were raised. What happens often and where you differ most comes first. It is no guarantee for points.`)}</p>
  {/if}
</section>

<style>
  ol { list-style: none; padding: 0; margin: 1rem 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16.25rem), 1fr)); gap: 1rem; }
  .card { align-content: start; font-size: 0.95rem; }
  li:first-child { border-color: var(--accent); }
  a { color: var(--accent); }
  a.button { text-decoration: none; }
</style>

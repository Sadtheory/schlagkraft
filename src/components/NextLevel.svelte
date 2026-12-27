<script lang="ts">
  import { afterRaise, beforeRaise } from '../analysis/reference'
  import { leversOf, STEP, type Lever } from '../plan/level'
  import { materialFor } from '../plan/material'
  import { focusesOf } from '../plan/plan'
  import { language, locale, t } from '../state/i18n.svelte'
  import { profile } from '../state/profile.svelte'
  import { HABITS, THEMES } from './advice'
  import { SKILL_NAMES, topicName } from './names'
  import { puzzlesAbout, topicOf } from '../training/topics'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { countsOf } from '../training/puzzles'

  const result = $derived(profile.current)
  const levers = $derived(leversOf(result))
  const board = $derived(result?.board?.rating ?? null)
  const rounded = (n: number) => (Math.round(n / 50) * 50).toLocaleString('en', { useGrouping: false })
  const goal = $derived(board === null ? '' : rounded(afterRaise(beforeRaise(board) + STEP)))
  const topics = $derived([...new Set(levers.map((l) => l.topic))])
  const books = $derived(board === null ? [] : materialFor(board, language.current, topics))

  // One decimal is enough, but two equal numbers would look like no difference
  const amount = (n: number, digits: number) => n.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })
  function gap({ own, next }: Lever): string {
    if (own <= next) return t(`Du machst davon etwa ${amount(own, 1)} in 10 Partien. Damit bist du hier schon besser als Spieler mit ${goal}, aber es ist dein häufigster Fehler.`, `You make about ${amount(own, 1)} of these in 10 games. You are already better at this than players with ${goal}, but it is your most frequent mistake.`)
    const digits = own.toFixed(1) === next.toFixed(1) ? 2 : 1
    return t(`Du machst davon etwa ${amount(own, digits)} in 10 Partien, Spieler mit ${goal} etwa ${amount(next, digits)}.`, `You make about ${amount(own, digits)} of these in 10 games, players with ${goal} about ${amount(next, digits)}.`)
  }

  function advice({ skill }: Lever): string {
    if (HABITS[skill]) return HABITS[skill]()
    if (skill === 'opening') return t('Lerne zu deinen zwei häufigsten Eröffnungen den Plan nach den ersten zehn Zügen und wiederhole die Züge in Zugkraft.', 'For your two most frequent openings learn the plan after the first ten moves and repeat the moves in Zugkraft.')
    if (skill === 'endgame') return t('Lerne jede Woche eine Grundstellung und spiele sie gegen den Computer aus, bis sie sitzt.', 'Learn one basic position every week and play it against the computer until you know it.')
    return t('Prüfe vor jedem Zug drei Dinge: Schachs, Schlagzüge und Drohungen, erst für den Gegner, dann für dich.', 'Before each move check three things: checks, captures and threats, first for the opponent, then for you.')
  }
  const steps = $derived(
    levers.map((l) => {
      const list = puzzlesAbout(puzzles.all, topicOf(l.skill))
      const { fresh, due } = countsOf(list, training.progress, Date.now())
      const theme = focusesOf([{ ...result!.skills.find((s) => s.skill === l.skill)!, verdict: 'weakness' }], result!.rating ?? 1500)[0]?.theme
      return { ...l, list, open: fresh + due, theme, book: books.find((b) => b.topic === l.topic)?.best }
    }),
  )
  function practise({ skill, list }: (typeof steps)[number]) {
    void training.start(list, topicOf(skill))
    document.getElementById('training')?.scrollIntoView({ block: 'start' })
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
      {#each steps as l, i (l.skill)}
        <li class="card">
          <h3>{i ? '' : t('Größter Hebel: ', 'Largest gain: ')}{l.topic === 'tactics' ? t('Taktik im Mittelspiel, ', 'Tactics in the middlegame, ') : ''}{SKILL_NAMES[l.skill]()}</h3>
          <p>{gap(l)}</p>
          <p><strong>{t('So übst du es:', 'How to practise it:')}</strong> {advice(l)}</p>
          {#if l.book}<p><strong>{t('Dazu passt:', 'Suitable for it:')}</strong> {l.book.title}, {l.book.author}. <a href="#books">{t('Alternativen und Sprachen', 'Alternatives and languages')}</a></p>{/if}
          {#if l.theme || l.open}
            <div class="row">
              {#if l.open}<button type="button" aria-label={t(`Eigene Fehler üben: ${topicName(topicOf(l.skill))}`, `Practise own mistakes: ${topicName(topicOf(l.skill))}`)} onclick={() => practise(l)}>{t('Eigene Fehler üben', 'Practise own mistakes')}</button>{/if}
              {#if l.theme}<a class="button" href="https://lichess.org/training/{l.theme}" target="_blank" rel="noreferrer">Lichess: {THEMES[l.theme]()}</a>{/if}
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

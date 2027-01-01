<script lang="ts">
  import { reviewGame } from '../analysis/review'
  import type { Game, Source } from '../model/game'
  import { weighGames } from '../model/weights'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { leaveExample, library } from '../state/library.svelte'

  const now = Date.now()
  let visible = $state(15)
  let confirming = $state<Source | null>(null)

  const NAMES: Record<Source, () => string> = {
    otb: () => t('Am Brett', 'Over the board'),
    lichess: () => 'Lichess',
    chesscom: () => 'Chess.com',
  }

  const weights = $derived(weighGames(library.games, now))
  const total = $derived([...weights.values()].reduce((sum, w) => sum + w, 0))
  const sources = $derived(
    (['otb', 'lichess', 'chesscom'] as const)
      .map((source) => {
        const games = library.all.filter((g) => g.source === source)
        const dates = games.flatMap((g) => (g.playedAt === null ? [] : [g.playedAt]))
        return {
          source,
          count: games.length,
          share: total ? games.reduce((sum, g) => sum + (weights.get(g.id) ?? 0), 0) / total : 0,
          from: dates.length ? dates.reduce((a, b) => Math.min(a, b)) : null,
          to: dates.length ? dates.reduce((a, b) => Math.max(a, b)) : null,
        }
      })
      .filter((s) => s.count),
  )

  const month = (ms: number) => new Date(ms).toLocaleDateString(locale(), { month: 'short', year: 'numeric' })
  const period = (from: number, to: number) => (month(from) === month(to) ? month(from) : `${month(from)} ${t('bis', 'to')} ${month(to)}`)
  const day = (g: Game) => (g.playedAt === null ? t('ohne Datum', 'no date') : new Date(g.playedAt).toLocaleDateString(locale()))
  const percent = (n: number) => n.toLocaleString(locale(), { style: 'percent' })
  const result = (g: Game) => (g.score === 1 ? t('Sieg', 'Win') : g.score === 0 ? t('Niederlage', 'Loss') : t('Remis', 'Draw'))

  /** Own mistakes and blunders, null while the game is not analysed */
  const mistakes = (g: Game) => (g.evals ? reviewGame(g).filter((m) => m.kind === 'mistake' || m.kind === 'blunder').length : null)

  async function remove(source: Source) {
    // The example is not stored, so there is nothing to remove
    if (library.example) return leaveExample()
    await library.remove(source)
    confirming = null
  }
</script>

<section aria-labelledby="overview">
  <h2 id="overview">{plural(library.all.length, 'Partie', 'Partien', 'game', 'games')}</h2>

  <ul class="sources">
    {#each sources as s (s.source)}
      <li>
        <div class="head">
          <strong>{NAMES[s.source]()}</strong>
          <span class="note">
            {plural(s.count, 'Partie', 'Partien', 'game', 'games')}{#if s.from !== null && s.to !== null}, {period(s.from, s.to)}{/if}
          </span>
          {#if confirming === s.source}
            <span class="confirm">
              {t('Wirklich entfernen?', 'Really remove?')}
              <button type="button" class="danger" onclick={() => remove(s.source)}>{t('Entfernen', 'Remove')}</button>
              <button type="button" onclick={() => (confirming = null)}>{t('Behalten', 'Keep')}</button>
            </span>
          {:else}
            <button type="button" class="link" onclick={() => (confirming = s.source)} aria-label={t(`${NAMES[s.source]()} entfernen`, `Remove ${NAMES[s.source]()}`)}>{t('Entfernen', 'Remove')}</button>
          {/if}
        </div>
        <div class="bar" aria-hidden="true"><span class={s.source} style:width="{s.share * 100}%"></span></div>
        <span class="note">{t(`${percent(s.share)} Einfluss auf die Auswertung`, `${percent(s.share)} influence on the analysis`)}</span>
      </li>
    {/each}
  </ul>

  <details>
    <summary>{t('So zählen deine Partien', 'How your games count')}</summary>
    <p>
      {t(
        'Eine Partie am Brett zählt 3, eine lange Online-Partie 1, Blitz und Fernschach 0,5 und Bullet 0,25. Alle sechs Monate halbiert sich der Wert. So zählt deine heutige Form mehr als alte Fehler. Fehlt in einer sortierten PGN-Datei ein Datum, nehmen wir die Mitte zwischen den Nachbarpartien. Sonst zählt die Partie wie eine ein Jahr alte.',
        'An over-the-board game counts 3, a long online game 1, blitz and correspondence 0.5 and bullet 0.25. The value halves every six months, so your current form matters more than old mistakes. If a date is missing in a sorted PGN file, we take the middle between the neighbouring games. Otherwise the game counts as one year old.',
      )}
    </p>
    <p>
      {t(
        'Damit viele Online-Partien deine Turnierpartien nicht überdecken, haben diese einen Mindestanteil. Er wächst langsam mit ihrer Zahl: Bei 7 neuen Partien sind es 29 %, bei 20 sind es 50 %, bei 37 sind es 60 %. Ältere Partien zählen dabei weniger. Liegen sie darunter, steigt ihr Gewicht in der Liste.',
        'Tournament games have a minimum share, so that many online games do not drown them out. It grows slowly with their number: 29% with 7 new games, 50% with 20 and 60% with 37. Older games count less. If they fall below it, their weight in the list goes up.',
      )}
    </p>
    <p>
      {t(
        'Als Fehler zählen deine Züge, die mindestens 10 Prozentpunkte Gewinnchance kosten. Ein Strich heißt, dass die Partie noch nicht analysiert ist.',
        'Your moves that lose at least 10 percentage points of winning chances count as mistakes. A dash means that the game is not analysed yet.',
      )}
    </p>
  </details>

  <details>
    <summary>{t('Alle Partien ansehen', 'Show all games')}</summary>
  <div class="scroll">
    <table>
      <thead>
        <tr><th>{t('Datum', 'Date')}</th><th>{t('Quelle', 'Source')}</th><th>{t('Gegner', 'Opponent')}</th><th>{t('Ergebnis', 'Result')}</th><th class="num">{t('Fehler', 'Mistakes')}</th><th class="num">{t('Gewicht', 'Weight')}</th></tr>
      </thead>
      <tbody>
        {#each library.all.slice(0, visible) as g (g.id)}
          <tr>
            <td>{day(g)}</td>
            <td>{NAMES[g.source]()}</td>
            <td><span class="stone {g.color}" title={g.color === 'white' ? t('Du hattest Weiß', 'You had White') : t('Du hattest Schwarz', 'You had Black')}></span>{g.opponent}</td>
            <td>{result(g)}</td>
            <td class="num">{mistakes(g)?.toLocaleString(locale()) ?? '–'}</td>
            <td class="num">{(weights.get(g.id) ?? 0).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if library.all.length > visible}
    <button type="button" onclick={() => (visible += 50)}>{t('Mehr zeigen', 'Show more')}</button>
  {/if}
  </details>
</section>

<style>
  .sources { list-style: none; padding: 0; display: grid; gap: 1rem; }
  .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.7rem; }
  .head > :last-child { margin-left: auto; }
  .confirm { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; font-size: 0.9rem; }
  .bar { height: 8px; border-radius: 4px; background: var(--surface-high); overflow: hidden; margin: 0.35rem 0 0.2rem; }
  .bar span { display: block; height: 100%; border-radius: 4px; background: var(--accent); }
  .bar .otb { background: var(--good); }
  .bar .chesscom { background: var(--chesscom); }
  details { margin: 1.2rem 0; }
  summary { cursor: pointer; color: var(--accent); }
  .scroll { overflow-x: auto; margin-bottom: 0.8rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
  th { text-align: left; color: var(--text-dim); font-weight: 500; }
  th, td { padding: 0.45rem 0.6rem 0.45rem 0; border-bottom: 1px solid var(--border); white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  th:last-child, td:last-child { padding-right: 0; }
  .stone { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 50%; margin-right: 0.45rem; border: 1px solid var(--text-dim); background: #f3f4f7; }
  .stone.black { background: #05060a; }
</style>

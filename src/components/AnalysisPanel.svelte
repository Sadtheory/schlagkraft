<script lang="ts">
  import { depthOf, type Depth } from '../model/game'
  import { weighGames } from '../model/weights'
  import { analysis } from '../state/analysis.svelte'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { view } from '../state/view.svelte'

  const now = Date.now()

  const open = $derived(library.games.filter((g) => depthOf(g) < analysis.level))
  const fresh = $derived(open.some((g) => !g.evals))
  const waiting = $derived(open.filter((g) => !analysis.skipped.has(g.id)))
  const done = $derived(library.games.length - open.length)
  const share = $derived.by(() => {
    const weights = weighGames(library.games, now)
    const sum = (games: typeof open) => games.reduce((s, g) => s + weights.get(g.id)!, 0)
    return open.length ? 1 - sum(open) / sum(library.games) : +(library.games.length > 0)
  })
  const remaining = $derived(analysis.timeFor(waiting.reduce((sum, g) => sum + g.moves.length, 0)))
  const failed = $derived(open.filter((g) => analysis.skipped.has(g.id)).length)

  const left = $derived(library.all.length - library.games.length)
  const undated = $derived(library.from.on ? library.games.filter((g) => g.playedAt === null).length : 0)
  const years = $derived.by(() => {
    const now = new Date().getFullYear()
    const first = library.all.reduce((min, g) => (g.playedAt === null ? min : Math.min(min, new Date(g.playedAt).getFullYear())), Math.min(now, library.from.year))
    return Array.from({ length: now - first + 1 }, (_, i) => now - i)
  })
  const months = $derived(Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'long' })))

  const LEVELS: { level: Depth; name: () => string; text: () => string }[] = [
    { level: 1, name: () => t('Schnell', 'Quick'), text: () => t('für einen ersten Überblick', 'for a first overview') },
    { level: 2, name: () => t('Genau', 'Precise'), text: () => t('für die meisten richtig', 'right for most players') },
    { level: 3, name: () => t('Sehr genau', 'Very precise'), text: () => t('sieht auch tief versteckte Fehler', 'also finds deeply hidden mistakes') },
  ]
  /** The whole time for each level, only for games that need it */
  const times = $derived(
    LEVELS.map(({ level }) => {
      const plies = library.games.filter((g) => depthOf(g) < level && !analysis.skipped.has(g.id)).reduce((sum, g) => sum + g.moves.length, 0)
      return plies ? t(`noch etwa ${duration(analysis.timeFor(plies, level))}`, `about ${duration(analysis.timeFor(plies, level))} to go`) : ''
    }),
  )

  // Rounded down, so that 100% really means finished
  const percent = $derived((Math.floor(share * 100) / 100).toLocaleString(locale(), { style: 'percent' }))
  const duration = (ms: number) => {
    const minutes = Math.round(ms / 60_000)
    if (minutes < 1) return t('weniger als eine Minute', 'less than a minute')
    if (minutes < 60) return plural(minutes, 'Minute', 'Minuten', 'minute', 'minutes')
    const hours = Math.floor(minutes / 60)
    return `${plural(hours, 'Stunde', 'Stunden', 'hour', 'hours')} ${minutes % 60} min`
  }
</script>

<section aria-labelledby="analysis">
  <h2 id="analysis">{t('Analyse', 'Analysis')}</h2>
  <div class="card">
    <p>
      {t(
        `${done.toLocaleString(locale())} von ${plural(library.games.length, 'Partie', 'Partien', '', '')} analysiert. Das sind ${percent} des Gewichts.`,
        `${done.toLocaleString(locale())} of ${plural(library.games.length, '', '', 'game', 'games')} analysed. That is ${percent} of the weight.`,
      )}
    </p>
    <div class="bar" role="progressbar" aria-label={t('Analysierter Anteil am Gewicht', 'Analysed share of the weight')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.floor(share * 100)}>
      <span style:width="{share * 100}%"></span>
    </div>
    <fieldset>
      <legend>{t('Genauigkeit', 'Precision')}</legend>
      <div class="levels">
        {#each LEVELS as { level, name, text }, i (level)}
          <label class="check">
            <input type="radio" name="level" value={level} checked={analysis.level === level} onchange={() => analysis.setLevel(level)} />
            <span><strong>{name()}</strong>{times[i] && `, ${times[i]}`}<br /><span class="note">{text()}</span></span>
          </label>
        {/each}
      </div>
      {#if analysis.msPerPly === null}<p class="note">{t('Die Zeiten sind grob geschätzt. Nach der ersten Partie werden sie an deinen Rechner angepasst.', 'The times are rough estimates. After the first game they are adapted to your computer.')}</p>{/if}
    </fieldset>
    <fieldset>
      <legend>{t('Zeitraum', 'Period')}</legend>
      <div class="from">
        <label class="check"><input type="checkbox" checked={library.from.on} onchange={(e) => library.setFrom({ ...library.from, on: e.currentTarget.checked })} /> {t('Nur Partien ab einem Datum', 'Only games from a date on')}</label>
        {#if library.from.on}
          <select aria-label={t('Monat', 'Month')} value={library.from.month} onchange={(e) => library.setFrom({ ...library.from, month: Number(e.currentTarget.value) })}>{#each months as name, i (i)}<option value={i}>{name}</option>{/each}</select>
          <select aria-label={t('Jahr', 'Year')} value={library.from.year} onchange={(e) => library.setFrom({ ...library.from, year: Number(e.currentTarget.value) })}>{#each years as year (year)}<option value={year}>{year}</option>{/each}</select>
        {/if}
      </div>
      {#if library.from.on}
        <p class="note">
          {#if left}{t(`${plural(left, 'ältere Partie zählt', 'ältere Partien zählen', '', '')} nirgends mit. Gelöscht wird nichts.`, `${plural(left, '', '', 'older game does', 'older games do')} not count anywhere. Nothing is deleted.`)}{:else}{t('Keine Partie ist älter.', 'No game is older.')}{/if}
          {#if undated}{t(`${plural(undated, 'Partie', 'Partien', '', '')} ohne Datum ${undated === 1 ? 'zählt' : 'zählen'} weiter mit.`, `${plural(undated, '', '', 'game', 'games')} without a date still ${undated === 1 ? 'counts' : 'count'}.`)}{/if}
        </p>
      {/if}
    </fieldset>
    {#if !library.games.length}<p class="bad" role="status">{t('In diesem Zeitraum liegt keine Partie. Wähle ein früheres Datum.', 'There is no game in this period. Choose an earlier date.')}</p>{/if}
    {#if analysis.engineFailed}
      <p class="bad" role="alert">{t('Stockfish läuft in diesem Browser gerade nicht. Lade die Seite neu oder versuche es noch einmal.', 'Stockfish is not working in this browser right now. Reload the page or try again.')}</p>
    {/if}
    {#if open.length}
      <div class="row">
        {#if analysis.running}
          <button type="button" onclick={() => analysis.pause()}>{t('Pause', 'Pause')}</button>
        {:else}
          <button type="button" class="primary" onclick={() => analysis.start()}>{!fresh ? t('Genauer analysieren', 'Analyse more precisely') : done ? t('Weiter analysieren', 'Continue analysis') : t('Analyse starten', 'Start analysis')}</button>
        {/if}
        {#if waiting.length}
          <span class="note">
            {t(`Noch etwa ${duration(remaining)}.`, `About ${duration(remaining)} left.`)}
          </span>
        {/if}
      </div>
      <p class="note">
        {#if !fresh}{t('Diese Partien sind schon analysiert, aber weniger genau. Bis zum neuen Ergebnis gilt das alte.', 'These games are already analysed, but less precisely. The old result stays until the new one is there.')}{/if}
        {t(
          'Stockfish rechnet in deinem Browser. Turnierpartien und neue Partien kommen zuerst. Lass die Seite offen. Nach einer Pause geht es an derselben Stelle weiter.',
          'Stockfish runs in your browser. Tournament games and recent games come first. Keep the page open. After a pause it continues where it stopped.',
        )}
      </p>
    {/if}
    {#if failed}
      <p class="note">{plural(failed, 'Partie ließ', 'Partien ließen', 'game', 'games')} {t('sich nicht analysieren.', 'could not be analysed.')}</p>
    {/if}
    {#if view.has('skills')}
      <div class="next">
        <strong>{open.length ? t('Das erste Ergebnis ist da', 'The first result is ready') : t('Dein Ergebnis ist fertig', 'Your result is ready')}</strong>
        <a class="button primary" href="#skills">{t('Stärken und Schwächen ansehen', 'See strengths and weaknesses')}</a>
        <a class="button" href="#plan">{t('Zum Wochenplan', 'To the weekly plan')}</a>
      </div>
    {/if}
  </div>
</section>

<style>
  .row { align-items: center; }
  .next { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding-top: 0.9rem; border-top: 1px solid var(--border); }
  .next strong { margin-right: auto; }
  .levels { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14.375rem), 1fr)); gap: 0.6rem; }
  .from { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
  .card .from select { width: auto; }
  .levels .check { align-items: start; }
  .levels input { margin-top: 0.3rem; accent-color: var(--accent); }
  .bar { height: 8px; border-radius: 4px; background: var(--surface-high); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--accent); transition: width 0.3s; }
</style>

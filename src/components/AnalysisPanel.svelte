<script lang="ts">
  import { untrack } from 'svelte'
  import { weighGames } from '../model/weights'
  import { analysis } from '../state/analysis.svelte'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'

  const now = Date.now()

  const open = $derived(library.games.filter((g) => !g.evals))
  const waiting = $derived(open.filter((g) => !analysis.skipped.has(g.id)))
  const done = $derived(library.games.length - open.length)
  const share = $derived.by(() => {
    const weights = weighGames(library.games, now)
    const sum = (games: typeof open) => games.reduce((s, g) => s + weights.get(g.id)!, 0)
    return open.length ? 1 - sum(open) / sum(library.games) : 1
  })
  const remaining = $derived(analysis.timeFor(waiting.reduce((sum, g) => sum + g.moves.length, 0)))
  const failed = $derived(library.games.filter((g) => !g.evals && analysis.skipped.has(g.id)).length)

  // Rounded down, so that 100% really means finished
  const percent = $derived((Math.floor(share * 100) / 100).toLocaleString(locale(), { style: 'percent' }))
  const duration = (ms: number) => {
    const minutes = Math.round(ms / 60_000)
    if (minutes < 1) return t('weniger als eine Minute', 'less than a minute')
    if (minutes < 60) return plural(minutes, 'Minute', 'Minuten', 'minute', 'minutes')
    const hours = Math.floor(minutes / 60)
    return `${plural(hours, 'Stunde', 'Stunden', 'hour', 'hours')} ${minutes % 60} min`
  }

  // Games imported during the analysis join in
  $effect(() => {
    void library.games
    untrack(() => analysis.refill())
  })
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
    {#if analysis.engineFailed}
      <p class="bad" role="alert">{t('Stockfish läuft in diesem Browser gerade nicht. Lade die Seite neu oder versuche es noch einmal.', 'Stockfish is not working in this browser right now. Reload the page or try again.')}</p>
    {/if}
    {#if open.length}
      <div class="row">
        {#if analysis.running}
          <button type="button" onclick={() => analysis.pause()}>{t('Pause', 'Pause')}</button>
        {:else}
          <button type="button" class="primary" onclick={() => analysis.start()}>{done ? t('Weiter analysieren', 'Continue analysis') : t('Analyse starten', 'Start analysis')}</button>
        {/if}
        {#if waiting.length}
          <span class="note">
            {#if remaining !== null}{t(`Noch etwa ${duration(remaining)}.`, `About ${duration(remaining)} left.`)}
            {:else if analysis.running}{t('Die Restzeit steht nach der ersten Partie fest.', 'The remaining time is known after the first game.')}{/if}
          </span>
        {/if}
      </div>
      <p class="note">
        {t(
          'Stockfish rechnet in deinem Browser. Turnierpartien und neue Partien kommen zuerst. Lass die Seite offen. Nach einer Pause geht es an derselben Stelle weiter.',
          'Stockfish runs in your browser. Tournament games and recent games come first. Keep the page open. After a pause it continues where it stopped.',
        )}
      </p>
    {/if}
    {#if failed}
      <p class="note">{plural(failed, 'Partie ließ', 'Partien ließen', 'game', 'games')} {t('sich nicht analysieren.', 'could not be analysed.')}</p>
    {/if}
  </div>
</section>

<style>
  .row { align-items: center; }
  .bar { height: 8px; border-radius: 4px; background: var(--surface-high); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--accent); transition: width 0.3s; }
</style>

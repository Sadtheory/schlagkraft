<script lang="ts">
  import { t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { view } from '../state/view.svelte'

  let loading = $state(false)
  let failed = $state(false)

  async function example() {
    loading = true
    failed = false
    try {
      if (await library.showExample()) view.go('skills')
    } catch {
      failed = true
    }
    loading = false
  }

  /** The cards with the fields are right below */
  function jump(selector: string) {
    const field = document.querySelector<HTMLElement>(selector)
    field?.focus({ preventScroll: true })
    field?.closest('.card')?.scrollIntoView({ block: 'center' })
  }
</script>

<section class="welcome" aria-labelledby="welcome">
  <h2 id="welcome">{t('Finde heraus, welche Fehler dich Punkte kosten', 'Find out which mistakes cost you points')}</h2>
  <p>{t('Schlagkraft liest deine Partien, zeigt deine Stärken und Schwächen und macht daraus einen Wochenplan und Aufgaben. Kostenlos und ohne Konto. Deine Partien bleiben in deinem Browser.', 'Schlagkraft reads your games, shows your strengths and weaknesses and turns them into a weekly plan and puzzles. Free and without an account. Your games stay in your browser.')}</p>
  <div class="ways">
    <button type="button" class="primary" disabled={loading || library.importing > 0} onclick={example}>
      <strong>{loading ? t('Beispiel wird geladen …', 'Loading the example …') : t('Beispiel ansehen', 'See an example')}</strong>
      <span>{t('Das fertige Ergebnis eines erfundenen Spielers. Sofort da.', 'The finished result of a made-up player. Right away.')}</span>
    </button>
    <button type="button" onclick={() => jump('#user-lichess')}>
      <strong>{t('Lichess oder Chess.com', 'Lichess or Chess.com')}</strong>
      <span>{t('Dein Benutzername reicht, ein Passwort brauchst du nicht.', 'Your username is enough, no password needed.')}</span>
    </button>
    <button type="button" onclick={() => jump('#tournament-files')}>
      <strong>{t('Turnierpartien', 'Tournament games')}</strong>
      <span>{t('Aus PGN, ChessBase oder einer Lichess-Studie.', 'From PGN, ChessBase or a Lichess study.')}</span>
    </button>
  </div>
  {#if failed}<p class="bad" role="alert">{t('Das Beispiel lässt sich gerade nicht laden. Prüfe deine Verbindung.', 'The example cannot be loaded right now. Check your connection.')}</p>{/if}
</section>

<style>
  h2 { font-size: 1.5rem; line-height: 1.25; margin-bottom: 0.5rem; text-wrap: balance; }
  p { color: var(--text-dim); margin: 0 0 1rem; }
  p.bad { color: var(--bad); margin: 1rem 0 0; }
  .ways { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: 0.7rem; }
  button { display: grid; gap: 0.15rem; align-content: start; padding: 0.8rem 1rem; text-align: left; }
  span { font-size: 0.9rem; font-weight: 400; line-height: 1.35; }
  button:not(.primary) span { color: var(--text-dim); }
</style>

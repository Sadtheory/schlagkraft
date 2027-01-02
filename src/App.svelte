<script lang="ts">
  import { untrack, type Component } from 'svelte'
  import AccountImport from './components/AccountImport.svelte'
  import AnalysisPanel from './components/AnalysisPanel.svelte'
  import Books from './components/Books.svelte'
  import Backup from './components/Backup.svelte'
  import Footer from './components/Footer.svelte'
  import Nav from './components/Nav.svelte'
  import NextLevel from './components/NextLevel.svelte'
  import Overview from './components/Overview.svelte'
  import PgnImport from './components/PgnImport.svelte'
  import Plan from './components/Plan.svelte'
  import Skills from './components/Skills.svelte'
  import Style from './components/Style.svelte'
  import Updates from './components/Updates.svelte'
  import Training from './components/Training.svelte'
  import Welcome from './components/Welcome.svelte'
  import { takeReturn } from './import/lichess-login'
  import { analysis } from './state/analysis.svelte'
  import { language, t } from './state/i18n.svelte'
  import { leaveExample, library } from './state/library.svelte'
  import { updates } from './state/updates.svelte'
  import { profile } from './state/profile.svelte'
  import { THEMES, theme } from './state/theme.svelte'
  import { training } from './state/training.svelte'
  import { view, type Pane } from './state/view.svelte'

  /** Set if Lichess has just sent the visitor back, see lichess-login.ts */
  const back = takeReturn()
  if (back) view.target = 'games'

  profile.preload()
  let importing = $state(true)
  void library.load().then(() => {
    importing = !library.all.length || !!back
    // Whoever gets the first games stays here until they choose something else
    if (importing && !view.target) view.keep('games')
    analysis.resume()
    void updates.run()
    void training.load()
  })

  // Without games there is nothing else to do
  const empty = $derived(library.loaded && !library.all.length)
  $effect(() => {
    if (empty) importing = true
  })

  // Runs here, because the sections are only there while they are needed
  $effect(() => {
    if (library.games.length) void profile.update(library.games, profile.ownRating)
  })
  // Games imported during the analysis join in
  $effect(() => {
    void library.games
    untrack(() => analysis.refill())
  })

  const SECTIONS: [Pane, Component][] = [['training', Training], ['skills', Skills], ['style', Style], ['level', NextLevel], ['plan', Plan], ['books', Books]]
  /** A section is built when it is first opened. Then it stays, so that nothing typed in or unfolded is lost. */
  let visited = $state<Partial<Record<Pane, true>>>({})
  $effect(() => {
    if (view.pane) visited[view.pane] = true
  })
</script>

<header>
  <img src="{import.meta.env.BASE_URL}icon.svg" alt="" width="38" height="38" />
  <div class="brand">
    <h1>Schlagkraft</h1>
    <span class="subtitle">{t('Training aus deinen eigenen Fehlern', 'Training from your own mistakes')}</span>
  </div>
  <div class="themes" role="group" aria-label={t('Farbwelt', 'Color theme')}>
    {#each THEMES as x (x.id)}
      <button type="button" aria-pressed={theme.current === x.id} aria-label={t(x.de, x.en)} title={t(x.de, x.en)} onclick={() => theme.set(x.id)}>
        <span style:background="linear-gradient(135deg, {x.ground} 50%, {x.accent} 50%)"></span>
      </button>
    {/each}
  </div>
  <div class="languages" role="group" aria-label={t('Sprache', 'Language')}>
    <button type="button" aria-pressed={language.current === 'de'} aria-label="Deutsch" onclick={() => language.set('de')}>DE</button>
    <button type="button" aria-pressed={language.current === 'en'} aria-label="English" onclick={() => language.set('en')}>EN</button>
  </div>
</header>

<div class={['page', { single: empty }]}>
{#if !empty}<Nav />{/if}
<main>
  {#if library.storageFailed}
    <p class="bad" role="alert">{t('Dein Browser speichert die Partien nicht. Nach dem Neuladen sind sie weg.', 'Your browser does not store the games. They are gone after a reload.')}</p>
  {:else if training.storageFailed}
    <p class="bad" role="alert">{t('Dein Browser speichert deinen Übungsstand nicht. Nach dem Neuladen ist er weg.', 'Your browser does not store your training progress. It is gone after a reload.')}</p>
  {/if}
  {#if library.example}
    <div class="card example" role="note">
      <p><strong>{t('Das ist ein Beispiel.', 'This is an example.')}</strong> {t('Der Spieler ist erfunden, gespeichert wird nichts.', 'The player is made up, nothing is stored.')}</p>
      <button type="button" class="primary" onclick={leaveExample}>{t('Eigene Partien holen', 'Get my own games')}</button>
    </div>
  {/if}

  <Updates />

  {#if view.pending && view.pane !== 'games' && view.pane !== 'plan' && view.pane !== 'books'}
    <p class="note" role="status">{t('Deine Partien werden ausgewertet …', 'Evaluating your games …')}</p>
  {/if}

  {#if library.loaded}
    <!-- Stays in place, so that a running import goes on -->
    <div class="pane" hidden={view.pane !== 'games'}>
      {#if empty}<Welcome />{/if}
      {#if !library.example}
        <section aria-labelledby="import">
          <!-- Open for the first visit. It stays open after an import, so that the message can be read. -->
          <details bind:open={importing}>
            <summary><h2 id="import">{t('Partien holen', 'Get your games')}</h2></summary>
            <div class="cards">
              <AccountImport site="lichess" />
              <AccountImport site="chesscom" />
              <PgnImport {back} />
              <Backup />
            </div>
            {#if !empty}<label class="check auto"><input type="checkbox" checked={updates.enabled} onchange={(e) => updates.setEnabled(e.currentTarget.checked)} /> {t('Neue Partien von Lichess und Chess.com beim Öffnen der Seite selbst holen', 'Get new games from Lichess and Chess.com by itself when the page is opened')}</label>{/if}
          </details>
        </section>
      {/if}
      {#if !empty && (visited.games || view.pane === 'games')}
        <AnalysisPanel />
        <Overview />
      {/if}
    </div>
  {/if}

  {#if library.games.length}
    {#each SECTIONS as [id, Section] (id)}
      {#if visited[id] || view.pane === id}<div hidden={view.pane !== id}><Section /></div>{/if}
    {/each}
  {/if}
</main>
</div>

<Footer />

<style>
  header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 0.75rem; padding: 0.75rem max(1.2rem, calc(50vw - 37.5rem)); border-bottom: 1px solid var(--border); }
  header img { border-radius: 10px; }
  h1 { font-size: 1.1rem; line-height: 1.3; letter-spacing: 0.02em; margin: 0; }
  .brand { margin-right: auto; }
  .subtitle { display: none; font-size: 0.88rem; color: var(--text-dim); }
  @media (min-width: 640px) { .subtitle { display: block; } }
  .themes { display: inline-flex; gap: 0.1rem; }
  .themes button { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; padding: 0; border: 2px solid transparent; border-radius: 50%; background: none; }
  .themes span { width: 1.3rem; height: 1.3rem; border: 1px solid var(--border-light); border-radius: 50%; }
  .themes button[aria-pressed='true'] { border-color: var(--accent); }
  .languages { display: inline-flex; border: 1px solid var(--border); border-radius: 999px; overflow: hidden; }
  .languages button { border: 0; border-radius: 0; background: none; padding: 0.3rem 0.6rem; font-size: 0.9rem; font-weight: 600; color: var(--text-dim); }
  .languages button[aria-pressed='true'] { background: var(--surface-high); color: var(--text); }
  .languages button:focus-visible { outline-offset: -3px; border-radius: 999px; }
  .page { max-width: 77.5rem; margin: 0 auto; }
  main { min-width: 0; padding: 1.5rem 1.2rem 4rem; display: grid; gap: 1.5rem; align-content: start; }
  main > :global(*) { min-width: 0; }
  .pane { display: grid; gap: 2.2rem; }
  .pane > :global(*) { min-width: 0; }
  .example { border-color: var(--accent); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.8rem 1.5rem; }
  .example p { flex: 1 1 16rem; }
  summary { cursor: pointer; }
  summary h2 { display: inline; }
  details[open] > summary { margin-bottom: 0.9rem; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(16.25rem, 1fr)); gap: 1rem; align-items: start; }
  .auto { margin-top: 1rem; font-size: 0.95rem; }
  @media (min-width: 1000px) {
    .page { display: grid; grid-template-columns: 13.5rem minmax(0, 1fr); min-height: 70vh; }
    .single { grid-template-columns: minmax(0, 1fr); }
  }
</style>

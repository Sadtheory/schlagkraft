<script lang="ts">
  import AccountImport from './components/AccountImport.svelte'
  import AnalysisPanel from './components/AnalysisPanel.svelte'
  import Backup from './components/Backup.svelte'
  import Footer from './components/Footer.svelte'
  import Overview from './components/Overview.svelte'
  import PgnImport from './components/PgnImport.svelte'
  import Plan from './components/Plan.svelte'
  import Skills from './components/Skills.svelte'
  import Style from './components/Style.svelte'
  import Training from './components/Training.svelte'
  import { analysis } from './state/analysis.svelte'
  import { language, t } from './state/i18n.svelte'
  import { library } from './state/library.svelte'
  import { profile } from './state/profile.svelte'

  profile.preload()
  let importing = $state(true)
  void library.load().then(() => {
    importing = !library.games.length
    analysis.resume()
  })

  // Without games there is nothing else to do
  const empty = $derived(library.loaded && !library.games.length)
  $effect(() => {
    if (empty) importing = true
  })
</script>

<header>
  <img src="{import.meta.env.BASE_URL}icon.svg" alt="" width="34" height="34" />
  <h1>Schlagkraft</h1>
  <div class="languages" role="group" aria-label={t('Sprache', 'Language')}>
    <button type="button" aria-pressed={language.current === 'de'} aria-label="Deutsch" onclick={() => language.set('de')}>DE</button>
    <button type="button" aria-pressed={language.current === 'en'} aria-label="English" onclick={() => language.set('en')}>EN</button>
  </div>
</header>

<main>
  {#if library.storageFailed}
    <p class="bad" role="alert">{t('Dein Browser speichert die Partien nicht. Nach dem Neuladen sind sie weg.', 'Your browser does not store the games. They are gone after a reload.')}</p>
  {/if}

  {#if library.loaded}
    <section aria-labelledby="import">
      <!-- Open for the first visit. It stays open after an import, so that the message can be read. -->
      <details bind:open={importing}>
        <summary><h2 id="import">{t('Partien holen', 'Get your games')}</h2></summary>
        <div class="cards">
          <AccountImport site="lichess" />
          <AccountImport site="chesscom" />
          <PgnImport />
          <Backup />
        </div>
      </details>
    </section>
  {/if}

  {#if library.loaded && library.games.length}
    <AnalysisPanel />
    <Training />
    <Skills />
    <Style />
    <Plan />
    <Overview />
  {/if}
</main>

<Footer />

<style>
  header { display: flex; align-items: center; gap: 0.7rem; padding: 0.9rem max(1.2rem, calc(50vw - 520px)); border-bottom: 1px solid var(--border); }
  h1 { font-size: 1.2rem; margin: 0; }
  .languages { margin-left: auto; display: flex; gap: 0.2rem; }
  .languages button { padding: 0.25rem 0.6rem; font-size: 0.82rem; background: none; border-color: transparent; color: var(--text-dim); }
  .languages button[aria-pressed='true'] { background: var(--surface-high); color: var(--text); }
  main { max-width: 1040px; margin: 0 auto; padding: 1.5rem 1.2rem 4rem; display: grid; gap: 2.2rem; }
  main > :global(*) { min-width: 0; }
  summary { cursor: pointer; }
  summary h2 { display: inline; }
  details[open] > summary { margin-bottom: 0.9rem; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; align-items: start; }
</style>

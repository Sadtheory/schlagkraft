<script lang="ts">
  import { fetchChesscom } from '../import/chesscom'
  import { ImportError, type ImportErrorKind } from '../import/http'
  import { fetchLichess } from '../import/lichess'
  import { plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { readStored, writeStored } from '../state/stored'
  import { markFetched } from '../state/updates.svelte'

  interface Props {
    site: 'lichess' | 'chesscom'
  }
  let { site }: Props = $props()

  // The site never changes during the life of a card
  // svelte-ignore state_referenced_locally
  const name = site === 'lichess' ? 'Lichess' : 'Chess.com'
  // svelte-ignore state_referenced_locally
  const load = site === 'lichess' ? fetchLichess : fetchChesscom
  // svelte-ignore state_referenced_locally
  let username = $state(readStored(`user-${site}`, ''))
  let max = $state(200)
  let progress = $state(0)
  let running = $state<AbortController | null>(null)
  let message = $state<{ ok: boolean; text: () => string } | null>(null)

  const ERRORS: Record<ImportErrorKind, () => string> = {
    notFound: () => t(`Dieses Konto gibt es bei ${name} nicht.`, `This account does not exist on ${name}.`),
    forbidden: () => t(`${name} gibt diese Partien nicht heraus.`, `${name} does not hand out these games.`),
    rateLimit: () => t(`${name} bremst gerade. Warte eine Minute und versuche es noch einmal.`, `${name} is limiting requests. Wait a minute and try again.`),
    network: () => t(`${name} ist nicht erreichbar. Prüfe deine Verbindung.`, `${name} cannot be reached. Check your connection.`),
    server: () => t(`${name} meldet einen Fehler. Versuche es später noch einmal.`, `${name} reports an error. Try again later.`),
  }

  async function start(event: SubmitEvent) {
    event.preventDefault()
    const user = username.trim()
    if (!user || running) return
    const controller = new AbortController()
    running = controller
    library.importing++
    progress = 0
    message = null
    try {
      const games = await load(user, { max, signal: controller.signal, onProgress: (n) => (progress = n) })
      writeStored(`user-${site}`, user)
      markFetched(site)
      const { added } = await library.add(games)
      message = {
        ok: true,
        text: () =>
          games.length
            ? t(`${plural(added, 'neue Partie', 'neue Partien', '', '')} von ${games.length} geladenen.`, `${plural(added, '', '', 'new game', 'new games')} out of ${games.length} loaded.`)
            : t('Keine passenden Partien gefunden.', 'No suitable games found.'),
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') message = null
      else message = { ok: false, text: ERRORS[e instanceof ImportError ? e.kind : 'server'] }
    } finally {
      running = null
      library.importing--
    }
  }
</script>

<form class="card" onsubmit={start} aria-label={name}>
  <h3>{name}</h3>
  <label>
    {t('Benutzername', 'Username')}
    <input id="user-{site}" bind:value={username} autocomplete="off" autocapitalize="off" spellcheck="false" required disabled={!!running} />
  </label>
  <label>
    {t('Letzte Partien', 'Latest games')}
    <select bind:value={max} disabled={!!running}>
      {#each [100, 200, 500, 1000] as n (n)}<option value={n}>{n}</option>{/each}
    </select>
  </label>
  {#if running}
    <button type="button" onclick={() => running?.abort()}>{t('Abbrechen', 'Cancel')}</button>
    <p class="note" role="status">{plural(progress, 'Partie', 'Partien', 'game', 'games')} …</p>
  {:else}
    <button class="primary" disabled={!username.trim()}>{t('Partien laden', 'Load games')}</button>
    {#if message}<p class={['note', message.ok ? 'good' : 'bad']} role="status">{message.text()}</p>{/if}
  {/if}
</form>

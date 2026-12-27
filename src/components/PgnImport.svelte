<script lang="ts">
  import { assumeDates, decodePgn, gamesFromPgn, parsePgn, playerNames, type RawGame, type SkipReason } from '../import/pgn'
  import { plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { readStored, writeStored } from '../state/stored'

  let raw = $state.raw<RawGame[]>([])
  let chosen = $state<string[]>([])
  let filter = $state('')
  let busy = $state(false)
  let message = $state<{ ok: boolean; text: () => string } | null>(null)

  const names = $derived(playerNames(raw))
  // Chosen names stay visible, whatever the filter says
  const shown = $derived(names.filter((n) => chosen.includes(n.name) || n.name.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 8))

  const REASONS: Record<SkipReason, () => string> = {
    notPlayer: () => t('ohne dich', 'without you'),
    noResult: () => t('ohne Ergebnis', 'without a result'),
    variant: () => t('andere Variante oder Startstellung', 'other variant or starting position'),
    tooShort: () => t('zu kurz', 'too short'),
    illegal: () => t('nicht lesbar', 'unreadable'),
  }

  async function read(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    const files = [...(input.files ?? [])]
    message = null
    filter = ''
    raw = (await Promise.all(files.map(async (f) => assumeDates(parsePgn(decodePgn(await f.arrayBuffer())))))).flat()
    // The same file can be chosen again
    input.value = ''
    const known = new Set(readStored<string[]>('pgn-names', []))
    chosen = names.filter((n) => known.has(n.name)).map((n) => n.name)
    // A name that is in most of the games is the user. Otherwise they have to choose.
    if (!chosen.length && names.length > 2 && names[0].count > (names[1]?.count ?? 0)) chosen = [names[0].name]
    if (!names.length) message = { ok: false, text: () => t('In der Datei stehen keine Partien.', 'The file contains no games.') }
  }

  async function take() {
    busy = true
    // Let the button show its state before the moves are checked
    await new Promise((r) => setTimeout(r))
    const { games, skipped } = gamesFromPgn(raw, new Set(chosen))
    writeStored('pgn-names', [...new Set([...readStored<string[]>('pgn-names', []), ...chosen])])
    const { added, duplicates } = await library.add(games)
    message = {
      ok: added > 0 || duplicates > 0,
      text: () => {
        const parts = [plural(added, 'neue Partie', 'neue Partien', 'new game', 'new games')]
        if (duplicates) parts.push(t(`${duplicates} schon vorhanden`, `${duplicates} already there`))
        for (const [reason, n] of Object.entries(skipped)) parts.push(`${n} ${REASONS[reason as SkipReason]()}`)
        return parts.join(' · ')
      },
    }
    raw = []
    busy = false
  }
</script>

<section class="card" aria-label={t('Turnierpartien', 'Tournament games')}>
  <h3>{t('Turnierpartien (PGN)', 'Tournament games (PGN)')}</h3>
  {#if names.length}
    <fieldset>
      <legend>{t('Wer bist du?', 'Which player are you?')}</legend>
      {#if names.length > 8}
        <input bind:value={filter} placeholder={t('Name suchen', 'Search name')} aria-label={t('Name suchen', 'Search name')} />
      {/if}
      {#each shown as n (n.name)}
        <label class="check"><input type="checkbox" value={n.name} bind:group={chosen} /> {n.name} <span class="note">{n.count}×</span></label>
      {/each}
    </fieldset>
    <p class="note">{t('Steht dein Name in mehreren Schreibweisen da, wähle alle.', 'If your name is spelled in several ways, select all of them.')}</p>
    <div class="row">
      <button type="button" class="primary" disabled={!chosen.length || busy} onclick={take}>{busy ? t('Lese …', 'Reading …') : t('Übernehmen', 'Import')}</button>
      <button type="button" disabled={busy} onclick={() => (raw = [])}>{t('Abbrechen', 'Cancel')}</button>
    </div>
  {:else}
    <p class="note">{t('Partien am echten Brett zählen dreifach. Die Datei bleibt in deinem Browser.', 'Over-the-board games count three times. The file stays in your browser.')}</p>
    <label class="file button">
      {t('PGN-Datei wählen', 'Choose PGN file')}
      <input type="file" accept=".pgn,.txt" multiple onchange={read} />
    </label>
    {#if message}<p class={['note', message.ok ? 'good' : 'bad']} role="status">{message.text()}</p>{/if}
  {/if}
</section>

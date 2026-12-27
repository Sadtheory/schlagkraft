<script lang="ts">
  import { CHESSBASE_EXTENSIONS, isChessBase, readChessBase } from '../import/chessbase'
  import { assumeDates, decodePgn, gamesFromPgn, parsePgn, playerNames, type RawGame, type SkipReason } from '../import/pgn'
  import { plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { readStored, writeStored } from '../state/stored'

  let raw = $state.raw<RawGame[]>([])
  /** ChessBase files that wait for the others of their database */
  let waiting = $state.raw<File[]>([])
  let chosen = $state<string[]>([])
  let filter = $state('')
  let busy = $state(false)
  let message = $state<{ ok: boolean; text: () => string } | null>(null)

  const ACCEPT = ['pgn', 'txt', ...CHESSBASE_EXTENSIONS].map((extension) => `.${extension}`).join()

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
    // The same file can be chosen again
    input.value = ''
    const databases = [...waiting, ...files.filter((f) => isChessBase(f.name))]
    waiting = []
    try {
      const fromPgn = await Promise.all(files.filter((f) => !isChessBase(f.name)).map(async (f) => parsePgn(decodePgn(await f.arrayBuffer()))))
      const found = readChessBase(await Promise.all(databases.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))
      if (found.missing.length) {
        waiting = databases
        const names = found.missing.join(', ')
        message = { ok: false, text: () => t(`Es fehlt noch: ${names}. Die Dateien liegen im selben Ordner.`, `Still missing: ${names}. The files are in the same folder.`) }
        return
      }
      if (found.broken.length) {
        const names = found.broken.join(', ')
        message = { ok: false, text: () => t(`Nicht lesbar: ${names}. Speichere die Datenbank in ChessBase als PGN und lade diese Datei.`, `Unreadable: ${names}. Save the database as PGN in ChessBase and load that file.`) }
        return
      }
      raw = [...fromPgn, ...found.databases].flatMap(assumeDates)
    } catch {
      message = { ok: false, text: () => t('Die Datei lässt sich nicht öffnen. Vielleicht ist sie zu groß.', 'The file cannot be opened. It may be too large.') }
      return
    }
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
  <h3>{t('Turnierpartien (PGN oder ChessBase)', 'Tournament games (PGN or ChessBase)')}</h3>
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
    <p class="note">{t('Partien am echten Brett zählen mindestens dreifach. Die Datei bleibt in deinem Browser.', 'Over-the-board games count at least three times. The file stays in your browser.')}</p>
    <label class="file button">
      {t('Dateien wählen', 'Choose files')}
      <input type="file" accept={ACCEPT} multiple onchange={read} />
    </label>
    <details>
      <summary>{t('Welche Dateien brauche ich bei ChessBase?', 'Which files do I need from ChessBase?')}</summary>
      <p class="note">{t('Eine Datenbank besteht aus mehreren Dateien mit demselben Namen. Wähle sie zusammen aus, mit Strg und Klick.', 'A database consists of several files with the same name. Select them together with Ctrl and click.')}</p>
      <ul class="note">
        <li>{t('Neues Format: .2cbh, .2cbg und .2lid', 'New format: .2cbh, .2cbg and .2lid')}</li>
        <li>{t('Altes Format: .cbh, .cbg, .cbp und .cbt', 'Old format: .cbh, .cbg, .cbp and .cbt')}</li>
      </ul>
      <p class="note">{t('Ein Archiv (.cbv) musst du vorher in ChessBase entpacken.', 'Unpack an archive (.cbv) in ChessBase first.')}</p>
    </details>
    {#if message}<p class={['note', message.ok ? 'good' : 'bad']} role="status">{message.text()}</p>{/if}
  {/if}
</section>

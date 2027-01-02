<script lang="ts">
  import { onMount } from 'svelte'
  import { askPermission, withPermission, type Return } from '../import/lichess-login'
  import { CHESSBASE_EXTENSIONS, isChessBase, readChessBase } from '../import/chessbase'
  import { ImportError, type ImportErrorKind } from '../import/http'
  import { dateOfAnswer, fetchStudy, isSide, questionsOf, studyIds, withAnswers } from '../import/study'
  import StudyQuestions from './StudyQuestions.svelte'
  import { assumeDates, decodePgn, gamesFromPgn, parsePgn, playerNames, withoutCopies, type RawGame, type SkipReason } from '../import/pgn'
  import { plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { readStored, writeStored } from '../state/stored'
  import { studyAnswers } from '../state/study-answers.svelte'

  let { back }: { back: Return | null } = $props()

  let card = $state<HTMLElement>()
  let raw = $state.raw<RawGame[]>([])
  /** ChessBase files that wait for the others of their database */
  let waiting = $state.raw<File[]>([])
  let chosen = $state<string[]>([])
  let filter = $state('')
  let busy = $state(false)
  let studies = $state(readStored('studies', ''))
  let loading = $state<AbortController | null>(null)
  /** The study could be private, then a login helps */
  let locked = $state(false)
  let dateForAll = $state.raw<{ month?: number; year?: number }>({})
  let message = $state<{ ok: boolean; text: () => string } | null>(null)

  const ACCEPT = ['pgn', 'txt', ...CHESSBASE_EXTENSIONS].map((extension) => `.${extension}`).join()

  const answers = $derived(studyAnswers.all)
  const names = $derived(playerNames(raw))
  const questions = $derived(questionsOf(raw, new Set(chosen), answers))
  const ready = $derived(chosen.length > 0 || questions.some((q) => q.color && isSide(answers[q.key]?.me)))
  // Chosen names stay visible, whatever the filter says
  const shown = $derived(names.filter((n) => chosen.includes(n.name) || n.name.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 8))

  const REASONS: Record<SkipReason, () => string> = {
    notPlayer: () => t('ohne dich', 'without you'),
    noResult: () => t('ohne Ergebnis', 'without a result'),
    variant: () => t('andere Variante oder Startstellung', 'other variant or starting position'),
    tooShort: () => t('zu kurz', 'too short'),
    illegal: () => t('nicht lesbar', 'unreadable'),
  }

  const baseOf = (name: string) => name.slice(0, name.lastIndexOf('.')).toLowerCase()

  async function read(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    const files = [...(input.files ?? [])]
    message = null
    locked = false
    filter = ''
    // The same file can be chosen again
    input.value = ''
    const chosenDatabases = files.filter((f) => isChessBase(f.name))
    // Somebody who chooses other files has given up on the incomplete database
    const bases = new Set(chosenDatabases.map((f) => baseOf(f.name)))
    const databases = [...waiting.filter((f) => bases.has(baseOf(f.name))), ...chosenDatabases]
    waiting = []
    const problems: (() => string)[] = []
    library.importing++
    try {
      const fromPgn = await Promise.all(files.filter((f) => !isChessBase(f.name)).map(async (f) => parsePgn(decodePgn(await f.arrayBuffer()))))
      const found = readChessBase(await Promise.all(databases.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))
      if (found.missing.length) {
        waiting = databases.filter((f) => found.waiting.includes(f.name))
        const names = found.missing.join(', ')
        problems.push(() => t(`Es fehlt noch: ${names}. Die Dateien liegen im selben Ordner.`, `Still missing: ${names}. The files are in the same folder.`))
      }
      if (found.broken.length) {
        const names = found.broken.join(', ')
        problems.push(() => t(`Nicht lesbar: ${names}. Speichere die Datenbank in ChessBase als PGN und lade diese Datei.`, `Unreadable: ${names}. Save the database as PGN in ChessBase and load that file.`))
      }
      // What can be read is not held back by the rest
      raw = [...fromPgn, ...found.databases].flatMap(assumeDates)
    } catch {
      message = { ok: false, text: () => t('Die Datei lässt sich nicht öffnen. Vielleicht ist sie zu groß.', 'The file cannot be opened. It may be too large.') }
      return
    } finally {
      library.importing--
    }
    suggestName()
    if (problems.length) message = { ok: false, text: () => problems.map((text) => text()).join(' ') }
    else if (!names.length && !questions.length) message = { ok: false, text: () => t('In der Datei stehen keine Partien.', 'The file contains no games.') }
  }

  const ERRORS: Record<ImportErrorKind, () => string> = {
    notFound: () => t('Diese Studie gibt es bei Lichess nicht, oder sie ist privat.', 'This study does not exist on Lichess, or it is private.'),
    forbidden: () => t('Diese Studie ist nicht öffentlich.', 'This study is not public.'),
    rateLimit: () => t('Lichess bremst gerade. Warte eine Minute und versuche es noch einmal.', 'Lichess is limiting requests. Wait a minute and try again.'),
    network: () => t('Lichess ist nicht erreichbar. Prüfe deine Verbindung.', 'Lichess cannot be reached. Check your connection.'),
    server: () => t('Lichess meldet einen Fehler. Versuche es später noch einmal.', 'Lichess reports an error. Try again later.'),
  }

  function readStudies(event: SubmitEvent) {
    event.preventDefault()
    void loadStudies((ids, signal) => fetchAll(ids, signal))
  }

  /** One after the other, Lichess allows only one export at a time */
  async function fetchAll(ids: string[], signal: AbortSignal, token?: string): Promise<RawGame[]> {
    const found: RawGame[] = []
    for (const id of ids) found.push(...assumeDates(await fetchStudy(id, signal, token)))
    return found
  }

  async function loadStudies(get: (ids: string[], signal: AbortSignal) => Promise<RawGame[]>, permitted = false) {
    if (loading) return
    const ids = studyIds(studies)
    filter = ''
    locked = false
    if (!ids.length) {
      message = { ok: false, text: () => t('Das ist kein Link zu einer Studie. Er sieht so aus: lichess.org/study/AbCd1234', 'This is no link to a study. It looks like this: lichess.org/study/AbCd1234') }
      return
    }
    message = null
    const controller = new AbortController()
    loading = controller
    library.importing++
    try {
      const found = await get(ids, controller.signal)
      writeStored('studies', studies.trim())
      raw = found
      suggestName()
      // Without a permission private chapters are missing or the study does not seem to exist
      if (!found.length && !permitted) throw new ImportError('forbidden')
      if (!names.length && !questions.length) message = { ok: false, text: () => t('In der Studie stehen keine ganzen Partien.', 'The study contains no complete games.') }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      const kind = e instanceof ImportError ? e.kind : 'server'
      locked = !permitted && (kind === 'forbidden' || kind === 'notFound')
      message = { ok: false, text: permitted && kind === 'forbidden' ? () => t('Dieses Lichess-Konto darf die Studie nicht lesen.', 'This Lichess account may not read the study.') : ERRORS[kind] }
    } finally {
      loading = null
      library.importing--
    }
  }

  async function login() {
    try {
      await askPermission(studies.trim())
    } catch {
      message = { ok: false, text: () => t('Dein Browser lässt die Anmeldung nicht zu. Lade die Studie in Lichess als PGN herunter und wähle die Datei hier aus.', 'Your browser does not allow the login. Download the study on Lichess as PGN and choose the file here.') }
    }
  }

  onMount(() => {
    if (!back) return
    card?.scrollIntoView({ block: 'center' })
    if (back.studies) studies = back.studies
    if ('failed' in back) {
      locked = !!back.studies
      message = { ok: false, text: back.failed === 'denied' ? () => t('Du hast den Zugriff nicht erlaubt. Es wurde nichts geladen.', 'You did not allow the access. Nothing was loaded.') : () => t('Die Anmeldung ist nicht mehr gültig. Versuche es noch einmal.', 'The login is no longer valid. Try again.') }
      return
    }
    const permission = back
    void loadStudies((ids, signal) => withPermission(permission, (token) => fetchAll(ids, signal, token)), true)
  })

  function suggestName() {
    const known = new Set(readStored<string[]>('pgn-names', []))
    chosen = names.filter((n) => known.has(n.name)).map((n) => n.name)
    // A name that is in most of the games is the user. Otherwise they have to choose.
    if (!chosen.length && names.length > 2 && names[0].count > (names[1]?.count ?? 0)) chosen = [names[0].name]
  }

  function cancel() {
    raw = []
    // It was meant for these chapters, not for the next study
    dateForAll = {}
  }

  async function take() {
    busy = true
    library.importing++
    try {
      await store()
    } finally {
      busy = false
      library.importing--
    }
  }

  async function store() {
    // Let the button show its state before the moves are checked
    await new Promise((r) => setTimeout(r))
    const own = new Set(chosen)
    const { games, skipped } = gamesFromPgn(withAnswers(raw, own, answers, dateForAll), own)
    const left = questions.filter((q) => q.color && answers[q.key]?.me === 'skip').length
    if (left) skipped.notPlayer! -= left
    const hint = questions.some((q) => q.result && !answers[q.key]?.result)
    if (questions.length) {
      const dated = questions.filter((q) => q.date && dateForAll.year).map((q) => [q.key, { ...answers[q.key], ...dateOfAnswer(answers[q.key] ?? {}, dateForAll) }])
      studyAnswers.store({ ...answers, ...Object.fromEntries(dated) })
      dateForAll = {}
    }
    writeStored('pgn-names', [...new Set([...readStored<string[]>('pgn-names', []), ...chosen])])
    const fresh = withoutCopies(games, library.all)
    const result = await library.add(fresh)
    const added = result.added
    const duplicates = result.duplicates + games.length - fresh.length
    message = {
      ok: added > 0 || duplicates > 0,
      text: () => {
        const parts = [plural(added, 'neue Partie', 'neue Partien', 'new game', 'new games')]
        if (duplicates) parts.push(t(`${duplicates} schon vorhanden`, `${duplicates} already there`))
        if (left) parts.push(t(`${left} übersprungen`, `${left} skipped`))
        for (const [reason, n] of Object.entries(skipped)) if (n) parts.push(`${n} ${REASONS[reason as SkipReason]()}`)
        return parts.join(' · ') + (hint ? `. ${t('Lade die Studie noch einmal und wähle das Ergebnis, dann zählen auch diese Partien.', 'Load the study again and choose the result, then these games count too.')}` : '')
      },
    }
    raw = []
  }
</script>

{#snippet status()}
  {#if message}<p class={['note', message.ok ? 'good' : 'bad']} role="status">{message.text()}</p>{/if}
{/snippet}

<section class="card" bind:this={card} aria-label={t('Turnierpartien', 'Tournament games')}>
  <h3>{t('Turnierpartien (PGN, ChessBase oder Studie)', 'Tournament games (PGN, ChessBase or study)')}</h3>
  {#if names.length || questions.length}
    {@render status()}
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
    {/if}
    {#if questions.length}<StudyQuestions {questions} bind:answers={studyAnswers.all} bind:all={dateForAll} />{/if}
    <div class="row">
      <button type="button" class="primary" disabled={!ready || busy} onclick={take}>{busy ? t('Lese …', 'Reading …') : t('Übernehmen', 'Import')}</button>
      <button type="button" disabled={busy} onclick={cancel}>{t('Abbrechen', 'Cancel')}</button>
    </div>
  {:else}
    <p class="note">{t('Partien am echten Brett zählen mindestens dreifach. Die Datei bleibt in deinem Browser.', 'Over-the-board games count at least three times. The file stays in your browser.')}</p>
    <label class="file button">
      {t('Dateien wählen', 'Choose files')}
      <input id="tournament-files" type="file" accept={ACCEPT} multiple onchange={read} />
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
    <form onsubmit={readStudies} aria-label={t('Studie', 'Study')}>
      <label>
        {t('Oder Link zu deiner Lichess-Studie', 'Or link to your Lichess study')}
        <input bind:value={studies} placeholder="lichess.org/study/…" autocomplete="off" autocapitalize="off" spellcheck="false" required disabled={!!loading} />
      </label>
      {#if loading}
        <button type="button" onclick={() => loading?.abort()}>{t('Abbrechen', 'Cancel')}</button>
        <p class="note" role="status">{t('Lade die Studie …', 'Loading the study …')}</p>
      {:else}
        <button disabled={!studies.trim()}>{t('Studie laden', 'Load study')}</button>
      {/if}
    </form>
    <details>
      <summary>{t('Was muss in der Studie stehen?', 'What does the study need?')}</summary>
      <ul class="note">
        <li>{t('Eine Partie pro Kapitel. Geladen wird immer die ganze Studie.', 'One game per chapter. The whole study is always loaded.')}</li>
        <li>{t('Private Studien gehen auch. Dann fragt dich Lichess, ob Schlagkraft sie lesen darf.', 'Private studies work too. Lichess then asks you whether Schlagkraft may read them.')}</li>
        <li>{t('Am besten stehen unter „PGN-Tags“ White, Black, Result, Date und die Wertungen. Fehlende Namen, Ergebnisse und Daten kannst du hier ergänzen.', 'Ideally White, Black, Result, Date and the ratings are filled in under “PGN tags”. You can add missing names, results and dates here.')}</li>
        <li>{t('Ein fehlendes Datum schätzen wir aus den Nachbarkapiteln. Geht das nicht, fragen wir dich nach Monat und Jahr.', 'We estimate a missing date from the chapters around it. If that is not possible, we ask you for month and year.')}</li>
      </ul>
    </details>
    {@render status()}
    {#if locked}
      <button type="button" class="primary" onclick={login}>{t('Bei Lichess anmelden', 'Log in on Lichess')}</button>
      <p class="note">{t('Du meldest dich auf lichess.org an und erlaubst nur das Lesen deiner Studien. Schlagkraft sieht dein Passwort nicht und gibt den Zugriff nach dem Laden sofort zurück.', 'You log in on lichess.org and only allow reading your studies. Schlagkraft does not see your password and gives the access back right after loading.')}</p>
    {/if}
  {/if}
</section>

<style>
  form { display: grid; gap: 0.8rem; }
</style>

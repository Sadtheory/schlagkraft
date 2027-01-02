<script lang="ts">
  import type { Answers } from '../import/study'
  import { readBackup, SETTINGS, writeBackup } from '../state/backup'
  import { books } from '../state/books.svelte'
  import type { OwnBook } from '../plan/reading'
  import type { StartDate } from '../state/start-date'
  import type { Practice } from '../plan/week'
  import { week } from '../state/week.svelte'
  import { plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { readStored, writeStored } from '../state/stored'
  import { studyAnswers } from '../state/study-answers.svelte'
  import { training } from '../state/training.svelte'

  let message = $state<{ ok: boolean; text: () => string } | null>(null)

  async function save() {
    await training.load()
    const settings = Object.fromEntries(SETTINGS.map((k) => [k, readStored<unknown>(k, undefined)]))
    const text = writeBackup({ games: library.all, progress: [...training.progress.values()], settings })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    link.download = `schlagkraft-${new Date().toLocaleDateString('sv-SE')}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }

  async function load(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    library.importing++
    try {
      await restore(file, input)
    } finally {
      library.importing--
    }
  }

  async function restore(file: File, input: HTMLInputElement) {
    const backup = readBackup(await file.text())
    // The same file can be chosen again
    input.value = ''
    if (!backup) {
      message = { ok: false, text: () => t('Das ist keine Sicherung von Schlagkraft.', 'This is no backup of Schlagkraft.') }
      return
    }
    // These are shown at once, the others after the next visit
    const live = ['own-rating', 'books', 'practice', 'games-from', 'study-answers']
    for (const [key, value] of Object.entries(backup.settings)) if (!live.includes(key)) writeStored(key, value)
    if (backup.settings['study-answers']) studyAnswers.add(backup.settings['study-answers'] as Answers)
    if (backup.settings['games-from']) library.setFrom(backup.settings['games-from'] as StartDate)
    if (typeof backup.settings['own-rating'] === 'number') profile.setOwnRating(backup.settings['own-rating'])
    if (backup.settings.books) books.add(backup.settings.books as OwnBook[])
    if (backup.settings.practice) week.restore(backup.settings.practice as Practice)
    const puzzles = await training.restore(backup.progress)
    const { added, duplicates } = await library.add(backup.games)
    message = {
      ok: true,
      text: () => [plural(added, 'neue Partie', 'neue Partien', 'new game', 'new games'), duplicates && t(`${duplicates} schon vorhanden`, `${duplicates} already here`), puzzles && t(`Übungsstand für ${plural(puzzles, 'Aufgabe', 'Aufgaben', '', '')}`, `progress of ${plural(puzzles, '', '', 'puzzle', 'puzzles')}`)].filter(Boolean).join(' · '),
    }
  }
</script>

<section class="card" aria-labelledby="backup">
  <h3 id="backup">{t('Sicherung', 'Backup')}</h3>
  <p class="note">{t('Deine Daten liegen nur in diesem Browser. Mit der Datei nimmst du Partien, Analyse, Übungsstand und Bücher auf ein anderes Gerät mit.', 'Your data is only in this browser. The file takes games, analysis, training progress and books to another device.')}</p>
  {#if library.all.length}<button type="button" onclick={save}>{t('Sicherung speichern', 'Save backup')}</button>{/if}
  <label class="button file">{t('Sicherung laden', 'Load backup')}<input type="file" accept=".json,application/json" onchange={load} /></label>
  {#if message}<p class={message.ok ? 'good' : 'bad'} role="status">{message.text()}</p>{/if}
</section>

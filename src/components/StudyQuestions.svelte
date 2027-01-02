<script lang="ts">
  import type { Answer, Answers, Question } from '../import/study'
  import { isGameLink } from '../model/game'
  import { locale, t } from '../state/i18n.svelte'
  import { moveNumber, san } from './moves'

  interface Props {
    questions: Question[]
    answers: Answers
    all: Pick<Answer, 'month' | 'year'>
  }
  let { questions, answers = $bindable(), all = $bindable() }: Props = $props()

  const THIS_YEAR = new Date().getFullYear()
  const FIRST_YEAR = 1950
  const months = $derived(Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'long' })))
  const undated = $derived(questions.filter((q) => q.date).length)

  const change = (key: string, answer: Answer) => (answers = { ...answers, [key]: { ...answers[key], ...answer } })
  const start = (moves: string[]) => moves.slice(0, 8).map((m, ply) => (ply % 2 ? san(m) : `${moveNumber(ply)} ${san(m)}`)).join(' ')

  function yearOf(event: Event & { currentTarget: HTMLInputElement }): number | undefined {
    const year = event.currentTarget.valueAsNumber
    const valid = year >= FIRST_YEAR && year <= THIS_YEAR
    if (!valid) event.currentTarget.value = ''
    return valid ? Math.round(year) : undefined
  }
</script>

{#snippet date(value: Pick<Answer, 'month' | 'year'>, set: (value: Pick<Answer, 'month' | 'year'>) => void, title: string)}
  <span class="date">
  <select aria-label={`${title}: ${t('Monat', 'Month')}`} value={value.month ?? 0} onchange={(e) => set({ ...value, month: Number(e.currentTarget.value) || undefined })}>
    <option value={0}>{t('Monat?', 'Month?')}</option>
    {#each months as month, i (month)}<option value={i + 1}>{month}</option>{/each}
  </select>
  <input type="number" min={FIRST_YEAR} max={THIS_YEAR} placeholder={t('Jahr', 'Year')} aria-label={`${title}: ${t('Jahr', 'Year')}`} value={value.year ?? ''} onchange={(e) => set({ ...value, year: yearOf(e) })} />
  </span>
{/snippet}

<fieldset>
  <legend>{t('Was fehlt in der Studie?', 'What is missing in the study?')}</legend>
  <p class="note">{t('Sag bei deinen Partien, wer du warst. Weißt du es nicht mehr, überspring das Kapitel. Dann zählt die Partie nicht mit. Beim Datum reicht eine Schätzung.', 'Say which side you had in your games. If you do not know any more, skip the chapter. Then the game does not count. For the date an estimate is enough.')}</p>
  {#if undated > 1}
    <div class="all">
      <span>{t('Datum für alle ohne Angabe', 'Date for all without an answer')}</span>
      <div class="fields">{@render date(all, (value) => (all = value), t('Alle', 'All'))}</div>
    </div>
  {/if}
  <ul>
    {#each questions.map((q) => ({ q, answer: answers[q.key] ?? {} })) as { q, answer } (q.key)}
      <li class={{ skipped: answer.me === 'skip' }}>
        {#if isGameLink(q.key)}<a href={q.key} target="_blank" rel="noreferrer">{q.title}</a>{:else}<span>{q.title}</span>{/if}
        <span class="note">{start(q.moves)}</span>
        <div class="fields">
          {#if q.color}
            <select aria-label={`${q.title}: ${t('Deine Farbe', 'Your colour')}`} value={answer.me ?? ''} onchange={(e) => change(q.key, { me: (e.currentTarget.value || undefined) as Answer['me'] })}>
              <option value="">{t('Wer warst du?', 'Who were you?')}</option>
              <option value="white">{t('Weiß', 'White')}</option>
              <option value="black">{t('Schwarz', 'Black')}</option>
              <option value="skip">{t('Überspringen', 'Skip')}</option>
            </select>
          {/if}
          {#if q.result}
            <select aria-label={`${q.title}: ${t('Ergebnis', 'Result')}`} value={answer.result ?? ''} onchange={(e) => change(q.key, { result: (e.currentTarget.value || undefined) as Answer['result'] })}>
              <option value="">{t('Ergebnis?', 'Result?')}</option>
              <option value="1-0">{t('1-0, Weiß gewinnt', '1-0, White wins')}</option>
              <option value="1/2-1/2">{t('½-½, Remis', '½-½, draw')}</option>
              <option value="0-1">{t('0-1, Schwarz gewinnt', '0-1, Black wins')}</option>
            </select>
          {/if}
          {#if q.date}{@render date(answer, (value) => change(q.key, { month: value.month, year: value.year }), q.title)}{/if}
        </div>
      </li>
    {/each}
  </ul>
</fieldset>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1rem; max-height: 26rem; overflow-y: auto; }
  li, .all { display: grid; gap: 0.35rem; min-width: 0; }
  .all { padding-bottom: 0.8rem; border-bottom: 1px solid var(--border); margin-bottom: 0.4rem; }
  a { color: var(--accent); overflow-wrap: anywhere; }
  .skipped > a, .skipped > .note { opacity: 0.55; }
  .date { display: inline-flex; gap: 0.4rem; }
  .fields { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .fields select, .fields input { width: auto; max-width: 100%; padding: 0.35rem 0.5rem; font-size: 0.95rem; }
  .fields input { width: 5.5rem; }
</style>

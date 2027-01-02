<script lang="ts">
  import type { Skill } from '../analysis/skills'
  import { buildPlan, hoursForGame, type Activity, type EndgameTheme, type Focus, type Session } from '../plan/plan'
  import { isFinished, MAX_PAGE, type OwnBook } from '../plan/reading'
  import { books } from '../state/books.svelte'
  import { clock } from '../state/clock.svelte'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { puzzles } from '../state/puzzles.svelte'
  import { doneMinutes, keyOf } from '../plan/week'
  import { week } from '../state/week.svelte'
  import { training } from '../state/training.svelte'
  import { view } from '../state/view.svelte'
  import { countsOf } from '../training/puzzles'
  import { puzzlesAbout } from '../training/topics'
  import { readStored, writeStored } from '../state/stored'
  import { HABITS, PRINCIPLES, THEMES } from './advice'
  import Zugkraft from './Zugkraft.svelte'
  import { needsTheory, THEORY_FROM } from '../plan/theory'
  import Progress from './Progress.svelte'
  import OwnBooks from './OwnBooks.svelte'
  import { bookTitle, KIND_NAMES, abilityName, mistakeName, openingName, SKILL_NAMES, topicName } from './names'
  import { expected } from './rates'

  const MAX_HOURS = 40
  let hours = $state(readStored('plan-hours', 4))
  let days = $state(readStored('plan-days', 4))

  const planned = $derived(buildPlan(hours, days, profile.current, books.all))
  /** From the first tick on the plan stays as it is */
  const plan = $derived(week.current?.plan ?? planned)
  const units = $derived(plan.days.flat().length)
  const WEEK_MS = 7 * 86_400_000
  let tab = $state<'plan' | 'books' | 'progress'>('plan')
  /** With the page of today. A book that was removed since stays in the week. */
  const current = (b: OwnBook) => books.all.find((own) => own.title === b.title) ?? b

  const isDone = (day: number, s: Session) => week.current?.done.includes(keyOf(day, s)) ?? false

  function setPage(book: OwnBook, event: Event & { currentTarget: HTMLInputElement }) {
    const { value, valueAsNumber } = event.currentTarget
    const page = value === '' || valueAsNumber < 0 ? book.page : Math.min(book.pages ?? MAX_PAGE, Math.round(valueAsNumber))
    books.change(book.title, { page })
    event.currentTarget.value = String(page)
  }
  /** Planned books for which the week is too short */
  const waiting = $derived.by(() => {
    // The next week finds a place for books that were added later
    if (week.current) return []
    const used = new Set(plan.days.flat().flatMap((s) => s.book?.title ?? []))
    return books.all.filter((b) => b.planned && !isFinished(b) && !used.has(b.title))
  })
  /** The first evaluation is still to come */
  const pending = $derived(!profile.current && library.games.some((g) => g.evals))
  const rating = $derived(profile.current?.rating ?? null)
  const theory = $derived(needsTheory(profile.current?.board))
  /** Open puzzles for each topic of the week */
  const topics = $derived(
    new Map(
      [...new Set(plan.days.flat().flatMap((s) => s.topic ?? []))].map((topic) => {
        const list = puzzlesAbout(puzzles.all, topic)
        const { fresh, due } = countsOf(list, training.progress, clock.today)
        return [topic, { list, open: fresh + due }]
      }),
    ),
  )
  const frequent = $derived(plan.frequent && profile.current ? { name: SKILL_NAMES[plan.frequent](), count: profile.current.skills.find((s) => s.skill === plan.frequent)!.count } : null)
  const totals = $derived.by(() => {
    const sums = new Map<Activity, number>()
    for (const s of plan.days.flat()) sums.set(s.activity, (sums.get(s.activity) ?? 0) + s.minutes)
    return [...sums].sort((a, b) => b[1] - a[1])
  })
  /** Tactics gets most of the training time after games because most mistakes are tactical */
  const most = $derived.by(() => {
    const p = profile.current
    if (!p?.mistakes || p.totals.kinds.tactical < Math.max(...Object.values(p.totals.kinds))) return null
    return { name: KIND_NAMES.tactical(), share: (p.totals.kinds.tactical / p.mistakes).toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 0 }) }
  })
  const plays = $derived(totals.some(([a]) => a === 'play'))
  // A week that has started keeps its plan, whatever the hours say
  const gameFrom = $derived(plays || week.current ? null : hoursForGame(hours, MAX_HOURS, days, profile.current, books.all))
  /** A short week has no room for some activities, then the text must not promise them */
  const has = (activity: Activity) => totals.some(([a]) => a === activity)
  const practisesFrequent = $derived(plan.days.flat().some((s) => s.topic && s.topic === plan.frequent))
  const TOO_SHORT = () => t('dafür reicht die Zeit in dieser Woche nicht', 'there is not enough time for it this week')

  const ACTIVITIES: Record<Activity, () => string> = {
    tactics: () => t('Taktik', 'Tactics'),
    own: () => t('Deine Fehler', 'Your mistakes'),
    play: () => t('Lange Partie', 'Long game'),
    review: () => t('Eigene Partien', 'Own games'),
    strategy: () => t('Strategie', 'Strategy'),
    endgame: () => t('Endspiel', 'Endgame'),
    openings: () => t('Eröffnung', 'Openings'),
  }
  const ENDGAMES: Record<EndgameTheme, () => string> = {
    pawnEndgame: () => t('Bauernendspiel', 'Pawn endgame'),
    rookEndgame: () => t('Turmendspiel', 'Rook endgame'),
    bishopEndgame: () => t('Läuferendspiel', 'Bishop endgame'),
    knightEndgame: () => t('Springerendspiel', 'Knight endgame'),
    queenEndgame: () => t('Damenendspiel', 'Queen endgame'),
    queenRookEndgame: () => t('Damen- und Turmendspiel', 'Queen and rook endgame'),
    endgame: () => t('Endspiel', 'Endgame'),
  }
  const level = (f: Focus) => (f.difficulty === 'easier' ? t('Einfacher', 'Easier') : 'Normal')

  const time = (minutes: number) => {
    const h = Math.floor(minutes / 60)
    return [h ? `${h}\u00a0h` : '', minutes % 60 ? `${minutes % 60}\u00a0min` : ''].filter(Boolean).join(' ')
  }

  function text(s: Session): string {
    switch (s.activity) {
      case 'play':
        return [t(`Spiele ${s.clock}, am Brett oder online.`, `Play ${s.clock}, over the board or online.`), plan.habits.length ? `${t('Dein Vorsatz:', 'Your resolution:')} ${HABITS[plan.habits[0]]!()}` : ''].filter(Boolean).join('\n')
      case 'review':
        return t('Geh deine letzte lange Partie erst ohne Engine durch. Sieh dir danach an, wo Stockfish etwas anderes spielt.', 'Go through your last long game without an engine first. Then look where Stockfish plays something else.')
      default:
        return ''
    }
  }

  function reason(f: Focus): string {
    if (plan.aim === 'level') return f.because.map((skill) => abilityName(skill)).join(' · ')
    const parts = f.because.map((skill) => {
      // Right after a reload the week is there before the evaluation
      const result = profile.current?.skills.find((s) => s.skill === skill)
      return result && result.likely !== null ? `${mistakeName(skill)}, ${expected(result)}` : mistakeName(skill)
    })
    return parts.join(' · ')
  }

  function showBooks(event: MouseEvent) {
    event.preventDefault()
    tab = 'books'
    view.go('plan')
  }

  function practise(topic: Skill) {
    void training.start(topics.get(topic)!.list, topic)
    view.go('training')
  }

  function setHours(event: Event & { currentTarget: HTMLInputElement }) {
    const n = event.currentTarget.valueAsNumber
    if (n > 0) {
      hours = Math.min(MAX_HOURS, n)
      writeStored('plan-hours', hours)
    }
    event.currentTarget.value = String(hours)
  }
  function setDays(event: Event & { currentTarget: HTMLSelectElement }) {
    days = Number(event.currentTarget.value)
    writeStored('plan-days', days)
  }
</script>

{#snippet reading(b: OwnBook)}
  {b.page ? t('Lies weiter in', 'Go on with') : t('Beginne mit', 'Start with')} <a href="#plan" onclick={showBooks}>{bookTitle(b.title)}</a>{#if b.page}, {t('ab Seite', 'from page')} {b.page}{/if}.
  {#if b.pages}<span class="note">{t(`Noch ${plural(b.pages - b.page, 'Seite', 'Seiten', '', '')}.`, `${plural(b.pages - b.page, '', '', 'page', 'pages')} left.`)}</span>{/if}
{/snippet}

<section aria-labelledby="plan">
  <h2 id="plan">{t('Dein Wochenplan', 'Your weekly plan')}</h2>
  <div class="tabs" role="group" aria-label={t('Ansicht', 'View')}>
    <button type="button" aria-pressed={tab === 'plan'} onclick={() => (tab = 'plan')}>{t('Plan', 'Plan')}</button>
    <button type="button" aria-pressed={tab === 'books'} onclick={() => (tab = 'books')}>{t('Meine Literatur', 'My books')}{books.all.length ? ` (${books.all.length})` : ''}</button>
    <button type="button" aria-pressed={tab === 'progress'} onclick={() => (tab = 'progress')}>{t('Fortschritt', 'Progress')}</button>
  </div>
  {#if tab === 'books'}
  <OwnBooks />
  {:else if tab === 'progress'}
  <Progress />
  {:else}
  {#if week.current}
  <div class="card week">
    <p>
      <strong>{week.current.done.length === units ? t('Woche geschafft.', 'Week completed.') : Date.now() - week.current.started > WEEK_MS ? t('Die Woche ist um.', 'The week is over.') : t('Deine Woche läuft.', 'Your week is on.')}</strong>
      {t(`${week.current.done.length} von ${plural(units, 'Einheit', 'Einheiten', '', '')} erledigt, ${time(doneMinutes(week.current))}.`, `${week.current.done.length} of ${plural(units, '', '', 'unit', 'units')} done, ${time(doneMinutes(week.current))}.`)}
    </p>
    <progress max={units} value={week.current.done.length} aria-label={t('Erledigt', 'Done')}></progress>
    <div><button type="button" onclick={() => week.finish()}>{t('Woche abschließen', 'Finish the week')}</button></div>
    <p class="note">{t('Bis dahin bleibt der Plan gleich. Neue Partien, andere Stunden und neue Bücher zählen ab der nächsten Woche.', 'Until then the plan stays the same. New games, other hours and new books count from the next week on.')}</p>
  </div>
  {:else}
  <div class="inputs">
    <label>{t('Stunden pro Woche', 'Hours per week')} <input type="number" min="0.5" max={MAX_HOURS} step="0.5" value={hours} onchange={setHours} /></label>
    <label>
      {t('Tage pro Woche', 'Days per week')}
      <select value={days} onchange={setDays}>{#each [1, 2, 3, 4, 5, 6, 7] as n (n)}<option value={n}>{n}</option>{/each}</select>
    </label>
  </div>
  <p class="note">{t('Hak ab, was du erledigt hast. Mit dem ersten Haken beginnt deine Woche.', 'Tick what you have done. Your week begins with the first tick.')}</p>
  {/if}

  {#if plan.focuses.length || plan.habits.length || plan.openings.length || plan.phases.length}
    <p>
      {plan.aim === 'level'
        ? t('Bisher steht keine Schwäche sicher fest. Deshalb übt der Plan, was dich auf das nächste Level bringt:', 'No weakness is certain so far, so the plan works on what takes you to the next level:')
        : t('Der Plan übt vor allem deine Schwächen:', 'The plan mainly works on your weaknesses:')}
    </p>
    <ul class="reasons">
      {#each plan.focuses as f (f.theme)}<li><strong>{THEMES[f.theme]()}</strong> <span class="note">{reason(f)}</span></li>{/each}
      {#each plan.phases as p (p)}<li><strong>{SKILL_NAMES[p]()}</strong> <span class="note">{has(p === 'opening' ? 'openings' : 'endgame') ? t('bekommt mehr Zeit im Plan', 'gets more time in the plan') : TOO_SHORT()}</span></li>{/each}
      {#each plan.openings as o (openingName(o))}<li><strong>{openingName(o)}</strong> <span class="note">{#if !has('openings')}{TOO_SHORT()}{:else if theory}{t('zuerst wiederholen in', 'repeat first in')} <Zugkraft />{:else}{t('nach diesen Partien die Eröffnung mit den Grundregeln vergleichen', 'after these games compare the opening with the principles')}{/if}</span></li>{/each}
      {#each plan.habits as h (h)}<li><strong>{plan.aim === 'level' ? abilityName(h) : mistakeName(h)}</strong> <span class="note">{HABITS[h]!()}</span></li>{/each}
    </ul>
  {:else if pending}
    <p class="note">{t('Deine Partien werden noch ausgewertet. Danach passt sich der Plan an.', 'Your games are still being evaluated. The plan adapts afterwards.')}</p>
  {:else}
    <p>
      {t(
        'Bisher steht keine Schwäche sicher fest. Deshalb ist der Plan ausgewogen und die Taktik gemischt. Mit mehr analysierten Partien wird der Plan genauer.',
        'No weakness is certain so far, so the plan is balanced and the tactics are mixed. The plan gets more precise with more analysed games.',
      )}
    </p>
  {/if}
  {#if frequent}
    <p class="note">
      {t(
        `Dein häufigster Fehler im Mittelspiel ist „${frequent.name}“ (${plural(frequent.count, 'Fall', 'Fälle', '', '')}).`,
        `Your most frequent mistake in the middlegame is “${frequent.name}” (${plural(frequent.count, '', '', 'case', 'cases')}).`,
      )}
      {practisesFrequent ? t('Auch dazu übst du Stellungen aus deinen Partien.', 'You also practise positions from your games for it.') : t('Dafür reicht die Zeit in dieser Woche nicht.', 'There is not enough time for it this week.')}
    </p>
  {/if}
  {#if rating === null && !pending}
    <p class="note">{t('Deine Wertung ist nicht bekannt. Der Plan nimmt eine mittlere Stärke an.', 'Your rating is not known. The plan assumes a medium level.')}</p>
  {/if}

  <ol class="days">
    {#each plan.days as sessions, i (i)}
      <li class="card">
        <h3>{t('Tag', 'Day')} {i + 1} <span class="note">{time(sessions.reduce((sum, s) => sum + s.minutes, 0))}</span></h3>
        <ul>
          {#each sessions as s (s.activity)}
            <li class={{ done: isDone(i, s) }}>
              <label class="tick"><input type="checkbox" checked={isDone(i, s)} aria-label={t(`${ACTIVITIES[s.activity]()} an Tag ${i + 1} erledigt`, `${ACTIVITIES[s.activity]()} on day ${i + 1} done`)} onchange={() => week.toggle(plan, i, s)} /><strong>{ACTIVITIES[s.activity]()}</strong></label> <span class="note">{time(s.minutes)}</span><br />
              {#if s.book}{@render reading(current(s.book))}{#if s.focus || s.activity === 'endgame' || s.activity === 'openings'}<br />{t('Danach:', 'Then:')}{/if}{/if}
              {#if s.focus}
                {t('Lichess-Aufgaben', 'Lichess puzzles')} <a href="https://lichess.org/training/{s.focus.theme}" target="_blank" rel="noreferrer">{THEMES[s.focus.theme]()}</a>, {t('Schwierigkeitsgrad', 'difficulty')} {t('„', '“')}{level(s.focus)}{t('“', '”')}.
              {:else if s.topic}
                {topicName(s.topic)}<br />
                {#if topics.get(s.topic)?.open}
                  <button type="button" class="start" onclick={() => practise(s.topic!)}>{t('Runde starten', 'Start a round')}</button> <span class="note">{topics.get(s.topic)!.open.toLocaleString(locale())} {t('offen', 'open')}</span>
                {:else}<span class="note">{t('Dazu ist heute nichts offen. Übe gemischt unter „Deine Fehler als Aufgaben“.', 'Nothing is open for this today. Practise mixed under “Your mistakes as puzzles”.')}</span>{/if}
              {:else if s.activity === 'endgame'}
                {t('Lichess-Aufgaben', 'Lichess puzzles')} <a href="https://lichess.org/training/{plan.endgame}" target="_blank" rel="noreferrer">{ENDGAMES[plan.endgame]()}</a>.
              {:else if s.activity === 'openings'}
                {#if theory}
                  {t('Wiederhole dein Repertoire mit', 'Repeat your repertoire with')} <Zugkraft />{#if plan.openings.length}, {t('zuerst', 'first')} {openingName(plan.openings[0])}{/if}.
                  <span class="note">{t('Es wiederholt jeden Zug in wachsenden Abständen, bis er sitzt.', 'It repeats each move at growing intervals until you know it.')}</span>
                {:else}
                  {PRINCIPLES()} <span class="note">{t(`Züge auswendig zu lernen lohnt sich erst ab etwa ${THEORY_FROM}.`, `Learning moves by heart only pays from about ${THEORY_FROM} on.`)}</span>
                {/if}
              {:else}<span class="text">{text(s)}</span>{/if}
              {#if s.book && isDone(i, s) && books.has(s.book.title)}<label class="page">{t('Jetzt auf Seite', 'Now on page')} <input type="number" min="0" max={current(s.book).pages ?? MAX_PAGE} value={current(s.book).page} onchange={(e) => setPage(current(s.book!), e)} /></label>{/if}
            </li>
          {/each}
        </ul>
      </li>
    {/each}
  </ol>

  <p class="note">{t('Zusammen', 'In total')}: {totals.map(([a, minutes]) => `${ACTIVITIES[a]()} ${time(minutes)}`).join(' · ')}</p>
  {#if waiting.length}
    <p class="note">{t('Dafür reicht die Zeit in dieser Woche nicht:', 'There is not enough time this week for:')} {waiting.map((b) => bookTitle(b.title)).join(' · ')}. {t('Plane mehr Stunden ein oder nimm ein anderes Buch zum selben Thema aus dem Plan.', 'Plan more hours or take another book about the same topic out of the plan.')}</p>
  {/if}
  {#if !plays}
    <p class="note">{t('Für eine lange Partie reicht die Zeit nicht.', 'There is not enough time for a long game.')}{#if gameFrom !== null}{' '}{t(`Ab ${gameFrom.toLocaleString(locale())} Stunden pro Woche an ${plural(days, 'Tag', 'Tagen', '', '')} kommt eine dazu.`, `From ${gameFrom.toLocaleString(locale())} hours per week on ${plural(days, '', '', 'day', 'days')} on one is added.`)}{/if}</p>
  {/if}

  <details>
    <summary>{t('So entsteht der Plan', 'How the plan is made')}</summary>
    <p>
      {t(
        'Die Grundaufteilung ist eine Faustregel: 35 % lange Partien, 25 % Taktik, je 10 % deine Fehler als Aufgaben, eigene Partien, Endspiel und Eröffnung. Deine gemessenen Schwächen verschieben Zeit vom Spielen zum passenden Bereich, je 5 % und zusammen höchstens 15 %.',
        'The basic split is a rule of thumb: 35% long games, 25% tactics, 10% each for your mistakes as puzzles, own games, endgame and openings. Your measured weaknesses move time from playing to the matching area, 5% each and 15% in total at most.',
      )}
    </p>
    <p>
      {t(
        'Auf zwei Einheiten zu Schwächen folgt eine gemischte, denn in der Partie sagt dir niemand, welches Muster kommt. Bei großen Schwächen beginnst du mit „Einfacher“. Löst du dort neun von zehn Aufgaben, stell auf „Normal“.',
        'After two units on weaknesses comes a mixed one, because in a game nobody tells you which pattern is next. For large weaknesses you start with “Easier”. Once you solve nine out of ten puzzles there, switch to “Normal”.',
      )}
    </p>
    <p>
      {t(
        'Deine Bücher kommen dort vor, wo ihr Thema passt. Ein Taktikbuch wechselt sich mit den Lichess-Aufgaben zu deinen Schwächen ab. Ein Strategiebuch bekommt 10 % der Zeit, je zur Hälfte von Partien und Taktik.',
        'Your books appear where their topic fits. A tactics book takes turns with the Lichess puzzles for your weaknesses. A book about strategy gets 10% of the time, one half from games and one from tactics.',
      )}
    </p>
    {#if most}
      <p>
        {t(
          `Die meisten deiner Fehler sind vom Typ „${most.name}“ (${most.share}). Das gilt auch für andere Spieler. Deshalb bekommt dieser Bereich unabhängig von deinen Schwächen viel Zeit.`,
          `Most of your mistakes are of the type “${most.name}” (${most.share}). That is true for other players as well. So this area gets much time whatever your weaknesses are.`,
        )}
      </p>
    {/if}
  </details>
  {/if}
</section>

<style>
  .inputs { display: flex; flex-wrap: wrap; gap: 1rem; margin-bottom: 0.8rem; }
  .inputs label { display: grid; gap: 0.25rem; font-size: 0.9rem; color: var(--text-dim); }
  .inputs input, .inputs select { width: 9rem; font-size: 1rem; color: var(--text); }
  .reasons { margin: 0.5rem 0 1rem; padding-left: 1.2rem; display: grid; gap: 0.6rem; max-width: 70ch; }
  .reasons .note { display: block; }
  .text { white-space: pre-line; }
  .days { list-style: none; padding: 0; margin: 1rem 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(14.375rem, 1fr)); gap: 1rem; }
  .days .card { align-content: start; }
  .days ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem; font-size: 0.95rem; }
  /* The text stands below the name of the session and not below its box */
  .days ul > li { padding-left: 1.6rem; }
  .days h3 { margin: 0; }
  .tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1rem; }
  .tabs button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .week { margin-bottom: 1rem; max-width: 40rem; }
  .week progress { width: 100%; height: 0.5rem; accent-color: var(--accent); }
  .days .tick { display: inline; color: inherit; font-size: inherit; cursor: pointer; }
  .tick input { accent-color: var(--accent); margin: 0 0.55rem 0 -1.6rem; vertical-align: -0.15rem; }
  .done > .tick strong { color: var(--good); }
  .days .page { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.3rem; }
  .page input { width: 6rem; padding: 0.25rem 0.5rem; color: var(--text); }
  .start + .note { white-space: nowrap; }
  .start { padding: 0.25rem 0.6rem; margin-top: 0.3rem; }
  a, summary { color: var(--accent); }
  summary { cursor: pointer; }
</style>

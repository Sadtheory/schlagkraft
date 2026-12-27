<script lang="ts">
  import type { Skill } from '../analysis/skills'
  import { buildPlan, type Activity, type EndgameTheme, type Focus, type Session } from '../plan/plan'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { countsOf } from '../training/puzzles'
  import { puzzlesAbout } from '../training/topics'
  import { readStored, writeStored } from '../state/stored'
  import { HABITS, THEMES } from './advice'
  import { KIND_NAMES, nameAs, openingName, SKILL_NAMES, topicName } from './names'
  import { compared } from './rates'

  const MAX_HOURS = 40
  let hours = $state(readStored('plan-hours', 4))
  let days = $state(readStored('plan-days', 4))

  const plan = $derived(buildPlan(hours, days, profile.current))
  /** The first evaluation is still to come */
  const pending = $derived(!profile.current && library.games.some((g) => g.evals))
  const rating = $derived(profile.current?.rating ?? null)
  /** Open puzzles for each topic of the week */
  const topics = $derived(
    new Map(
      [...new Set(plan.days.flat().flatMap((s) => s.topic ?? []))].map((topic) => {
        const list = puzzlesAbout(puzzles.all, topic)
        const { fresh, due } = countsOf(list, training.progress, Date.now())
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

  const ACTIVITIES: Record<Activity, () => string> = {
    tactics: () => t('Taktik', 'Tactics'),
    own: () => t('Deine Fehler', 'Your mistakes'),
    play: () => t('Lange Partie', 'Long game'),
    review: () => t('Eigene Partien', 'Own games'),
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
    return [h ? `${h} h` : '', minutes % 60 ? `${minutes % 60} min` : ''].filter(Boolean).join(' ')
  }

  function text(s: Session): string {
    switch (s.activity) {
      case 'play':
        return [t(`Spiele ${s.clock}, am Brett oder online.`, `Play ${s.clock}, over the board or online.`), plan.habits.length ? `${t('Dein Vorsatz:', 'Your resolution:')} ${HABITS[plan.habits[0]]!()}` : ''].join(' ')
      case 'review':
        return t('Geh deine letzte lange Partie erst ohne Engine durch. Sieh dir danach an, wo Stockfish etwas anderes spielt.', 'Go through your last long game without an engine first. Then look where Stockfish plays something else.')
      default:
        return ''
    }
  }

  function reason(f: Focus): string {
    if (plan.aim === 'level') return f.because.map((skill) => SKILL_NAMES[skill]()).join(' · ')
    const parts = f.because.map((skill) => {
      const ratio = profile.current!.skills.find((s) => s.skill === skill)!.ratio!
      return `${nameAs(skill, 'weakness')}, ${compared(ratio)}`
    })
    return parts.join(' · ')
  }

  function practise(topic: Skill) {
    void training.start(topics.get(topic)!.list, topic)
    document.getElementById('training')?.scrollIntoView({ block: 'start' })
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

<section aria-labelledby="plan">
  <h2 id="plan">{t('Dein Wochenplan', 'Your weekly plan')}</h2>
  <div class="inputs">
    <label>{t('Stunden pro Woche', 'Hours per week')} <input type="number" min="0.5" max={MAX_HOURS} step="0.5" value={hours} onchange={setHours} /></label>
    <label>
      {t('Tage pro Woche', 'Days per week')}
      <select value={days} onchange={setDays}>{#each [1, 2, 3, 4, 5, 6, 7] as n (n)}<option value={n}>{n}</option>{/each}</select>
    </label>
  </div>

  {#if plan.focuses.length || plan.habits.length || plan.openings.length || plan.phases.length}
    <p>
      {plan.aim === 'level'
        ? t('Bisher steht keine Schwäche sicher fest. Deshalb übt der Plan, was dich auf das nächste Level bringt:', 'No weakness is certain so far, so the plan works on what takes you to the next level:')
        : t('Der Plan übt vor allem deine Schwächen:', 'The plan mainly works on your weaknesses:')}
    </p>
    <ul class="reasons">
      {#each plan.focuses as f (f.theme)}<li><strong>{THEMES[f.theme]()}</strong> <span class="note">{reason(f)}</span></li>{/each}
      {#each plan.phases as p (p)}<li><strong>{SKILL_NAMES[p]()}</strong> <span class="note">{t('bekommt mehr Zeit im Plan', 'gets more time in the plan')}</span></li>{/each}
      {#each plan.openings as o (openingName(o))}<li><strong>{openingName(o)}</strong> <span class="note">{t('in Zugkraft zuerst wiederholen', 'repeat first in Zugkraft')}</span></li>{/each}
      {#each plan.habits as h (h)}<li><strong>{plan.aim === 'level' ? SKILL_NAMES[h]() : nameAs(h, 'weakness')}</strong> <span class="note">{HABITS[h]!()}</span></li>{/each}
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
        `Dein häufigster Fehler im Mittelspiel ist „${frequent.name}“ (${plural(frequent.count, 'Fall', 'Fälle', '', '')}). Auch dazu übst du Stellungen aus deinen Partien.`,
        `Your most frequent mistake in the middlegame is “${frequent.name}” (${plural(frequent.count, '', '', 'case', 'cases')}). You also practise positions from your games for it.`,
      )}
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
            <li>
              <strong>{ACTIVITIES[s.activity]()}</strong> <span class="note">{time(s.minutes)}</span><br />
              {#if s.focus}
                {t('Lichess-Aufgaben', 'Lichess puzzles')} <a href="https://lichess.org/training/{s.focus.theme}" target="_blank" rel="noreferrer">{THEMES[s.focus.theme]()}</a>, {t('Schwierigkeitsgrad', 'difficulty')} {t('„', '“')}{level(s.focus)}{t('“', '”')}.
              {:else if s.topic}
                {topicName(s.topic)}<br />
                {#if topics.get(s.topic)?.open}
                  <button type="button" class="start" onclick={() => practise(s.topic!)}>{t('Runde starten', 'Start a round')}</button> <span class="note">{topics.get(s.topic)!.open.toLocaleString(locale())} {t('offen', 'open')}</span>
                {:else}<span class="note">{t('Dazu ist heute nichts offen. Übe gemischt unter „Deine Fehler als Aufgaben“.', 'Nothing is open for this today. Practise mixed under “Your mistakes as puzzles”.')}</span>{/if}
              {:else if s.activity === 'endgame'}
                {t('Lichess-Aufgaben', 'Lichess puzzles')} <a href="https://lichess.org/training/{plan.endgame}" target="_blank" rel="noreferrer">{ENDGAMES[plan.endgame]()}</a> {t('oder dein Endspielbuch.', 'or your endgame book.')}
              {:else if s.activity === 'openings'}
                {t('Wiederhole dein Repertoire mit', 'Repeat your repertoire with')} <a href="https://github.com/Sadtheory/zugkraft" target="_blank" rel="noreferrer">Zugkraft</a>{#if plan.openings.length}, {t('zuerst', 'first')} {openingName(plan.openings[0])}{/if}.
              {:else}{text(s)}{/if}
            </li>
          {/each}
        </ul>
      </li>
    {/each}
  </ol>

  <p class="note">{t('Zusammen', 'In total')}: {totals.map(([a, minutes]) => `${ACTIVITIES[a]()} ${time(minutes)}`).join(' · ')}</p>
  {#if !plays}
    <p class="note">{t('Für eine lange Partie reicht die Zeit pro Tag nicht. Plane mindestens 30 Minuten an jedem Tag ein, dann kommt eine dazu.', 'There is not enough time per day for a long game. With at least 30 minutes on every day one is added.')}</p>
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
    {#if most}
      <p>
        {t(
          `Die meisten deiner Fehler sind vom Typ „${most.name}“ (${most.share}). Das gilt auch für andere Spieler. Deshalb bekommt dieser Bereich unabhängig von deinen Schwächen viel Zeit.`,
          `Most of your mistakes are of the type “${most.name}” (${most.share}). That is true for other players as well. So this area gets much time whatever your weaknesses are.`,
        )}
      </p>
    {/if}
  </details>
</section>

<style>
  .inputs { display: flex; flex-wrap: wrap; gap: 1rem; margin-bottom: 0.8rem; }
  .inputs label { display: grid; gap: 0.25rem; font-size: 0.85rem; color: var(--text-dim); }
  .inputs input, .inputs select { width: 9rem; font-size: 1rem; color: var(--text); }
  .reasons { margin: 0.3rem 0 0.8rem; padding-left: 1.2rem; }
  .days { list-style: none; padding: 0; margin: 1rem 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 1rem; }
  .days .card { align-content: start; }
  .days ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.7rem; font-size: 0.9rem; }
  .days h3 { margin: 0; }
  .start { padding: 0.25rem 0.6rem; margin-top: 0.3rem; }
  a, summary { color: var(--accent); }
  summary { cursor: pointer; }
</style>

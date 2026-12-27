<script lang="ts">
  import { toBoard } from '../analysis/reference'
  import { materialFor, topicFor, type Material, type Topic } from '../plan/material'
  import type { Skill } from '../analysis/skills'
  import { buildPlan, type Activity, type EndgameTheme, type Focus, type Session, type Theme } from '../plan/plan'
  import { language, locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { countsOf } from '../training/puzzles'
  import { puzzlesAbout } from '../training/topics'
  import { readStored, writeStored } from '../state/stored'
  import { KIND_NAMES, nameAs, openingName, SKILL_NAMES, topicName } from './names'
  import { compared } from './rates'

  const MAX_HOURS = 40
  let hours = $state(readStored('plan-hours', 4))
  let days = $state(readStored('plan-days', 4))

  const plan = $derived(buildPlan(hours, days, profile.current))
  /** The first evaluation is still to come */
  const pending = $derived(!profile.current && library.games.some((g) => g.evals))
  const rating = $derived(profile.current?.rating ?? null)
  const readings = $derived([...new Set(plan.habits.flatMap((h) => topicFor(h) ?? []))])
  const material = $derived(materialFor(toBoard(rating ?? 1500), language.current, readings))
  /** One for each topic, the weaknesses first */
  const firstBooks = $derived([...new Set([...readings, 'tactics' as const, 'endgame' as const].flatMap((topic) => material.find((m) => m.topics.includes(topic)) ?? []))])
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
  // The same words as on Lichess
  const THEMES: Record<Theme, () => string> = {
    mateIn1: () => t('Matt in 1', 'Mate in 1'),
    mateIn2: () => t('Matt in 2', 'Mate in 2'),
    mateIn3: () => t('Matt in 3', 'Mate in 3'),
    hangingPiece: () => t('Hängende Figur', 'Hanging piece'),
    fork: () => t('Gabel', 'Fork'),
    defensiveMove: () => t('Verteidigungszug', 'Defensive move'),
    kingsideAttack: () => t('Angriff auf den Königsflügel', 'Kingside attack'),
    pin: () => t('Fesselung', 'Pin'),
    discoveredAttack: () => t('Abzugsangriff', 'Discovered attack'),
    capturingDefender: () => t('Verteidiger schlagen', 'Capture the defender'),
    sacrifice: () => t('Opfer', 'Sacrifice'),
    intermezzo: () => t('Zwischenzug', 'Intermezzo'),
    mix: () => t('Gesunder Mix', 'Healthy mix'),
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
  const HABITS: Partial<Record<Skill, () => string>> = {
    timeTrouble: () => t('Spiele mit Zuschlag pro Zug. Versuche, nach 20 Zügen noch die Hälfte der Zeit zu haben.', 'Play with an increment. Try to have half of your time left after 20 moves.'),
    hasty: () => t('Sieh vor jedem Zug nach, was der Gegner danach schlagen oder mit Schach angreifen kann. Auch wenn der Zug klar scheint.', 'Before each move check what the opponent can capture or check afterwards, even if the move seems obvious.'),
    wastedWin: () => t('Spiele deine gewonnenen Stellungen aus den Beispielen gegen den Computer zu Ende.', 'Play the won positions from your examples to the end against the computer.'),
    middlegame: () => t('Suche in deinen Beispielen die Stelle, an der dein Plan schiefging, und schreib den besseren Plan in einem Satz auf.', 'Find the moment in your examples where your plan went wrong and write down the better plan in one sentence.'),
    quiet: () => t('Frag dich in ruhigen Stellungen vor jedem Zug, welche deiner Figuren am schlechtesten steht, und verbessere sie.', 'In quiet positions ask yourself before each move which of your pieces is placed worst, and improve it.'),
    transition: () => t('Prüfe vor jedem Damentausch, ob das Endspiel danach für dich gut ist.', 'Before each queen trade check whether the endgame after it is good for you.'),
    positionalMistake: () => t('Schreib zu drei Beispielen auf, was der bessere Zug für deine Stellung getan hätte.', 'For three examples write down what the better move would have done for your position.'),
    badTrade: () => t('Frag dich vor jedem Abtausch, wessen Figur gerade mehr leistet.', 'Before each trade ask yourself whose piece is doing more.'),
    bishopForKnight: () => t('Frag dich, für wen das Ungleichgewicht danach besser ist. Behalte den Läufer, wenn die Stellung offen ist oder er eine wichtige Linie hält.', 'Ask yourself who gains from the imbalance. Keep the bishop if the position is open or if it holds an important diagonal.'),
    knightForBishop: () => t('Prüfe, ob dein Springer auf seinem Feld mehr leistet als der Läufer, den du dafür bekommst.', 'Check whether your knight does more on its square than the bishop you get for it.'),
    minorTrade: () => t('Tausche Leichtfiguren vor allem, wenn du damit die aktivere Figur des Gegners loswirst.', 'Trade minor pieces mainly when it removes the more active piece of your opponent.'),
    rookTrade: () => t('Prüfe vor jedem Turmtausch, wem danach die offene Linie gehört.', 'Before each rook trade check who controls the open file afterwards.'),
    queenTrade: () => t('Prüfe vor jedem Damentausch, ob das Endspiel danach für dich gut ist.', 'Before each queen trade check whether the endgame after it is good for you.'),
    badPawnMove: () => t('Sieh vor jedem Bauernzug nach, welche Felder er dauerhaft schwächt. Bauern ziehen nicht zurück.', 'Before each pawn move check which squares it weakens for good. Pawns do not move back.'),
    missedPlan: () => t('Nimm dir pro Woche drei Beispiele vor. Nenne deine schlechteste Figur und ihr bestes Feld, bevor du die Lösung ansiehst.', 'Take three examples per week. Name your worst piece and its best square before you look at the solution.'),
    missedLever: () => t('Suche nach der Eröffnung alle Bauernzüge, die einen gegnerischen Bauern angreifen, und plane einen davon ein.', 'After the opening find all pawn moves that attack an enemy pawn and prepare one of them.'),
    badLever: () => t('Prüfe vor einem Bauernhebel, wer von den offenen Linien danach mehr hat.', 'Before a pawn lever check who gains more from the lines it opens.'),
    missedPawnPush: () => t('Frag dich, ob ein Bauer Raum gewinnen oder ein wichtiges Feld decken kann.', 'Ask yourself whether a pawn can gain space or cover an important square.'),
    missedFile: () => t('Sieh nach jedem Bauerntausch nach, welche Linie offen ist, und stell einen Turm darauf.', 'After each pawn trade check which file is open and put a rook on it.'),
    missedOutpost: () => t('Suche Felder, die kein gegnerischer Bauer mehr angreifen kann, und bring einen Springer dorthin.', 'Look for squares no enemy pawn can attack any more and bring a knight there.'),
    missedTrade: () => t('Prüfe bei jedem möglichen Abtausch, ob du damit die beste Figur des Gegners loswirst.', 'For each possible trade check whether it removes the best piece of your opponent.'),
    weakenedPawns: () => t('Prüfe vor jedem Schlagen mit einem Bauern, ob er danach noch von einem anderen gedeckt werden kann.', 'Before each capture with a pawn check whether another pawn can still protect it afterwards.'),
    weakenedKing: () => t('Zieh die Bauern vor deinem König nur, wenn du einen konkreten Grund nennen kannst.', 'Move the pawns in front of your king only if you can name a concrete reason.'),
    development: () => t('Bring in der Eröffnung erst jede Leichtfigur einmal ins Spiel, bevor du eine zweimal ziehst.', 'In the opening bring out each minor piece once before you move one twice.'),
    kingInCentre: () => t('Rochiere möglichst bis Zug 8.', 'Try to castle by move 8.'),
    centrePawns: () => t('Prüfe vor jedem Zug eines Zentrumsbauern, was nach dem Schlagen passiert.', 'Before you move a centre pawn check what happens after a capture.'),
    flankPawns: () => t('Zieh Flügelbauern in der Eröffnung nur mit einem klaren Grund.', 'Move flank pawns in the opening only for a clear reason.'),
    inBook: () => t('Wiederhole die ersten Züge deiner Eröffnungen, bis sie ohne Nachdenken sitzen.', 'Repeat the first moves of your openings until you know them without thinking.'),
    afterBook: () => t('Lerne zu jeder Eröffnung auch den Plan danach und nicht nur die Züge.', 'For each opening also learn the plan that follows, not only the moves.'),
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

  const TOPICS: Record<Topic, () => string> = {
    tactics: () => t('Taktik', 'Tactics'),
    endgame: () => t('Endspiel', 'Endgame'),
    trades: () => t('Abtausch', 'Trades'),
    strategy: () => t('Strategie', 'Strategy'),
  }
  const languageOf = (m: Material) => (m.language === 'both' ? t('Deutsch und Englisch', 'German and English') : m.language === 'de' ? t('Deutsch', 'German') : t('Englisch', 'English'))
</script>

{#snippet books(list: Material[])}
  <ul class="material">
    {#each list as m (m.title)}
      <li>
        {#if m.url}<a href={m.url} target="_blank" rel="noreferrer">{m.title}</a>{:else}<strong>{m.title}</strong>{/if}, {m.author}{#if m.published}, {m.published}{/if}
        <span class="note">{m.topics.map((topic) => TOPICS[topic]()).join(t(' und ', ' and '))} · {languageOf(m)}{m.kind === 'course' ? ` · ${t('kostenlos', 'free')}` : ''}</span>
        {#if m.topics.some((topic) => readings.includes(topic))}<span class="strength">{t('passt zu deiner Schwäche', 'fits your weakness')}</span>{/if}
      </li>
    {/each}
  </ul>
{/snippet}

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
    <p>{t('Der Plan übt vor allem deine Schwächen:', 'The plan mainly works on your weaknesses:')}</p>
    <ul class="reasons">
      {#each plan.focuses as f (f.theme)}<li><strong>{THEMES[f.theme]()}</strong> <span class="note">{reason(f)}</span></li>{/each}
      {#each plan.phases as p (p)}<li><strong>{SKILL_NAMES[p]()}</strong> <span class="note">{t('bekommt mehr Zeit im Plan', 'gets more time in the plan')}</span></li>{/each}
      {#each plan.openings as o (openingName(o))}<li><strong>{openingName(o)}</strong> <span class="note">{t('in Zugkraft zuerst wiederholen', 'repeat first in Zugkraft')}</span></li>{/each}
      {#each plan.habits as h (h)}<li><strong>{nameAs(h, 'weakness')}</strong> <span class="note">{HABITS[h]!()}</span></li>{/each}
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

  <h3>{t('Bücher und Kurse', 'Books and courses')}</h3>
  <p class="note">{t(`Passend zu deiner Stärke. Ein Buch pro Thema reicht. Die Einstufung ist unsere grobe Schätzung.`, 'Suited to your level. One book per topic is enough. The levels are our rough estimate.')}</p>
  {@render books(firstBooks)}
  {#if material.length > firstBooks.length}
    <details class="rest">
      <summary>{t(`${material.length - firstBooks.length} weitere`, `${material.length - firstBooks.length} more`)}</summary>
      {@render books(material.filter((m) => !firstBooks.includes(m)))}
    </details>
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
  .material { padding-left: 1.2rem; display: grid; gap: 0.3rem; font-size: 0.9rem; }
  .days h3 { margin: 0; }
  .start { padding: 0.25rem 0.6rem; margin-top: 0.3rem; }
  .strength { font-size: 0.85rem; color: var(--good); }
  section > h3 { margin-top: 1.4rem; }
  a, summary { color: var(--accent); }
  summary { cursor: pointer; }
</style>

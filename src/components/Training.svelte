<script lang="ts">
  import { clock } from '../state/clock.svelte'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { countsOf, ROUND, type Group } from '../training/puzzles'
  import { puzzlesAbout } from '../training/topics'
  import Board from './Board.svelte'
  import { linkTo, moveNumber, san } from './moves'
  import { KIND_NAMES, openingName, SKILL_NAMES, topicName } from './names'

  /** After a round about one topic the next one is about the same */
  const pool = $derived(training.topic ? puzzlesAbout(puzzles.all, training.topic, training.opening?.ids) : puzzles.all)
  const topic = $derived(training.topic && [topicName(training.topic), training.opening && openingName(training.opening)].filter(Boolean).join(', '))
  const counts = $derived(countsOf(pool, training.progress, clock.today))
  const open = $derived(Math.min(ROUND, counts.fresh + counts.due))

  const PLACES: Record<Group, () => string> = {
    board: () => t('Am Brett', 'Over the board'),
    classical: () => t('Klassische Partie online', 'Classical game online'),
    rapid: () => t('Schnellschach online', 'Rapid game online'),
    other: () => t('Blitz und andere online', 'Blitz and others online'),
  }

  const task = $derived(training.task)
  const game = $derived(task?.puzzle.game)
  const error = $derived(task?.puzzle.error)
  const done = $derived(training.phase === 'solved' || training.phase === 'shown')
  const right = $derived(training.results.filter(Boolean).length)
  const white = $derived(game?.color === 'white')
  const context = $derived(
    task && [PLACES[task.puzzle.group](), game!.playedAt === null ? '' : new Date(game!.playedAt).toLocaleDateString(locale()), `${t('gegen', 'against')} ${game!.opponent}`, training.repeated && t('Wiederholung', 'Repetition')].filter(Boolean).join(' · '),
  )
  const again = $derived(training.answer?.uci === task?.played.uci)
</script>

{#snippet starter(text: string)}
  <button type="button" class="primary" disabled={!open || !training.ready} onclick={() => training.start(pool, training.topic, training.opening)}>{text}</button>
{/snippet}

{#if puzzles.all.length}
  <section aria-labelledby="training">
    <h2 id="training">{t('Deine Fehler als Aufgaben', 'Your mistakes as puzzles')}</h2>
    {#if training.phase === 'idle' || training.phase === 'failed' || training.phase === 'finished'}
      {#if training.phase === 'finished'}
        <p role="status"><strong>{t(`${right} von ${training.results.length} beim ersten Versuch gelöst.`, `${right} of ${training.results.length} solved at the first try.`)}</strong> {right < training.results.length ? t('Die anderen kommen morgen wieder.', 'The others return tomorrow.') : ''}</p>
      {:else if training.phase === 'failed'}
        <p class="bad" role="alert">{t('Stockfish antwortet nicht. Starte die Runde noch einmal oder lade die Seite neu.', 'Stockfish does not answer. Start the round again or reload the page.')}</p>
      {:else}
        <p>{t('Du siehst Stellungen aus deinen Partien, in denen du einen Fehler gemacht hast. Finde einen besseren Zug.', 'You see positions from your games in which you made a mistake. Find a better move.')}</p>
      {/if}
      <p class="note">
        {#if training.topic}{topic}:{' '}{/if}{plural(counts.fresh, 'neue Aufgabe', 'neue Aufgaben', 'new puzzle', 'new puzzles')} · {plural(counts.due, 'Wiederholung', 'Wiederholungen', 'repetition', 'repetitions')} {t('fällig', 'due')} · {counts.learned.toLocaleString(locale())} {t('gelernt', 'learned')}
      </p>
      {#if open}
        <div class="row">
          {@render starter(training.phase === 'finished' ? t(`Noch ${open} Aufgaben`, `${open} more puzzles`) : t(`${plural(open, 'Aufgabe', 'Aufgaben', '', '')} starten`, `Start ${plural(open, '', '', 'puzzle', 'puzzles')}`))}
          {#if training.phase === 'finished'}<button type="button" onclick={() => training.close()}>{t('Fertig', 'Done')}</button>{/if}
        </div>
      {:else}
        <p>{t('Für heute ist alles geübt.', 'Everything is done for today.')}</p>
      {/if}
      <details>
        <summary>{t('So werden die Aufgaben gewählt', 'How the puzzles are chosen')}</summary>
        <p>
          {t(
            'Von zehn Aufgaben kommen vier aus Partien am Brett, drei aus klassischen Partien, zwei aus Schnellschach und eine aus Blitz und allem anderen. Fehlt eine Art, füllen die anderen auf. Große Fehler kommen eher dran. Fehler in Blitz und Bullet mit weniger als 10 Sekunden auf der Uhr bleiben weg.',
            'Of ten puzzles four come from games over the board, three from classical games, two from rapid and one from blitz and everything else. If one kind is missing, the others fill up. Large mistakes are more likely. Mistakes in blitz and bullet with less than 10 seconds on the clock are left out.',
          )}
        </p>
        <p>
          {t(
            'Stockfish prüft deinen Zug. Richtig ist jeder Zug, der weniger als 8 Prozentpunkte Gewinnchance kostet. Es zählt der erste Versuch. Was du falsch hast, kommt am nächsten Tag wieder, danach nach 3, 7, 21, 60 und 180 Tagen. Was du sofort löst, kommt erst nach 21 Tagen wieder.',
            'Stockfish checks your move. Every move that costs less than 8 percentage points of winning chances is right. The first try counts. What you get wrong returns the next day, then after 3, 7, 21, 60 and 180 days. What you solve at once returns after 21 days.',
          )}
        </p>
      </details>
    {:else}
      <div class="round">
        <div class="board">
          {#if task}
            <Board
              fen={task.fen} flipped={!white} label={t('Stellung aus deiner Partie. Pfeiltasten bewegen die Markierung, die Eingabetaste wählt.', 'Position from your game. Arrow keys move the marker, Enter selects.')}
              onmove={training.phase === 'solving' ? (uci) => training.try(uci) : undefined}
              better={done ? task.bestMove : undefined} played={done ? task.played.move : undefined}
            />
          {:else}<div class="empty"></div>{/if}
        </div>
        <div class="side">
          <div class="head">
            <strong>{t(`Aufgabe ${training.number} von ${training.size}`, `Puzzle ${training.number} of ${training.size}`)}</strong>
            <button type="button" class="link" onclick={() => training.close()}>{t('Beenden', 'Quit')}</button>
          </div>
          {#if task && game && error}
            <p class="note">{context}</p>
            {#if training.topic}<p class="note">{t('Thema', 'Topic')}: {topic}</p>{/if}
            <p>
              {white ? t('Du bist mit Weiß am Zug.', 'You are White and it is your move.') : t('Du bist mit Schwarz am Zug.', 'You are Black and it is your move.')}
              {task.mate ? t('Finde das erzwungene Matt.', 'Find the forced mate.') : t('Finde einen guten Zug.', 'Find a good move.')}
            </p>
            <div role="status">
              {#if training.phase === 'checking'}<p class="note">{t('Stockfish prüft deinen Zug …', 'Stockfish checks your move …')}</p>
              {:else if training.phase === 'solved'}
                <p><strong class="good">{t('Richtig!', 'Right!')}</strong> {san(training.answer!.move)}{#if training.answer!.move !== task.bestMove}. {t('Stockfish spielt', 'Stockfish plays')} {san(task.bestMove)}.{/if}</p>
              {:else if training.phase === 'shown'}
                <p><strong>{t('Lösung', 'Solution')}:</strong> {moveNumber(error.ply)}&nbsp;{san(task.bestMove)}</p>
              {:else if training.answer}
                <p>
                  <strong class="bad">{san(training.answer.move)} {t('ist nicht gut genug.', 'is not good enough.')}</strong>
                  {#if again}{t('Das hast du auch in der Partie gespielt.', 'You played this in the game as well.')}{/if}
                  {#if training.answer.reply}{t('Der Gegner antwortet mit', 'The opponent answers with')} {san(training.answer.reply)}.{/if}
                </p>
                <p class="note">{t('Versuch es noch einmal.', 'Try again.')}</p>
              {/if}
            </div>
            {#if done}
              <p class="note">
                {t('In der Partie', 'In the game')}: {moveNumber(error.ply)}&nbsp;{san(task.played.move)}{#if task.played.reply}, {t('darauf ist stark', 'the strong answer is')} {san(task.played.reply)}{/if}<br />
                {t('Art des Fehlers', 'Kind of mistake')}: {error.motif ? SKILL_NAMES[error.motif]() : KIND_NAMES[error.kind]()}<br />
                {t('Grün: der beste Zug. Rot: dein Zug in der Partie.', 'Green: the best move. Red: your move in the game.')}
              </p>
              <div class="row">
                <button type="button" class="primary" onclick={() => training.next()}>{training.results.length < training.size ? t('Nächste Aufgabe', 'Next puzzle') : t('Zum Ergebnis', 'To the result')}</button>
                {#if game.url}<a class="button" href={linkTo(game, error.ply)} target="_blank" rel="noreferrer">{t('Zur Partie', 'Open the game')}</a>{/if}
              </div>
            {:else}
              <div class="row"><button type="button" disabled={training.phase !== 'solving'} onclick={() => training.show()}>{t('Lösung zeigen', 'Show the solution')}</button></div>
            {/if}
          {:else}<p class="note" role="status">{t('Die Aufgabe wird vorbereitet …', 'Preparing the puzzle …')}</p>{/if}
        </div>
      </div>
    {/if}
  </section>
{/if}

<style>
  .round { display: grid; grid-template-columns: minmax(0, 28.75rem) minmax(0, 1fr); gap: 1.2rem; align-items: start; --board: 28.75rem; }
  .empty { aspect-ratio: 1; background: var(--surface); border-radius: 6px; }
  .side { display: grid; gap: 0.6rem; }
  .side p { margin: 0 0 0.3rem; }
  .head { display: flex; justify-content: space-between; gap: 1rem; }
  details { margin-top: 0.9rem; }
  summary { cursor: pointer; color: var(--accent); }
  a.button { text-decoration: none; }
  @media (max-width: 700px) { .round { grid-template-columns: minmax(0, 1fr); } }
</style>

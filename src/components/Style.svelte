<script lang="ts">
  import { CHOICES, MIN_GAMES, type OpeningVerdict, type Slot, type TraitResult } from '../analysis/style'
  import type { AreaResult, PlayerType, StrengthType } from '../analysis/types'
  import type { Trait } from '../analysis/traits'
  import { clock } from '../state/clock.svelte'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { profile } from '../state/profile.svelte'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { view } from '../state/view.svelte'
  import { countsOf } from '../training/puzzles'
  import { puzzlesAbout, topicOf } from '../training/topics'
  import { mistakeName } from './names'
  import Zugkraft from './Zugkraft.svelte'
  import { needsTheory } from '../plan/theory'
  import { localName } from './opening-names'

  const TYPES: Record<PlayerType, { name: () => string; text: () => string }> = {
    opener: { name: () => t('Eröffnungskenner', 'Opening expert'), text: () => t('Du kommst besser aus der Eröffnung als Gleichstarke.', 'You get out of the opening better than players of your rating.') },
    tactician: { name: () => t('Taktiker', 'Tactician'), text: () => t('Du übersiehst weniger Matts, Gabeln und hängende Figuren als Gleichstarke.', 'You overlook fewer mates, forks and hanging pieces than players of your rating.') },
    strategist: { name: () => t('Stratege', 'Strategist'), text: () => t('Du stellst Figuren und Bauern besser und tauschst richtiger als Gleichstarke.', 'You place pieces and pawns better and trade better than players of your rating.') },
    defender: { name: () => t('Verteidiger', 'Defender'), text: () => t('Du hältst stand, wenn dein König angegriffen wird.', 'You hold when your king is under attack.') },
    endgamer: { name: () => t('Endspieler', 'Endgame player'), text: () => t('Du machst im Endspiel weniger Fehler als Gleichstarke.', 'You make fewer mistakes in the endgame than players of your rating.') },
    finisher: { name: () => t('Verwerter', 'Finisher'), text: () => t('Du bringst gewonnene Partien sicherer nach Hause als Gleichstarke.', 'You convert won games more safely than players of your rating.') },
    clock: { name: () => t('Zeitkünstler', 'Time manager'), text: () => t('Du machst weniger Fehler in Zeitnot und durch zu schnelle Züge.', 'You make fewer mistakes in time trouble and by moving too fast.') },
    allrounder: { name: () => t('Allrounder', 'All-rounder'), text: () => t('Bisher sticht kein Bereich sicher heraus.', 'So far no area clearly stands out.') },
  }
  /** What is counted, as in "20% fewer ..." */
  const COUNTED: Record<StrengthType, () => string> = {
    opener: () => t('Fehler in der Eröffnung', 'mistakes in the opening'),
    tactician: () => t('übersehene Taktik', 'overlooked tactics'),
    strategist: () => t('Fehler ohne Taktik', 'mistakes without tactics'),
    defender: () => t('Fehler in der Verteidigung', 'mistakes in defence'),
    endgamer: () => t('Fehler im Endspiel', 'mistakes in the endgame'),
    finisher: () => t('verdorbene Gewinnstellungen', 'wasted won positions'),
    clock: () => t('Fehler durch die Uhr', 'mistakes because of the clock'),
  }
  const AREA_NAMES: Record<StrengthType, () => string> = {
    opener: () => t('Eröffnung', 'Opening'),
    tactician: () => t('Taktik', 'Tactics'),
    strategist: () => t('Strategie', 'Strategy'),
    defender: () => t('Verteidigung', 'Defence'),
    endgamer: () => t('Endspiel', 'Endgame'),
    finisher: () => t('Gewinnen', 'Winning won games'),
    clock: () => t('Uhr', 'Clock'),
  }

  interface TraitText {
    low: () => string
    high: () => string
    /** "You ... more than 70% of the players" */
    more: (share: string) => string
    less: (share: string) => string
    /** the games on both sides, for the results */
    gamesHigh: () => string
    gamesLow: () => string
  }
  const TRAITS: Record<Trait, TraitText> = {
    advance: {
      low: () => t('Wartet ab', 'Waits'), high: () => t('Rückt vor', 'Advances'),
      more: (s) => t(`Du ziehst früher in die gegnerische Hälfte als ${s} der Spieler.`, `You enter the opponent's half earlier than ${s} of the players.`),
      less: (s) => t(`Du ziehst später in die gegnerische Hälfte als ${s} der Spieler.`, `You enter the opponent's half later than ${s} of the players.`),
      gamesHigh: () => t('in denen du früh vorrückst', 'in which you advance early'), gamesLow: () => t('in denen du abwartest', 'in which you wait'),
    },
    attack: {
      low: () => t('Spielt aufs ganze Brett', 'Plays all over the board'), high: () => t('Greift den König an', 'Attacks the king'),
      more: (s) => t(`Du hast öfter Figuren am gegnerischen König als ${s} der Spieler.`, `You have pieces near the enemy king more often than ${s} of the players.`),
      less: (s) => t(`Du hast seltener Figuren am gegnerischen König als ${s} der Spieler.`, `You have pieces near the enemy king less often than ${s} of the players.`),
      gamesHigh: () => t('mit viel Angriff auf den König', 'with much attack on the king'), gamesLow: () => t('mit wenig Angriff auf den König', 'with little attack on the king'),
    },
    keep: {
      low: () => t('Tauscht Figuren', 'Trades pieces'), high: () => t('Behält Figuren', 'Keeps pieces'),
      more: (s) => t(`Nach 20 Zügen sind mehr Figuren auf dem Brett als bei ${s} der Spieler.`, `After 20 moves more pieces are on the board than with ${s} of the players.`),
      less: (s) => t(`Nach 20 Zügen sind weniger Figuren auf dem Brett als bei ${s} der Spieler.`, `After 20 moves fewer pieces are on the board than with ${s} of the players.`),
      gamesHigh: () => t('mit vielen Figuren', 'with many pieces'), gamesLow: () => t('mit wenigen Figuren', 'with few pieces'),
    },
    closed: {
      low: () => t('Offenes Zentrum', 'Open centre'), high: () => t('Geschlossenes Zentrum', 'Closed centre'),
      more: (s) => t(`Dein Zentrum ist geschlossener als bei ${s} der Spieler.`, `Your centre is more closed than with ${s} of the players.`),
      less: (s) => t(`Dein Zentrum ist offener als bei ${s} der Spieler.`, `Your centre is more open than with ${s} of the players.`),
      gamesHigh: () => t('mit geschlossenem Zentrum', 'with a closed centre'), gamesLow: () => t('mit offenem Zentrum', 'with an open centre'),
    },
    risk: {
      low: () => t('Achtet auf Material', 'Guards material'), high: () => t('Opfert Material', 'Gives material'),
      more: (s) => t(`Du gibst in der Eröffnung öfter einen Bauern oder mehr als ${s} der Spieler.`, `You give a pawn or more in the opening more often than ${s} of the players.`),
      less: (s) => t(`Du gibst in der Eröffnung seltener einen Bauern oder mehr als ${s} der Spieler.`, `You give a pawn or more in the opening less often than ${s} of the players.`),
      gamesHigh: () => t('in denen du früh Material gibst', 'in which you give material early'), gamesLow: () => t('in denen du kein Material gibst', 'in which you give no material'),
    },
    imbalance: {
      low: () => t('Gleiche Leichtfiguren', 'Same minor pieces'), high: () => t('Läufer gegen Springer', 'Bishop against knight'),
      more: (s) => t(`Bei dir steht öfter Läufer gegen Springer als bei ${s} der Spieler.`, `You have bishop against knight more often than ${s} of the players.`),
      less: (s) => t(`Bei dir steht seltener Läufer gegen Springer als bei ${s} der Spieler.`, `You have bishop against knight less often than ${s} of the players.`),
      gamesHigh: () => t('mit Läufer gegen Springer', 'with bishop against knight'), gamesLow: () => t('mit gleichen Leichtfiguren', 'with the same minor pieces'),
    },
  }
  const SLOT_NAMES: Record<Slot, () => string> = {
    whiteFirst: () => t('Mit Weiß, ohne 1. e4', 'As White, without 1. e4'),
    whiteOpen: () => t('Mit Weiß nach 1. e4 e5', 'As White after 1. e4 e5'),
    blackE4: () => t('Mit Schwarz gegen 1. e4', 'As Black against 1. e4'),
    blackD4: () => t('Mit Schwarz gegen 1. d4', 'As Black against 1. d4'),
  }

  /** Share of a normal distribution below z */
  function below(z: number): number {
    const k = 1 / (1 + 0.2316419 * Math.abs(z))
    const tail = 0.3989423 * Math.exp((-z * z) / 2) * k * (0.3193815 + k * (-0.3565638 + k * (1.781478 + k * (-1.821256 + k * 1.330274))))
    return z > 0 ? 1 - tail : tail
  }
  /** With a larger standard error an average player cannot be told from others */
  const UNSURE = 1
  function describe(r: TraitResult): string {
    if (!r.marked && r.error > UNSURE) return t('Dafür reichen deine Partien noch nicht.', 'Your games are not enough for this yet.')
    if (!r.marked) return t('Etwa wie andere Spieler.', 'About like other players.')
    const share = `${Math.min(99, Math.round(below(Math.abs(r.position)) * 100))}${t(' %', '%')}`
    return r.position > 0 ? TRAITS[r.trait].more(share) : TRAITS[r.trait].less(share)
  }
  function result(r: TraitResult): string {
    const text = TRAITS[r.trait]
    const points = Math.round(Math.abs(r.gain!) * 100)
    const [good, bad] = r.better === 'high' ? [text.gamesHigh(), text.gamesLow()] : [text.gamesLow(), text.gamesHigh()]
    return t(`Du punktest besser in Partien, ${good}, als in Partien, ${bad}: ${points} Punkte mehr aus 100 Partien.`, `You score better in games ${good} than in games ${bad}: ${points} more points from 100 games.`).replaceAll(/Partien, mit ([^,:]*),?/g, 'Partien mit $1')
  }

  const style = $derived(profile.current?.style ?? null)
  const player = $derived(profile.current?.player ?? null)
  const headline = $derived(player && [player.type, ...(player.second ? [player.second] : [])].map((type) => TYPES[type].name()).join(t(' und ', ' and ')))

  /** Verdicts with a sign, so that the colour is not needed */
  const SIGNS = {
    strength: () => t('▲ Stärke', '▲ Strength'), weakness: () => t('▼ Schwäche', '▼ Weakness'), typical: () => t('● Wie üblich', '● As usual'),
    unclear: () => t('? Noch unsicher', '? Not certain yet'), unknown: () => t('? Zu wenig Daten', '? Too little data'),
  }
  const CLASSES = { strength: 'good', weakness: 'bad', typical: 'dim', unclear: 'dim', unknown: 'dim' }
  const percent = (n: number) => n.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 0 })
  function amount({ type, likely, verdict }: AreaResult): string {
    if (likely === null || verdict === 'unknown') return ''
    const difference = Math.round((likely - 1) * 100) / 100
    if (!difference) return t(`gleich viele ${COUNTED[type]()} wie andere`, `as many ${COUNTED[type]()} as others`)
    return difference < 0 ? t(`${percent(-difference)} weniger ${COUNTED[type]()}`, `${percent(-difference)} fewer ${COUNTED[type]()}`) : t(`${percent(difference)} mehr ${COUNTED[type]()}`, `${percent(difference)} more ${COUNTED[type]()}`)
  }
  const areas = $derived([...(player?.areas ?? [])].sort((a, b) => (a.verdict === 'unknown' ? 1 : 0) - (b.verdict === 'unknown' ? 1 : 0) || (a.likely ?? 9) - (b.likely ?? 9)))

  const weak = $derived.by(() => {
    if (!player?.weakSpot) return null
    const { skill, practice } = player.weakSpot
    const topic = topicOf(skill)
    const opening = practice && { name: practice.name, color: CHOICES[practice.slot].color, ids: practice.ids }
    const choices = [
      ...(opening ? [{ opening, list: puzzlesAbout(puzzles.all, topic, opening.ids) }] : []),
      { opening: null, list: puzzlesAbout(puzzles.all, topic) },
    ].map((c) => { const { fresh, due } = countsOf(c.list, training.progress, clock.today); return { ...c, open: fresh + due } })
    return { skill, topic, practice, choices, likely: profile.current!.skills.find((s) => s.skill === skill)!.likely! }
  })
  function practise(choice: NonNullable<typeof weak>['choices'][number]) {
    void training.start(choice.list, weak!.topic, choice.opening)
    view.go('training')
  }

  const own = $derived(style?.own ?? [])
  const VERDICTS: Record<OpeningVerdict, { text: () => string; look: string }> = {
    good: { text: () => t('▲ läuft gut', '▲ does well'), look: 'good' },
    even: { text: () => t('● wie erwartet', '● as expected'), look: 'dim' },
    unclear: { text: () => t('? noch unsicher', '? not certain yet'), look: 'dim' },
    bad: { text: () => t('▼ läuft schlecht', '▼ does badly'), look: 'bad' },
    unknown: { text: () => t('? zu wenig Partien', '? too few games'), look: 'dim' },
  }
  const judged = $derived(own.filter((o) => o.verdict !== 'unknown'))
  const well = $derived(own.filter((o) => o.verdict === 'good'))
  const names = (list: { name: string }[]) => list.map((o) => localName(o.name)).join(', ')
  /** The scales where the player differs, at least the most extreme one */
  const traits = $derived.by(() => {
    const all = style?.traits ?? []
    const marked = all.filter((r) => r.marked)
    const shown = marked.length || !all.length ? marked : [all.reduce((a, b) => (Math.abs(b.position) / b.error > Math.abs(a.position) / a.error ? b : a))]
    return { shown, rest: all.filter((r) => !shown.includes(r)) }
  })
  const good = $derived(style?.traits.filter((r) => r.better) ?? [])
</script>

{#snippet scales()}
  <ul class="traits">
    {#each [...traits.shown, ...traits.rest] as r (r.trait)}
      <li>
        <span class={{ strong: r.marked && r.position < 0 }}>{TRAITS[r.trait].low()}</span>
        <span class={['high', { strong: r.marked && r.position > 0 }]}>{TRAITS[r.trait].high()}</span>
        <span class="scale" aria-hidden="true"><i class={{ marked: r.marked }} style:left="{50 + r.position * 19}%"></i></span>
        <small>{describe(r)}</small>
      </li>
    {/each}
  </ul>
{/snippet}

{#if profile.current}
  <section aria-labelledby="style">
    <h2 id="style">{t('Dein Spielertyp', 'Your type of player')}</h2>
    {#if !style || !player}
      <p class="note">{t(`Dafür braucht es mindestens ${MIN_GAMES} analysierte Partien.`, `This needs at least ${MIN_GAMES} analysed games.`)}</p>
    {:else}
      <p class="type">{headline}</p>
      <p>{TYPES[player.type].text()} {#if player.second}{TYPES[player.second].text()}{/if}</p>

      <h3>{t('Worin du gut bist', 'What you are good at')}</h3>
      <ul class="areas">
        {#each areas as a (a.type)}
          <li><strong>{AREA_NAMES[a.type]()}</strong> <span class={CLASSES[a.verdict]}>{SIGNS[a.verdict]()}</span> <small>{amount(a)}</small></li>
        {/each}
      </ul>
      <p class="note">{t('Verglichen wirst du mit Spielern gleicher Wertung. Dein Typ kommt nur aus Bereichen, in denen du sicher besser bist.', 'You are compared with players of the same rating. Your type only comes from areas in which you are clearly better.')}</p>

      {#if weak}
        <h3>{t('Daran solltest du arbeiten', 'What to work on')}</h3>
        <p><strong>{mistakeName(weak.skill)}</strong>: {t(`vermutlich ${percent(weak.likely - 1)} öfter als bei Gleichstarken.`, `probably ${percent(weak.likely - 1)} more often than players of your rating.`)}
          {#if weak.practice}{t(`Von deinen Eröffnungen passiert es am häufigsten in: ${localName(weak.practice.name)}, ${weak.practice.cases}-mal in ${weak.practice.games} Partien.`, `Of your openings it happens most often in the ${localName(weak.practice.name)}, ${weak.practice.cases} times in ${weak.practice.games} games.`)}{/if}
        </p>
        <p>{t('Meide solche Stellungen nicht, sondern übe die Entscheidung.', 'Do not avoid such positions, practise the decision.')}</p>
        <div class="row">
          {#each weak.choices as c (c.opening?.name ?? '')}
            {#if c.open}<button type="button" onclick={() => practise(c)}>{c.opening ? localName(c.opening.name) : t('Alle Partien', 'All games')}: {plural(c.open, 'Aufgabe', 'Aufgaben', 'puzzle', 'puzzles')}</button>{/if}
          {/each}
        </div>
      {/if}

      {#if own.length}
        <h3 id="openings">{t('Deine derzeitigen Eröffnungen', 'Your current openings')}</h3>
        {#if well.length}<p>{t('Damit punktest du sicher besser als erwartet', 'With these you clearly score better than expected')}: <strong class="good">{names(well)}</strong></p>{/if}
        {#if judged.length && !style.changes.length}<p>{t('Behalte deine Eröffnungen. Keine läuft sicher schlechter als erwartet.', 'Keep your openings. None does clearly worse than expected.')}</p>{/if}
        <div class="scroll">
          <table>
            <thead><tr><th>{t('Eröffnung', 'Opening')}</th><th>{t('Ergebnis', 'Result')}</th><th class="num">{t('Punkte', 'Score')}</th><th class="num">{t('Erwartet', 'Expected')}</th><th class="num">{t('Partien', 'Games')}</th></tr></thead>
            <tbody>
              {#each own as o (`${o.slot}-${o.name}`)}
                <tr>
                  <td>{localName(o.name)}<br /><small>{SLOT_NAMES[o.slot]()}</small></td>
                  <td class={VERDICTS[o.verdict].look}>{VERDICTS[o.verdict].text()}</td>
                  <td class="num">{o.score === null ? '–' : percent(o.score)}</td>
                  <td class="num">{o.expected === null ? '–' : percent(o.expected)}</td>
                  <td class="num">{o.games}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="note">{t('Hier stehen Eröffnungen, die du selbst wählst und in den letzten zwölf Monaten mindestens dreimal gespielt hast. „Erwartet“ folgt aus den Wertungen beider Spieler. Neuere Partien und Partien am Brett zählen mehr. Für das Ergebnis zählt auch, wie du nach zehn Zügen stehst.', 'These are openings you choose yourself and played at least three times in the last twelve months. “Expected” follows from the ratings of both players. Newer games and games over the board count more. The result also considers how you stand after ten moves.')}</p>

        {#if needsTheory(profile.current?.board)}
          <p>{t('Die Züge dazu lernst du mit', 'Learn the moves with')} <Zugkraft />, {t('einem kostenlosen Trainer. Er wiederholt jeden Zug in wachsenden Abständen, bis er sitzt.', 'a free trainer. It repeats each move at growing intervals until you know it.')}</p>
        {/if}

        {#each style.changes as c (`${c.slot}-${c.name}`)}
          <div class="card change">
            <h4>{t(`Statt ${localName(c.name)}`, `Instead of the ${localName(c.name)}`)}</h4>
            <p>{t('Diese Eröffnung läuft bei dir sicher schlechter als erwartet. Lerne sie gründlicher oder versuche:', 'This opening clearly does worse than expected for you. Study it more or try:')}</p>
            <ul class="plain">
              {#each c.instead as i (i.name)}<li>{localName(i.name)}{#if i.because.length}{' '}<small>({i.because.map((b) => TRAITS[b.trait][b.high ? 'high' : 'low']()).join(', ')})</small>{/if}</li>{/each}
            </ul>
          </div>
        {/each}
      {/if}

      <details>
        <summary>{t('So spielst du', 'How you play')}</summary>
        <p class="note">{t('Das sind Vorlieben, keine Stärken. Der Punkt zeigt, wo du im Vergleich mit Spielern gleicher Wertung stehst, die Mitte ist der Durchschnitt.', 'These are preferences, not strengths. The dot shows where you are compared with players of the same rating, the middle is the average.')}</p>
        {@render scales()}
        {#if good.length}
          <ul class="plain">{#each good as r (r.trait)}<li>{result(r)}</li>{/each}</ul>
        {:else}
          <p>{t('Bisher punktest du in allen Arten von Stellungen etwa gleich gut.', 'So far you score about equally well in all kinds of positions.')}</p>
        {/if}
      </details>
    {/if}
  </section>
{/if}

<style>
  .type { font-size: 1.4rem; font-weight: 600; margin: 0 0 0.3rem; color: var(--accent); }
  h3 { margin: 1.3rem 0 0.5rem; }
  details { margin: 0.8rem 0; }
  summary { cursor: pointer; color: var(--accent); }
  details[open] > summary { margin-bottom: 0.8rem; }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
  .dim { color: var(--text-dim); }
  .areas { list-style: none; padding: 0; display: grid; gap: 0.45rem; font-size: 0.95rem; }
  .areas li { display: grid; grid-template-columns: 8.5rem 9rem 1fr; gap: 0 0.6rem; align-items: baseline; }
  @media (max-width: 560px) { .areas li { grid-template-columns: 1fr auto; } .areas small { grid-column: 1 / -1; } }
  .change { margin: 0.8rem 0; }
  .row { margin-bottom: 0.8rem; }
  .scroll { overflow-x: auto; margin-bottom: 0.8rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
  th { text-align: left; color: var(--text-dim); font-weight: 500; }
  th, td { padding: 0.4rem 0.8rem 0.4rem 0; border-bottom: 1px solid var(--border); white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  h4 { margin: 0 0 0.5rem; font-size: 0.95rem; }
  ul { margin: 0 0 0.8rem; }
  .traits { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(18.125rem, 1fr)); gap: 1.1rem 2rem; }
  .traits li { display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem; font-size: 0.95rem; color: var(--text-dim); align-content: start; }
  .high { text-align: right; }
  .strong { color: var(--text); font-weight: 600; }
  .scale { grid-column: 1 / -1; position: relative; height: 6px; margin: 4px 0; border-radius: 3px; background: linear-gradient(90deg, transparent calc(50% - 1px), var(--text-dim) 0 calc(50% + 1px), transparent 0) var(--surface-high); }
  .scale i { position: absolute; top: 50%; width: 14px; height: 14px; border-radius: 50%; translate: -50% -50%; background: var(--text-dim); border: 2px solid var(--ground); }
  .scale .marked { background: var(--accent); }
  small { color: var(--text-dim); }
  .traits small { grid-column: 1 / -1; }
  .plain { padding-left: 1.1rem; }
</style>

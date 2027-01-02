<script lang="ts">
  import type { Example, SkillResult, Trend, Verdict } from '../analysis/profile'
  import { CAPTURES, KINDS, OPENING_AREAS, parentOf, PLANS, SIDES, SITUATIONS, THEMES, TRADE_CHOICES, type Skill } from '../analysis/skills'
  import { positionsOf } from '../analysis/positions'
  import { ENDGAMES, TRADES } from '../analysis/subareas'
  import { weighGames } from '../model/weights'
  import { analysis } from '../state/analysis.svelte'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { abilityInList, abilityName, openingName } from './names'
  import Amounts from './Amounts.svelte'
  import Bars from './Bars.svelte'
  import Board from './Board.svelte'
  import { linkTo, moveNumber, san } from './moves'
  import RatioChart from './RatioChart.svelte'
  import { compared, counted, expected } from './rates'
  import { excessOf, highlightsOf, leanOf, treeOf } from './highlights'

  const RULES: Record<Skill, () => string> = {
    missedMate: () => t('Du hattest ein Matt in höchstens drei Zügen und hast es aus der Hand gegeben.', 'You had a mate in at most three moves and let it slip.'),
    missedCapture: () => t('Der beste Zug hätte durch Schlagen mindestens zwei Bauern an Wert gewonnen.', 'The best move would have won at least two pawns worth of material by capturing.'),
    missedFork: () => t('Der beste Zug hätte zwei Ziele zugleich angegriffen.', 'The best move would have attacked two targets at once.'),
    allowedMate: () => t('Nach deinem Zug konnte der Gegner in höchstens drei Zügen matt setzen.', 'After your move the opponent could give mate in at most three moves.'),
    hungPiece: () => t('Nach deinem Zug konnte der Gegner durch Schlagen mindestens zwei Bauern an Wert gewinnen.', 'After your move the opponent could win at least two pawns worth of material by capturing.'),
    allowedFork: () => t('Nach deinem Zug konnte der Gegner zwei Ziele zugleich angreifen.', 'After your move the opponent could attack two targets at once.'),
    opening: () => t('Fehler in den ersten Zügen, bis die Figuren entwickelt oder abgetauscht sind, längstens bis Zug 15.', 'Mistakes in the first moves, until the pieces are developed or traded, up to move 15 at most.'),
    development: () => t('Fehler, bei denen du eine schon entwickelte Figur ohne Schlagen noch einmal gezogen hast oder mindestens zwei Leichtfiguren zurücklagst.', 'Mistakes where you moved a developed piece again without capturing, or were at least two minor pieces behind in development.'),
    kingInCentre: () => t('Fehler ab Zug 9, solange dein König noch auf der d-, e- oder f-Linie steht.', 'Mistakes from move 9 on while your king is still on the d, e or f file.'),
    centrePawns: () => t('Fehler durch Züge der c-, d-, e- und f-Bauern.', 'Mistakes by moves of the c, d, e and f pawns.'),
    flankPawns: () => t('Fehler durch Züge der a-, b-, g- und h-Bauern.', 'Mistakes by moves of the a, b, g and h pawns.'),
    inBook: () => t('Fehler in Stellungen, die noch in der Eröffnungsliste stehen.', 'Mistakes in positions that are still in the list of openings.'),
    afterBook: () => t('Fehler in deinen ersten fünf Zügen, nachdem die Eröffnungsliste endet.', 'Mistakes in your first five moves after the list of openings ends.'),
    middlegame: () => t('Fehler zwischen Eröffnung und Endspiel.', 'Mistakes between opening and endgame.'),
    attack: () => t('Fehler, während mindestens zwei deiner Figuren auf Felder am gegnerischen König zielen und der Gegner weniger Figuren an deinem hat.', 'Mistakes while at least two of your pieces aim at squares around the enemy king and the opponent has fewer at yours.'),
    defence: () => t('Fehler, während mindestens zwei gegnerische Figuren auf Felder an deinem König zielen.', 'Mistakes while at least two enemy pieces aim at squares around your king.'),
    quiet: () => t('Fehler, während kein König von mehreren Figuren bedrängt wird und noch viele Figuren da sind.', 'Mistakes while no king is under pressure from several pieces and many pieces are left.'),
    transition: () => t('Fehler ohne Damen oder mit höchstens acht Figuren, kurz vor dem Endspiel und ohne Königsangriff.', 'Mistakes without queens or with at most eight pieces, close to the endgame and without an attack.'),
    tacticalMistake: () => t('Es gab ein Taktikmotiv, oder die starke Antwort oder der bessere Zug war ein Schlagen oder ein Schach. Gleichwertige Tausche gewinnen kein Material und zählen deshalb zum Abtausch.', 'There was a tactical motif, or the strong answer or the better move was a capture or a check. Even trades win no material, so they count as trades.'),
    midMate: () => t('Du hast ein Matt in höchstens drei Zügen verpasst oder zugelassen.', 'You missed or allowed a mate in at most three moves.'),
    midMaterial: () => t('Du hast etwas eingestellt oder nicht genommen, das mindestens zwei Bauern wert war.', 'You hung or did not take something worth at least two pawns.'),
    midFork: () => t('Ein Zug konnte zwei Ziele zugleich angreifen. Du hast ihn verpasst oder zugelassen.', 'A move could attack two targets at once. You missed or allowed it.'),
    midPin: () => t('Eine Figur stand vor oder hinter einer wertvolleren auf derselben Linie und konnte angegriffen werden.', 'A piece stood in front of or behind a more valuable one on the same line and could be attacked.'),
    midDiscovered: () => t('Eine Figur konnte wegziehen und damit den Angriff einer anderen freilegen.', 'A piece could move away and open the attack of another one.'),
    midRecapture: () => t('Du hast geschlagen, der Gegner schlug zurück, und danach standest du schlechter. Gleichwertige Tausche zählen extra.', 'You captured, the opponent took back and you were worse off. Even trades are counted separately.'),
    midCheck: () => t('Der starke Zug war ein Schach, ohne dass ein anderes Motiv passt. Meist beginnt damit eine längere Kombination.', 'The strong move was a check and no other motif fits. Mostly it starts a longer combination.'),
    midCapture: () => t('Der starke Zug war ein Schlagen, ohne dass ein anderes Motiv passt.', 'The strong move was a capture and no other motif fits.'),
    midPawnLost: () => t('Dein Zug erlaubte dem Gegner, einen Bauern zu gewinnen.', 'Your move allowed the opponent to win a pawn.'),
    midPawnMissed: () => t('Du konntest einen Bauern gewinnen und hast es nicht getan.', 'You could win a pawn and did not.'),
    midTradeAllowed: () => t('Dein Zug erlaubte dem Gegner einen gleichwertigen Tausch von Figuren, der ihm nützte.', 'Your move allowed the opponent an even trade of pieces that was good for them.'),
    midTradeMissed: () => t('Ein gleichwertiger Tausch von Figuren war für dich gut, du hast ihn nicht gespielt.', 'An even trade of pieces was good for you and you did not play it.'),
    midPawnTrade: () => t('Du hast Bauern falsch getauscht oder einen guten Bauerntausch verpasst oder zugelassen. Oft geht es dabei um offene Linien.', 'You traded pawns wrongly, or missed or allowed a good pawn trade. Often this is about open lines.'),
    midDefender: () => t('Ein Schlagen beseitigte einen Verteidiger oder lenkte ihn ab, danach fiel eine andere Figur. Du hast es verpasst oder zugelassen.', 'A capture removed a defender or drew it away, then another piece fell. You missed or allowed it.'),
    midSacrifice: () => t('Der starke Zug gab zuerst Material her, für einen Angriff oder eine längere Kombination. Du hast ihn verpasst oder zugelassen.', 'The strong move first gave material, for an attack or a longer combination. You missed or allowed it.'),
    midCounter: () => t('Du hast etwas geschlagen, und der Gegner schlug an anderer Stelle stärker zurück.', 'You captured something and the opponent took more elsewhere.'),
    midMissed: () => t('Du selbst hattest einen starken Schlagzug oder ein starkes Schach und hast es nicht gespielt.', 'You had a strong capture or check yourself and did not play it.'),
    midAllowed: () => t('Dein Zug erlaubte dem Gegner einen starken Schlagzug oder ein starkes Schach.', 'Your move allowed a strong capture or check by the opponent.'),
    positionalMistake: () => t('Fehler ohne Taktik, ohne Abtausch und ohne Bauernzug.', 'Mistakes without tactics, trades or pawn moves.'),
    badTrade: () => t('Du hast gleichwertige Figuren oder Bauern falsch getauscht, einen guten Tausch verpasst oder dem Gegner einen erlaubt.', 'You wrongly traded pieces or pawns of equal value, missed a good trade or allowed one to the opponent.'),
    bishopForKnight: () => t('Du hast einen Läufer gegen einen Springer getauscht. Verglichen wird, welcher Anteil dieser Tauschzüge falsch war. Dass du oft so tauschst, zählt nicht als Fehler.', 'You traded a bishop for a knight. The share of these trades that was wrong is compared. Trading like this often does not count as a mistake.'),
    knightForBishop: () => t('Du hast einen Springer gegen einen Läufer getauscht. Verglichen wird, welcher Anteil dieser Tauschzüge falsch war. Dass du oft so tauschst, zählt nicht als Fehler.', 'You traded a knight for a bishop. The share of these trades that was wrong is compared. Trading like this often does not count as a mistake.'),
    minorTrade: () => t('Du hast Läufer gegen Läufer oder Springer gegen Springer getauscht. Verglichen wird, welcher Anteil dieser Tauschzüge falsch war. Dass du oft so tauschst, zählt nicht als Fehler.', 'You traded bishop for bishop or knight for knight. The share of these trades that was wrong is compared. Trading like this often does not count as a mistake.'),
    rookTrade: () => t('Du hast Türme getauscht. Verglichen wird, welcher Anteil dieser Tauschzüge falsch war. Dass du oft so tauschst, zählt nicht als Fehler.', 'You traded rooks. The share of these trades that was wrong is compared. Trading like this often does not count as a mistake.'),
    queenTrade: () => t('Du hast Damen getauscht. Verglichen wird, welcher Anteil dieser Tauschzüge falsch war. Dass du oft so tauschst, zählt nicht als Fehler.', 'You traded queens. The share of these trades that was wrong is compared. Trading like this often does not count as a mistake.'),
    badPawnMove: () => t('Fehler durch einen Bauernzug, ohne dass eines der Taktikmotive passt.', 'Mistakes by a pawn move where none of the tactical motifs fits.'),
    missedPlan: () => t('Besser war ein ruhiger Figurenzug, der eine Figur günstiger hinstellt. Taktikmotive zählen hier und bei den anderen Plänen nicht mit.', 'A quiet move to a better square for a piece was better. Tactical motifs do not count here or for the other plans.'),
    missedLever: () => t('Besser war ein Bauernzug, der einen gegnerischen Bauern angreift oder schlägt.', 'A pawn move that attacks or takes an enemy pawn was better.'),
    badLever: () => t('Du hast mit einem Bauern einen gegnerischen Bauern angegriffen oder geschlagen, und das war falsch.', 'You attacked or took an enemy pawn with a pawn and that was wrong.'),
    missedPawnPush: () => t('Besser war ein anderer Bauernzug, der Raum gewinnt, ein Feld deckt oder einen Freibauern vorbringt.', 'Another pawn move was better, one that gains space, covers a square or advances a passed pawn.'),
    missedFile: () => t('Besser war ein Turmzug auf eine Linie ohne eigene Bauern.', 'A rook move to a file without own pawns was better.'),
    missedOutpost: () => t('Besser war ein Springer oder Läufer auf der vierten bis sechsten Reihe, von einem Bauern gedeckt und von keinem gegnerischen Bauern zu vertreiben.', 'Better was a knight or bishop on the fourth to sixth rank, protected by a pawn and safe from enemy pawns.'),
    missedTrade: () => t('Besser war es, gleichwertige Figuren zu tauschen.', 'Trading pieces of equal value was better.'),
    weakenedPawns: () => t('Dein Bauernzug war ein Fehler und hat einen vereinzelten Bauern oder einen Doppelbauern geschaffen.', 'Your pawn move was a mistake and created an isolated or doubled pawn.'),
    weakenedKing: () => t('Dein Bauernzug direkt vor deinem König war ein Fehler.', 'Your pawn move right in front of your king was a mistake.'),
    endgame: () => t('Fehler, sobald außer Königen und Bauern höchstens sechs Figuren auf dem Brett sind.', 'Mistakes once there are at most six pieces besides kings and pawns.'),
    pawnEndgame: () => t('Fehler in Endspielen nur mit Königen und Bauern.', 'Mistakes in endgames with only kings and pawns.'),
    rookEndgame: () => t('Fehler in Endspielen, in denen es außer Königen und Bauern nur Türme gibt.', 'Mistakes in endgames with only rooks besides kings and pawns.'),
    rookMinorEndgame: () => t('Fehler in Endspielen mit Türmen und Leichtfiguren, ohne Damen.', 'Mistakes in endgames with rooks and minor pieces, without queens.'),
    bishopEndgame: () => t('Fehler in Endspielen, in denen es außer Königen und Bauern nur Läufer gibt.', 'Mistakes in endgames with only bishops besides kings and pawns.'),
    knightEndgame: () => t('Fehler in Endspielen, in denen es außer Königen und Bauern nur Springer gibt.', 'Mistakes in endgames with only knights besides kings and pawns.'),
    bishopKnightEndgame: () => t('Fehler in Endspielen mit Läufern und Springern, ohne Türme und Damen.', 'Mistakes in endgames with bishops and knights, without rooks and queens.'),
    queenEndgame: () => t('Fehler in Endspielen, in denen es außer Königen und Bauern nur Damen gibt.', 'Mistakes in endgames with only queens besides kings and pawns.'),
    queenRookEndgame: () => t('Fehler in Endspielen mit Damen und Türmen, ohne Leichtfiguren.', 'Mistakes in endgames with queens and rooks, without minor pieces.'),
    queenMinorEndgame: () => t('Fehler in Endspielen mit Damen und Leichtfiguren, auch wenn noch Türme da sind.', 'Mistakes in endgames with queens and minor pieces, with or without rooks.'),
    timeTrouble: () => t('Fehler mit höchstens einem Zehntel der Bedenkzeit auf der Uhr. Wer selten in Zeitnot kommt, steht hier gut da.', 'Mistakes with at most a tenth of the starting time on the clock. Those who rarely get into time trouble do well here.'),
    hasty: () => t('Fehler nach dem zehnten Zug, für die du kaum nachgedacht hast, obwohl noch viel Zeit da war.', 'Mistakes after move ten that you hardly thought about although there was plenty of time.'),
    wastedWin: () => t('Du hattest mindestens 85 % Gewinnchance und hast nicht gewonnen.', 'You had winning chances of at least 85% and did not win.'),
    savedGame: () => t('Du hattest höchstens 15 % Gewinnchance und hast trotzdem gewonnen oder Remis gehalten. Hier ist mehr besser.', 'You had winning chances of at most 15% and still won or drew. More is better here.'),
  }
  const AREAS: Record<'tactics' | 'opening' | 'middlegame' | 'endgame' | 'time', () => string> = {
    tactics: () => t('Taktik', 'Tactics'),
    opening: () => t('Eröffnungsphase', 'Opening phase'),
    middlegame: () => t('Mittelspiel', 'Middlegame'),
    endgame: () => t('Endspiel', 'Endgame'),
    time: () => t('Zeit und Vorteil', 'Time and advantage'),
  }
  const VERDICTS: Record<Verdict, { icon: string; text: () => string }> = {
    weakness: { icon: '▼', text: () => t('Schwäche', 'Weakness') },
    strength: { icon: '▲', text: () => t('Stärke', 'Strength') },
    unclear: { icon: '◌', text: () => t('Noch unsicher', 'Not certain yet') },
    typical: { icon: '●', text: () => t('Wie üblich', 'Typical') },
    unknown: { icon: '?', text: () => t('Zu wenig Daten', 'Too little data') },
  }
  const TRENDS: Record<Trend, () => string> = {
    better: () => t('↗ wird besser', '↗ improving'),
    worse: () => t('↘ wird schlechter', '↘ getting worse'),
    same: () => t('→ gleich geblieben', '→ unchanged'),
    unknown: () => '',
  }
  /** From this open share on, the result is only an interim one */
  const PROVISIONAL = 0.1
  const ORDER: Verdict[] = ['weakness', 'strength', 'unclear', 'typical', 'unknown']

  let view = $state<'all' | 'board' | 'online'>('all')
  const split = $derived(profile.split)
  const result = $derived(view === 'all' || !split ? profile.current : split[view])
  /** The large areas, and everything that is proven on one of the two sides */
  const ALWAYS: Skill[] = ['tacticalMistake', 'opening', 'middlegame', 'endgame']
  const proven = (m: SkillResult) => m.verdict === 'weakness' || m.verdict === 'strength'
  /** Not proven, but with at least this many standard errors rather no chance */
  const LEANING = 1.5
  /** Games over the board are few but matter most, so what stands out there is listed without being proven */
  const striking = $derived(
    (split?.board.skills ?? [])
      .filter((m) => m.count >= 4 && leanOf(m, LEANING) === 'weakness')
      .sort((a, b) => Math.abs(excessOf(b)) - Math.abs(excessOf(a)))
      .slice(0, 4),
  )
  const sides = $derived.by(() => {
    if (!split) return []
    return split.board.skills
      .map((board) => ({ skill: board.skill, board, online: split.online.skills.find((m) => m.skill === board.skill)! }))
      .filter((s) => ALWAYS.includes(s.skill) || striking.includes(s.board) || proven(s.board) || proven(s.online))
  })
  let order = $state<'verdict' | 'count'>('verdict')
  const inOrder = (skills: SkillResult[]) => [...skills].sort((a, b) => (order === 'count' ? b.count - a.count : ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)))
  const THEMES_SHOWN = ['tactics', 'opening', 'middlegame', 'endgame', 'time'] as const
  const themes = $derived(
    THEMES_SHOWN.map((theme) => {
      const all = result?.skills ?? []
      const roots = all.filter((m) => m.skill === theme || (m.area === theme && !parentOf(m.skill)))
      const skills = roots.flatMap((r) => treeOf(all, r.skill))
      return { theme, roots: inOrder(roots), shown: inOrder(highlightsOf(skills)), count: skills.length }
    }),
  )
  /** The full lists are only built when they are opened */
  let unfolded = $state<Partial<Record<(typeof THEMES_SHOWN)[number], boolean>>>({})
  /** The smaller areas of each phase */
  const PARTS: Partial<Record<Skill, { title: () => string; skills: readonly Skill[] }[]>> = {
    opening: [{ title: () => t('Teilgebiete der Eröffnungsphase', 'Areas of the opening phase'), skills: OPENING_AREAS }],
    middlegame: [
      { title: () => t('Mittelspiel nach Lage', 'Middlegame by situation'), skills: SITUATIONS },
      { title: () => t('Mittelspiel nach Art', 'Middlegame by kind'), skills: KINDS },
      { title: () => t('Mittelspiel nach Plan', 'Middlegame by plan'), skills: PLANS },
    ],
    tacticalMistake: [
      { title: () => t('Taktik nach Motiv', 'Tactics by motif'), skills: THEMES },
      { title: () => t('Wer hatte die Chance?', 'Who had the chance?'), skills: SIDES },
    ],
    midCapture: [{ title: () => t('Andere Schlagzüge genauer', 'Other captures in detail'), skills: CAPTURES }],
    badTrade: [
      { title: () => t('Falsch getauschte Figuren nach Art', 'Wrongly traded pieces by kind'), skills: TRADES },
      { title: () => t('Andere Fehler beim Abtausch', 'Other trading mistakes'), skills: TRADE_CHOICES },
    ],
    endgame: [{ title: () => t('Endspiele nach Material', 'Endgames by material'), skills: ENDGAMES }],
  }
  const partsOf = (skill: Skill) => (PARTS[skill] ?? []).map((p) => ({ title: p.title(), skills: inOrder((result?.skills ?? []).filter((m) => p.skills.includes(m.skill))) }))

  const named = (verdict: 'strength' | 'weakness') => [
    ...(result?.skills ?? []).filter((m) => m.verdict === verdict)
      .map((m) => abilityInList(m.skill)),
    ...(result?.openings ?? []).filter((o) => o.verdict === verdict).map((o) => openingName(o)),
  ]
  const weak = $derived(named('weakness'))
  const strong = $derived(named('strength'))
  /** What differs without being proven, the largest first */
  const leaning = (verdict: 'strength' | 'weakness') =>
    (result?.skills ?? [])
      .filter((m) => (m.verdict === 'unclear' || m.verdict === 'unknown') && leanOf(m, LEANING) === verdict)
      .sort((a, b) => Math.abs(Math.log(b.likely!)) - Math.abs(Math.log(a.likely!)))
      .slice(0, 3)
      .map((m) => abilityInList(m.skill))
  const suspects = $derived(leaning('weakness'))
  const hopes = $derived(leaning('strength'))
  /** Share of the weight that is not analysed yet. Games analysed on Lichess are often the good ones, so the rest can change a lot. */
  const open = $derived.by(() => {
    const games = library.games.filter((g) => !analysis.skipped.has(g.id) && (view === 'all' || !split || (g.source === 'otb') === (view === 'board')))
    const weights = weighGames(games, Date.now())
    const sum = (list: typeof games) => list.reduce((s, g) => s + weights.get(g.id)!, 0)
    return games.length ? sum(games.filter((g) => !g.evals)) / sum(games) : 0
  })
  let allOpenings = $state(false)
  const openingsShown = $derived.by(() => {
    const list = result?.openings ?? []
    const proven = list.filter((o) => o.verdict === 'weakness' || o.verdict === 'strength')
    return proven.length ? proven : list.slice(0, 1)
  })
  /** Boards are only drawn for opened rows. A skill can have several rows, so the place counts as well. */
  let opened = $state<Record<string, boolean>>({})

  const number = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: n < 9.95 ? 1 : 0 })
  const cases = (m: SkillResult) => `${counted(m.skill, m.count)}, ${t('üblich', 'usual')} ${number(m.usual)}`
  /** Without a proof it still says where the result leans to */
  function label(m: SkillResult): { icon: string; text: string } {
    const { icon, text } = VERDICTS[m.verdict]
    if (proven(m) || m.verdict === 'typical') return { icon, text: text() }
    if (m.ratio === null || !m.usual) return { icon: '?', text: t('Keine Daten', 'No data') }
    const lean = leanOf(m)
    if (lean === 'weakness') return { icon: '▽', text: t('Eher Schwäche', 'Rather a weakness') }
    if (lean === 'strength') return { icon: '△', text: t('Eher Stärke', 'Rather a strength') }
    return { icon: '○', text: t('Kaum Unterschied', 'Hardly any difference') }
  }

  function summary(m: SkillResult): string {
    if (m.verdict === 'unknown') {
      if (m.missingGames) return cases(m) + '. ' + t(`Für ein sicheres Urteil fehlen noch etwa ${plural(m.missingGames, 'analysierte Partie', 'analysierte Partien', '', '')}.`, `About ${plural(m.missingGames, '', '', 'more analysed game is', 'more analysed games are')} needed for a certain verdict.`)
      if (m.skill === 'timeTrouble' || m.skill === 'hasty') return t('Dafür fehlen Uhrzeiten. Lade ältere Online-Partien neu, dann kommen sie dazu.', 'The clock times are missing. Load older online games again to add them.')
      return t('Dazu gab es in deinen Partien noch keine Stellung.', 'Your games had no such position yet.')
    }
    return m.verdict === 'unclear' || !m.ratio ? cases(m) : `${counted(m.skill, m.count)}, ${expected(m)}`
  }

  function happened(m: SkillResult): string {
    if ((TRADES as readonly Skill[]).includes(m.skill)) return t(`Falsch waren ${m.count} von ${m.chances}.`, `${m.count} of ${m.chances} were wrong.`)
    return t(`Das kam ${m.count}-mal vor.`, `This happened ${m.count === 1 ? 'once' : `${m.count} times`}.`)
  }

  const day = (e: Example) => (e.game.playedAt === null ? '' : `${new Date(e.game.playedAt).toLocaleDateString(locale())}, `)

  function rate(event: Event & { currentTarget: HTMLInputElement }) {
    const n = event.currentTarget.valueAsNumber
    profile.setOwnRating(n >= 100 && n <= 3500 ? Math.round(n) : null)
  }
</script>

{#snippet row(m: SkillResult, place: string)}
    <details ontoggle={(e) => (opened[`${place} ${m.skill}`] = e.currentTarget.open)}>
      <summary>
        <span class="verdict {m.verdict}"><span aria-hidden="true">{label(m).icon}</span> {label(m).text}</span>
        <span class="text"><strong>{abilityName(m.skill)}</strong> <span class="note">{summary(m)}</span> <span class="trend">{TRENDS[m.trend]()}</span></span>
        {#if m.rate && m.verdict !== 'unknown'}<Bars rate={m.rate} verdict={m.verdict} skill={m.skill} />{/if}
      </summary>
      <p>{RULES[m.skill]()} {happened(m)}</p>
      {#if m.trend !== 'unknown'}
        <p>{t(`Letzte drei Monate: ${compared(m.recent.ratio!)}. Davor: ${compared(m.earlier.ratio!)}.`, `Last three months: ${compared(m.recent.ratio!)}. Before: ${compared(m.earlier.ratio!)}.`)}</p>
      {:else}
        <p class="note">{t('Für einen Trend gibt es noch zu wenig Fälle aus den letzten drei Monaten oder aus der Zeit davor.', 'There are too few cases from the last three months or from before for a trend.')}</p>
      {/if}
      {#if m.months.length > 1}<RatioChart months={m.months} />{/if}
      {#if m.examples.length}
        <h3>{t('Letzte Beispiele', 'Latest examples')}</h3>
        <p class="note">{t('Roter Pfeil: dein Zug. Grüner Pfeil: der bessere Zug.', 'Red arrow: your move. Green arrow: the better move.')}</p>
        <ul class="examples">
          {#each m.examples as e (`${e.game.id}-${e.ply}`)}
            <li>
              {#if opened[`${place} ${m.skill}`]}
                <Board fen={positionsOf(e.game)[e.ply]} flipped={e.game.color === 'black'} played={e.played} better={e.better} label={t('Stellung vor deinem Zug', 'Position before your move')} />
              {/if}
              <div>
                {day(e)}{#if linkTo(e.game, e.ply)}<a href={linkTo(e.game, e.ply)} target="_blank" rel="noreferrer">{t('gegen', 'against')} {e.game.opponent}</a>{:else}{t('gegen', 'against')} {e.game.opponent}{/if}<br />
                <span class="weakness">{t('Dein Zug', 'Your move')}: {moveNumber(e.ply)}&nbsp;{san(e.played)}</span>
                {#if e.better}<br /><span class="strength">{t('Besser', 'Better')}: {san(e.better)}</span>{/if}
                {#if e.answer}<br />{t('Starke Antwort', 'Strong answer')}: {san(e.answer)}{/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </details>
{/snippet}

{#snippet parts(skill: Skill)}
  {#each partsOf(skill) as part (part.title)}
    <h4>{part.title}</h4>
    <ul class="parts">
      {#each part.skills as p (p.skill)}<li>{@render row(p, skill)}{@render parts(p.skill)}</li>{/each}
    </ul>
  {/each}
{/snippet}

{#snippet group(title: string, items: string[], look = '')}
  {#if items.length}
    <div class="group">
      <strong class={look}>{title}</strong>
      <ul>{#each items as item (item)}<li>{item}</li>{/each}</ul>
    </div>
  {/if}
{/snippet}

{#snippet side(m: SkillResult)}
  <td class={m.verdict}>
    <span aria-hidden="true">{label(m).icon}</span> {label(m).text}
    {#if m.usual}<br /><span class="note">{cases(m)}{proven(m) && m.ratio ? `, ${expected(m)}` : ''}</span>{/if}
  </td>
{/snippet}

{#if result && (result.games || result.unrated)}
  <section aria-labelledby="skills">
    <h2 id="skills">{t('Stärken und Schwächen', 'Strengths and weaknesses')}</h2>
    {#if profile.busy}<p class="note" role="status">{t('Deine Partien werden ausgewertet …', 'Evaluating your games …')}</p>{/if}
    {#if result?.unrated}
      <label class="rating">
        {t(`${plural(result.unrated, 'Partie hat', 'Partien haben', '', '')} keine Wertung. Deine heutige DWZ oder Elo:`, `${plural(result.unrated, '', '', 'game has', 'games have')} no rating. Your current national or FIDE rating:`)}
        <input type="number" min="100" max="3500" value={profile.ownRating} onchange={rate} />
      </label>
    {/if}
    {#if split}
      <h3>{t('Am Brett und online', 'Over the board and online')}</h3>
      <table class="sides">
        <thead>
          <tr>
            <th>{t('Bereich', 'Area')}</th>
            <th>{t('Am Brett', 'Over the board')}<br /><span class="note">{plural(split.board.games, 'Partie', 'Partien', 'game', 'games')}</span></th>
            <th>{t('Online', 'Online')}<br /><span class="note">{plural(split.online.games, 'Partie', 'Partien', 'game', 'games')}</span></th>
          </tr>
        </thead>
        <tbody>
          {#each sides as s (s.skill)}<tr><td>{abilityName(s.skill)}</td>{@render side(s.board)}{@render side(s.online)}</tr>{/each}
        </tbody>
      </table>
      <p class="note">{t('Verglichen wirst du jeweils mit Spielern deiner Stärke. „Üblich“ ist, wie viele es bei ihnen in denselben Partien wären. „Eher“ heißt: Die Zahl weicht ab, es kann aber noch Zufall sein.', 'Each side is compared with players of your strength. “Usual” is how many they would have in the same games. “Rather” means that the number differs, but it may still be chance.')}</p>
      <div class="order" role="group" aria-label={t('Welche Partien', 'Which games')}>
        <button type="button" aria-pressed={view === 'all'} onclick={() => (view = 'all')}>{t('Alles zusammen', 'All together')}</button>
        <button type="button" aria-pressed={view === 'board'} onclick={() => (view = 'board')}>{t('Nur am Brett', 'Only over the board')}</button>
        <button type="button" aria-pressed={view === 'online'} onclick={() => (view = 'online')}>{t('Nur online', 'Only online')}</button>
      </div>
    {/if}
    {#if result?.games}
      {#if open > PROVISIONAL}
        <p class="provisional">
          {t(
            'Zwischenstand: Es sind noch nicht alle Partien analysiert. Auf Lichess lässt man oft gerade die guten Partien analysieren. Lass deshalb erst die Analyse durchlaufen, bevor du dich auf die Urteile verlässt.',
            'Interim result: not all games are analysed yet. On Lichess people often request an analysis for their good games. So let the analysis finish before you rely on the verdicts.',
          )}
        </p>
      {/if}
      {#if result.mistakes}
        <h3>{t('Wo passieren die meisten Fehler?', 'Where do most mistakes happen?')}</h3>
        <p class="note">
          {t(
            `Alle ${plural(result.mistakes, 'Fehler', 'Fehler', '', '')} aus ${plural(result.games, 'Partie', 'Partien', '', '')}. Hier gibt es am meisten zu holen, auch wenn andere dieselben Fehler machen.`,
            `All ${plural(result.mistakes, '', '', 'mistake', 'mistakes')} from ${plural(result.games, '', '', 'game', 'games')}. This is where you can gain the most, even if others make the same mistakes.`,
          )}
        </p>
        <Amounts totals={result.totals} mistakes={result.mistakes} />
      {/if}
      <h3>{t('Was machst du anders als gleich starke Spieler?', 'What do you do differently from equally strong players?')}</h3>
      <div class="groups">
        {@render group(t('Schwächen', 'Weaknesses'), weak, 'weakness')}
        {@render group(t('Stärken', 'Strengths'), strong, 'strength')}
        {#if view === 'all'}{@render group(t('Am Brett fällt auf', 'Striking over the board'), striking.map((m) => `${abilityInList(m.skill)} (${cases(m)})`))}{/if}
        {@render group(t('Eher schwächer, aber noch nicht sicher', 'Rather weaker, but not certain yet'), suspects, 'dim')}
        {@render group(t('Eher stärker, aber noch nicht sicher', 'Rather stronger, but not certain yet'), hopes, 'dim')}
      </div>
      {#if !weak.length && !strong.length}
        <p>
          {t(
            `Aus ${plural(result.games, 'Partie', 'Partien', '', '')} steht noch keine Stärke oder Schwäche sicher fest. Meist braucht es einige hundert.`,
            `${plural(result.games, '', '', 'game is', 'games are')} not enough for a certain strength or weakness yet. Mostly it takes a few hundred.`,
          )}
        </p>
      {/if}
      {#if library.games.length < library.all.length}
        <p class="note">
          {t(`Wegen deines Startdatums zählen nur ${library.games.length} von ${library.all.length} Partien.`, `Because of your start date only ${library.games.length} of ${library.all.length} games count.`)}
          <button type="button" class="link" onclick={() => library.setFrom({ ...library.from, on: false })}>{t('Alle Partien zählen', 'Count all games')}</button>
        </p>
      {/if}
      <h3>{t('Das Wichtigste zu jedem Thema', 'The most important of each topic')}</h3>
      <p class="note">{t('Hier steht, wo du deutlich abweichst, und zu jedem Thema mindestens das Auffälligste. Klapp eine Zeile auf, dann siehst du deine letzten Beispiele auf dem Brett.', 'This shows where you clearly differ, and for each topic at least the most striking result. Open a row to see your latest examples on the board.')}</p>
      <details class="method">
        <summary>{t('So liest du die Zahlen', 'How to read the numbers')}</summary>
        <ul class="terms">
          <li><strong>{t('Bereiche', 'Areas')}</strong> {t('heißen nach dem, was man dafür können muss. Gezählt werden meist die Fehler dabei. Wer weniger macht als andere, hat dort eine Stärke.', 'are named after what they take. Mostly the mistakes in them are counted. Whoever makes fewer than others has a strength there.')}</li>
          <li><strong>{t('„Andere“', '“Others”')}</strong> {t('sind Spieler mit deiner Wertung und Bedenkzeit.', 'are players with your rating and time control.')}</li>
          <li><strong>{t('„8 % der Partien“', '“8% of the games”')}</strong> {t('heißt: In 8 von 100 Partien passiert der Fehler mindestens einmal. Die Balken zeigen deine bisherigen Partien.', 'means that it happens at least once in 8 of 100 games. The bars show your games so far.')}</li>
          <li><strong>{t('„Vermutlich 20 % öfter“', '“Probably 20% more often”')}</strong> {t('ist vorsichtiger: So groß bleibt der Abstand vermutlich, wenn man den Zufall abzieht.', 'is more careful: that is how large the difference probably stays without the part that is chance.')}</li>
        </ul>
      </details>
      <div class="order" role="group" aria-label={t('Reihenfolge', 'Order')}>
        <button type="button" aria-pressed={order === 'verdict'} onclick={() => (order = 'verdict')}>{t('Nach Vergleich', 'By comparison')}</button>
        <button type="button" aria-pressed={order === 'count'} onclick={() => (order = 'count')}>{t('Nach Menge', 'By amount')}</button>
      </div>
      {#each themes as { theme, roots, shown, count } (theme)}
        <h3 class="area">{AREAS[theme]()}</h3>
        <ul class="skills">
          {#each shown as m (m.skill)}<li>{@render row(m, 'top')}</li>{/each}
        </ul>
        {#if count > shown.length}
          <details class="more" ontoggle={(e) => e.target === e.currentTarget && (unfolded[theme] = e.currentTarget.open)}>
            <summary>{t(`Alle ${count} Bereiche: ${AREAS[theme]()}`, `All ${count} areas: ${AREAS[theme]()}`)}</summary>
            {#if unfolded[theme]}
              <ul class="skills">
                {#each roots as m (m.skill)}<li>{@render row(m, 'all')}{@render parts(m.skill)}</li>{/each}
              </ul>
            {/if}
          </details>
        {/if}
      {/each}

      {#if result.openings.length}
        <h3>{t('Eröffnungen', 'Openings')}</h3>
        <div class="scroll">
          <table>
            <thead><tr><th>{t('Eröffnung', 'Opening')}</th><th>{t('Urteil', 'Verdict')}</th><th class="num">{t('Partien', 'Games')}</th><th class="num">{t('Punkte', 'Score')}</th><th class="num">{t('Stellung nach Zug 10', 'Position after move 10')}</th></tr></thead>
            <tbody>
              {#each allOpenings ? result.openings : openingsShown as o (`${o.color}-${o.name}`)}
                <tr>
                  <td>{openingName(o)}</td>
                  <td class={o.verdict}>{VERDICTS[o.verdict].text()}</td>
                  <td class="num">{o.games}</td>
                  <td class="num">{o.score.toLocaleString(locale(), { style: 'percent' })}</td>
                  <td class="num">{o.difference > 0 ? '+' : ''}{Math.round(o.difference)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if result.openings.length > openingsShown.length}<button type="button" onclick={() => (allOpenings = !allOpenings)}>{allOpenings ? t('Weniger zeigen', 'Show less') : t(`Alle ${result.openings.length} zeigen`, `Show all ${result.openings.length}`)}</button>{/if}
        <p class="note">
          {t(
            'Die letzte Spalte zeigt, wie viele Prozentpunkte Gewinnchance du nach zehn Zügen über oder unter dem Üblichen in dieser Eröffnung liegst. Danach richtet sich das Urteil. Es braucht mindestens acht Partien.',
            'The last column shows how many percentage points of winning chances you are above or below what is usual in this opening after ten moves. The verdict follows from it. It needs at least eight games.',
          )}
        </p>
      {/if}
      <p class="note">
        {t(
          `Grundlage: ${plural(result.games, 'analysierte Partie', 'analysierte Partien', '', '')} mit ${plural(result.mistakes, 'Fehler', 'Fehlern', '', '')}. Bei ${result.unnamed} davon greift keine Taktikregel, meist sind es längere Kombinationen oder Positionsfehler.`,
          `Based on ${plural(result.games, '', '', 'analysed game', 'analysed games')} with ${plural(result.mistakes, '', '', 'mistake', 'mistakes')}. No tactical rule fits ${result.unnamed} of them, mostly longer combinations or positional mistakes.`,
        )}
      </p>
      <details class="method">
        <summary>{t('So wird verglichen', 'How the comparison works')}</summary>
        <p>
          {t(
            'Beim Tauschen zeigen die Balken den Anteil der Tausche, die falsch waren. Neue und lange Partien zählen mehr, deshalb passen die Balken nicht genau zur Zahl der Fälle.',
            'For trades the bars show the share of the trades that were wrong. Recent and long games count more, so the bars do not match the number of cases exactly.',
          )}
        </p>
        <p>
          {t(
            'Online-Partien werden mit Partien auf Lichess von Spielern gleicher Wertung und mit gleicher Bedenkzeit verglichen. Partien am Brett werden mit Turnierpartien von Spielern gleicher Elo verglichen, denn dort passieren nur etwa halb so viele Fehler wie online. Aufregung oder mehr Ernst stecken schon in deiner Wertung.',
            'Online games are compared with Lichess games of players with the same rating and time control. Games over the board are compared with tournament games of players with the same FIDE rating, because only about half as many mistakes happen there as online. Nerves or more care are already part of your rating.',
          )}
          {result.chesscom.common
            ? t(
                `Bei Chess.com rechnen wir ${result.chesscom.offset} Punkte dazu. Das ergibt sich aus deinen eigenen Wertungen auf beiden Seiten, bei gleicher Bedenkzeit im selben Halbjahr.`,
                `We add ${result.chesscom.offset} points to Chess.com ratings. This follows from your own ratings on both sites, with the same time control in the same half year.`,
              )
            : t(
                `Bei Chess.com rechnen wir grob ${result.chesscom.offset} Punkte dazu. Hast du auf beiden Seiten genug Partien aus demselben Halbjahr, nehmen wir deinen eigenen Abstand.`,
                `We add roughly ${result.chesscom.offset} points to Chess.com ratings. With enough games on both sites from the same half year we use your own difference.`,
              )}
        </p>
        <p>
          {t(
            'Eine Stärke oder Schwäche steht nur da, wenn der Abstand mindestens ein Viertel beträgt und kaum Zufall sein kann. Für die Teilgebiete der Phasen ist die Hürde höher, weil es viele sind. Im Test mit 83 Spielern zeigten sich in späteren Partien 84 % der Schwächen und 93 % der Stärken wieder. Partien mit mehr Gewicht zählen mehr. Der Trend nimmt deine heutige Wertung als festen Maßstab, damit Fortschritt sichtbar bleibt.',
            'A strength or weakness is only shown if the difference is at least a quarter and unlikely to be chance. The bar is higher for the areas of the phases, because there are many of them. In a test with 83 players 84% of the weaknesses and 93% of the strengths showed again in later games. Games with more weight count more. The trend uses your current rating as a fixed measure, so that progress stays visible.',
          )}
        </p>
      </details>
    {/if}
  </section>
{/if}

<style>
  ul { list-style: none; padding: 0; margin: 0 0 0.8rem; display: grid; gap: 0.6rem; }
  .scroll { overflow-x: auto; margin-bottom: 0.8rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
  th { text-align: left; color: var(--text-dim); font-weight: 500; }
  th, td { padding: 0.4rem 0.8rem 0.4rem 0; border-bottom: 1px solid var(--border); white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  li > details { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.8rem 1.1rem; }
  summary { cursor: pointer; }
  li > details > summary { display: grid; grid-template-columns: 7.8rem 1fr 15rem; align-items: center; gap: 0.3rem 0.8rem; }
  @media (max-width: 640px) {
    li > details > summary { grid-template-columns: 1fr; }
  }
  .verdict { font-size: 0.9rem; min-width: 7.8rem; color: var(--text-dim); }
  .weakness { color: var(--bad); }
  .strength { color: var(--good); }
  .sides th, .sides td { white-space: normal; vertical-align: top; }
  .sides .note { font-size: 0.88rem; font-weight: 400; }
  .order { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .order button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .area { font-size: 1rem; }
  .groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: 1rem 1.5rem; margin: 0.6rem 0 1rem; }
  .group ul, .terms { list-style: disc; padding-left: 1.2rem; margin: 0.3rem 0 0; gap: 0.25rem; }
  .terms { gap: 0.5rem; margin: 0.6rem 0 1rem; max-width: 70ch; font-size: 0.95rem; }
  .dim { color: var(--text-dim); }
  .text > .note { display: block; }
  .method { margin: 0.5rem 0 0.8rem; }
  .provisional { border-left: 3px solid var(--accent); padding-left: 0.8rem; }
  .trend { font-size: 0.9rem; white-space: nowrap; }
  h3 { margin: 1.1rem 0 0.6rem; }
  h4 { margin: 0.8rem 0 0.4rem 1.2rem; font-size: 0.9rem; font-weight: 500; color: var(--text-dim); }
  .parts { margin-left: 1.2rem; gap: 0.35rem; }
  .parts > li > details { padding: 0.5rem 0.9rem; }
  .examples { grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: 1rem; margin: 0.4rem 0 0; font-size: 0.95rem; }
  .examples li { display: grid; gap: 0.4rem; align-content: start; }
  a { color: var(--accent); }
  .method > summary, .more > summary { color: var(--accent); }
  .more > summary { font-size: 0.95rem; }
  .more[open] > summary { margin-bottom: 0.6rem; }
  .rating { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.9rem; font-size: 0.95rem; }
  .rating input { width: 6.5rem; }
</style>

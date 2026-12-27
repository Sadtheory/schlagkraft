import { CAPTURES, THEMES, type Skill } from '../analysis/skills'
import type { OpeningResult } from '../analysis/openings'
import { TRADES } from '../analysis/subareas'
import type { MistakeKind } from '../analysis/tactics'
import { MATERIAL, type Topic } from '../plan/material'
import { language, t } from '../state/i18n.svelte'
import { localName } from './opening-names'

export const SKILL_NAMES: Record<Skill, () => string> = {
  missedMate: () => t('Matt übersehen', 'Missed mates'),
  missedCapture: () => t('Materialgewinn übersehen', 'Missed captures'),
  missedFork: () => t('Gabel übersehen', 'Missed forks'),
  allowedMate: () => t('Matt zugelassen', 'Allowed mates'),
  hungPiece: () => t('Figur eingestellt', 'Hung pieces'),
  allowedFork: () => t('Gabel zugelassen', 'Allowed forks'),
  opening: () => t('Eröffnungsphase', 'Opening phase'),
  development: () => t('Entwicklung vernachlässigt', 'Neglected development'),
  kingInCentre: () => t('König in der Mitte', 'King in the centre'),
  centrePawns: () => t('Fehler mit Zentrumsbauern', 'Centre pawn mistakes'),
  flankPawns: () => t('Fehler mit Flügelbauern', 'Flank pawn mistakes'),
  inBook: () => t('Fehler in der Theorie', 'Mistakes in opening theory'),
  afterBook: () => t('Fehler direkt nach der Theorie', 'Mistakes right after theory'),
  middlegame: () => t('Mittelspiel', 'Middlegame'),
  attack: () => t('Eigener Königsangriff', 'Attacking the king'),
  defence: () => t('Verteidigung des Königs', 'Defending the king'),
  quiet: () => t('Stellungen ohne Königsangriff', 'Positions without an attack'),
  transition: () => t('Übergang ins Endspiel', 'Transition to the endgame'),
  tacticalMistake: () => t('Taktische Fehler', 'Tactical mistakes'),
  positionalMistake: () => t('Positionsfehler', 'Positional mistakes'),
  badTrade: () => t('Falscher Abtausch', 'Bad trades'),
  badPawnMove: () => t('Falsche Bauernzüge', 'Bad pawn moves'),
  midMate: () => t('Matt', 'Mate'),
  midMaterial: () => t('Material', 'Material'),
  midFork: () => t('Gabel', 'Fork'),
  midPin: () => t('Fesselung und Spieß', 'Pin and skewer'),
  midDiscovered: () => t('Abzugsangriff', 'Discovered attack'),
  midRecapture: () => t('Falsch geschlagen', 'Wrong capture'),
  midCheck: () => t('Starkes Schach', 'Strong check'),
  midCapture: () => t('Anderer Schlagzug', 'Other capture'),
  midPawnLost: () => t('Bauer eingestellt', 'Pawn hung'),
  midPawnMissed: () => t('Bauer nicht genommen', 'Pawn not taken'),
  midTradeAllowed: () => t('Guten Tausch zugelassen', 'Good trade allowed'),
  midTradeMissed: () => t('Guten Tausch verpasst', 'Good trade missed'),
  midPawnTrade: () => t('Bauerntausch', 'Pawn trade'),
  midDefender: () => t('Verteidiger beseitigt', 'Defender removed'),
  midSacrifice: () => t('Opfer', 'Sacrifice'),
  midCounter: () => t('Gegenschlag', 'Counterstrike'),
  midMissed: () => t('Eigene Chance übersehen', 'Own chance missed'),
  midAllowed: () => t('Antwort des Gegners übersehen', 'Answer of the opponent missed'),
  bishopForKnight: () => t('Läufer gegen Springer getauscht', 'Bishop traded for a knight'),
  knightForBishop: () => t('Springer gegen Läufer getauscht', 'Knight traded for a bishop'),
  minorTrade: () => t('Gleiche Leichtfiguren getauscht', 'Same minor pieces traded'),
  rookTrade: () => t('Türme getauscht', 'Rooks traded'),
  queenTrade: () => t('Damen getauscht', 'Queens traded'),
  missedPlan: () => t('Planfindung', 'Finding a plan'),
  missedLever: () => t('Bauernhebel verpasst', 'Missed pawn levers'),
  badLever: () => t('Falscher Bauernhebel', 'Wrong pawn levers'),
  missedPawnPush: () => t('Bauernvorstoß verpasst', 'Missed pawn advances'),
  missedFile: () => t('Offene Linie verpasst', 'Missed open files'),
  missedOutpost: () => t('Vorposten verpasst', 'Missed outposts'),
  missedTrade: () => t('Guten Abtausch verpasst', 'Missed good trades'),
  weakenedPawns: () => t('Bauernstruktur geschwächt', 'Weakened pawn structure'),
  weakenedKing: () => t('Königsstellung geschwächt', 'Weakened king position'),
  endgame: () => t('Endspiel', 'Endgame'),
  pawnEndgame: () => t('Bauernendspiel', 'Pawn endgames'),
  rookEndgame: () => t('Turmendspiel', 'Rook endgames'),
  rookMinorEndgame: () => t('Turm und Leichtfigur', 'Rook and minor piece endgames'),
  bishopEndgame: () => t('Läuferendspiel', 'Bishop endgames'),
  knightEndgame: () => t('Springerendspiel', 'Knight endgames'),
  bishopKnightEndgame: () => t('Läufer gegen Springer', 'Bishop against knight'),
  queenEndgame: () => t('Damenendspiel', 'Queen endgames'),
  queenRookEndgame: () => t('Dame und Turm', 'Queen and rook endgames'),
  queenMinorEndgame: () => t('Dame und Leichtfigur', 'Queen and minor piece endgames'),
  timeTrouble: () => t('Fehler in Zeitnot', 'Mistakes in time trouble'),
  hasty: () => t('Zu schnelle Fehler', 'Hasty mistakes'),
  wastedWin: () => t('Gewonnene Partie nicht gewonnen', 'Won games not won'),
  savedGame: () => t('Verlorene Partie gerettet', 'Lost games saved'),
}

/** Most names describe a mistake. In a list of strengths they would read the wrong way round. */
const AS_STRENGTH: Partial<Record<Skill, () => string>> = {
  missedMate: () => t('Matt selten übersehen', 'Few missed mates'),
  missedCapture: () => t('Materialgewinn selten übersehen', 'Few missed captures'),
  missedFork: () => t('Gabeln selten übersehen', 'Few missed forks'),
  allowedMate: () => t('Matt selten zugelassen', 'Few allowed mates'),
  hungPiece: () => t('Figuren selten eingestellt', 'Few hung pieces'),
  allowedFork: () => t('Gabeln selten zugelassen', 'Few allowed forks'),
  development: () => t('Gute Entwicklung', 'Good development'),
  kingInCentre: () => t('Wenig Fehler mit König in der Mitte', 'Few mistakes with the king in the centre'),
  centrePawns: () => t('Wenig Fehler mit Zentrumsbauern', 'Few centre pawn mistakes'),
  flankPawns: () => t('Wenig Fehler mit Flügelbauern', 'Few flank pawn mistakes'),
  inBook: () => t('Sicher in der Theorie', 'Solid in opening theory'),
  afterBook: () => t('Sicher direkt nach der Theorie', 'Solid right after theory'),
  tacticalMistake: () => t('Wenig taktische Fehler', 'Few tactical mistakes'),
  positionalMistake: () => t('Wenig Positionsfehler', 'Few positional mistakes'),
  badTrade: () => t('Selten falscher Abtausch', 'Few bad trades'),
  midMissed: () => t('Eigene Chancen selten übersehen', 'Few own chances missed'),
  midAllowed: () => t('Antworten des Gegners selten übersehen', 'Few answers of the opponent missed'),
  bishopForKnight: () => t('Läufer gegen Springer gut getauscht', 'Good trades of bishop for knight'),
  knightForBishop: () => t('Springer gegen Läufer gut getauscht', 'Good trades of knight for bishop'),
  minorTrade: () => t('Gleiche Leichtfiguren gut getauscht', 'Good trades of the same minor pieces'),
  rookTrade: () => t('Türme gut getauscht', 'Good rook trades'),
  queenTrade: () => t('Damen gut getauscht', 'Good queen trades'),
  badPawnMove: () => t('Wenig falsche Bauernzüge', 'Few bad pawn moves'),
  missedLever: () => t('Bauernhebel selten verpasst', 'Few missed pawn levers'),
  badLever: () => t('Selten falscher Bauernhebel', 'Few wrong pawn levers'),
  missedPawnPush: () => t('Bauernvorstöße selten verpasst', 'Few missed pawn advances'),
  missedFile: () => t('Offene Linien selten verpasst', 'Few missed open files'),
  missedOutpost: () => t('Vorposten selten verpasst', 'Few missed outposts'),
  missedTrade: () => t('Guten Abtausch selten verpasst', 'Few missed good trades'),
  weakenedPawns: () => t('Bauernstruktur selten geschwächt', 'Pawn structure rarely weakened'),
  weakenedKing: () => t('Königsstellung selten geschwächt', 'King position rarely weakened'),
  timeTrouble: () => t('Wenig Fehler in Zeitnot', 'Few mistakes in time trouble'),
  hasty: () => t('Wenig zu schnelle Fehler', 'Few hasty mistakes'),
  wastedWin: () => t('Gewonnene Partien sicher gewonnen', 'Won games safely won'),
  savedGame: () => t('Verlorene Partien oft gerettet', 'Lost games often saved'),
}

/** The name for a list of strengths or of weaknesses */
export function nameAs(skill: Skill, verdict: 'strength' | 'weakness'): string {
  if (([...THEMES, ...CAPTURES] as Skill[]).includes(skill)) {
    const theme = SKILL_NAMES[skill]()
    return verdict === 'strength' ? t(`Wenig taktische Fehler im Mittelspiel (${theme})`, `Few tactical mistakes in the middlegame (${theme})`) : t(`Taktische Fehler im Mittelspiel (${theme})`, `Tactical mistakes in the middlegame (${theme})`)
  }
  if (verdict === 'strength') return (AS_STRENGTH[skill] ?? SKILL_NAMES[skill])()
  // The only skill where more is better
  if ((TRADES as readonly Skill[]).includes(skill)) return `${SKILL_NAMES.badTrade()} (${SKILL_NAMES[skill]().replace(/ getauscht| traded/, '')})`
  return skill === 'savedGame' ? t('Verlorene Partien selten gerettet', 'Lost games rarely saved') : SKILL_NAMES[skill]()
}

/** All mistakes of a kind, in every phase */
export const KIND_NAMES: Record<MistakeKind, () => string> = {
  tactical: () => t('Taktik', 'Tactics'),
  positional: () => t('Position', 'Positional play'),
  pawn: () => t('Bauernzüge', 'Pawn moves'),
  trade: () => t('Abtausch', 'Trades'),
}

/** The names of the openings are English, as on Lichess */
export const openingName = (o: Pick<OpeningResult, 'name' | 'color'>) => `${localName(o.name)} ${o.color === 'white' ? t('mit Weiß', 'as White') : t('mit Schwarz', 'as Black')}`

/** For rounds of puzzles from own mistakes */
export const topicName = (topic: Skill) => (topic === 'badTrade' ? t('Abtauschen oder nicht?', 'To trade or not to trade?') : SKILL_NAMES[topic]())

export const TOPIC_NAMES: Record<Topic, () => string> = {
  tactics: () => t('Taktik', 'Tactics'),
  endgame: () => t('Endspiel', 'Endgame'),
  trades: () => t('Abtausch', 'Trades'),
  strategy: () => t('Strategie', 'Strategy'),
  openings: () => t('Eröffnung', 'Openings'),
  practice: () => t('Zeit und Entscheidungen', 'Time and decisions'),
}

/** The title in the chosen language if the book is known and translated */
export function bookTitle(title: string): string {
  const known = MATERIAL.find((m) => m.title === title)
  return known?.translation && known.language !== language.current ? known.translation : title
}

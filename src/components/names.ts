import { CAPTURES, THEMES, type Skill } from '../analysis/skills'
import type { OpeningResult } from '../analysis/openings'
import { TRADES } from '../analysis/subareas'
import type { MistakeKind } from '../analysis/tactics'
import { MATERIAL, type Topic } from '../plan/material'
import { language, t } from '../state/i18n.svelte'
import { localName } from './opening-names'

/** Names of phases and of mistakes */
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
  badTrade: () => t('Fehler beim Abtausch', 'Trading mistakes'),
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
  midPawnTrade: () => t('Fehler beim Bauerntausch', 'Pawn trade mistakes'),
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
  hasty: () => t('Fehler durch zu schnelles Ziehen', 'Mistakes by moving too fast'),
  wastedWin: () => t('Gewinnstellung vergeben', 'Won positions wasted'),
  savedGame: () => t('Verlorene Partie gerettet', 'Lost games saved'),
}

/** What a player can do. Strengths and weaknesses are named like this, because the name of a mistake would read the wrong way round next to "strength". */
const ABILITIES: Partial<Record<Skill, () => string>> = {
  missedMate: () => t('Matt finden', 'Finding mates'),
  missedCapture: () => t('Material gewinnen', 'Winning material'),
  missedFork: () => t('Gabeln finden', 'Finding forks'),
  allowedMate: () => t('Matt verhindern', 'Preventing mates'),
  hungPiece: () => t('Figuren sichern', 'Keeping pieces safe'),
  allowedFork: () => t('Gabeln verhindern', 'Preventing forks'),
  development: () => t('Figuren entwickeln', 'Developing pieces'),
  kingInCentre: () => t('Spiel mit König in der Mitte', 'Play with the king in the centre'),
  centrePawns: () => t('Zentrumsbauern richtig ziehen', 'Moving centre pawns well'),
  flankPawns: () => t('Flügelbauern richtig ziehen', 'Moving flank pawns well'),
  inBook: () => t('Eröffnungstheorie', 'Opening theory'),
  afterBook: () => t('Spiel direkt nach der Theorie', 'Play right after theory'),
  attack: () => t('König angreifen', 'Attacking the king'),
  defence: () => t('König verteidigen', 'Defending the king'),
  tacticalMistake: () => t('Taktik im Mittelspiel', 'Tactics in the middlegame'),
  positionalMistake: () => t('Positionsspiel', 'Positional play'),
  badTrade: () => t('Richtig abtauschen', 'Trading well'),
  badPawnMove: () => t('Bauern richtig ziehen', 'Moving pawns well'),
  midFork: () => t('Gabeln', 'Forks'),
  midRecapture: () => t('Richtig schlagen', 'Capturing the right way'),
  midCheck: () => t('Starke Schachs', 'Strong checks'),
  midCapture: () => t('Andere Schlagzüge', 'Other captures'),
  midPawnLost: () => t('Bauern sichern', 'Keeping pawns safe'),
  midPawnMissed: () => t('Bauern gewinnen', 'Winning pawns'),
  midTradeAllowed: () => t('Gute Tausche des Gegners verhindern', 'Preventing good trades'),
  midTradeMissed: () => t('Gute Tausche finden', 'Finding good trades'),
  midPawnTrade: () => t('Bauern tauschen', 'Trading pawns'),
  midDefender: () => t('Verteidiger beseitigen', 'Removing defenders'),
  midMissed: () => t('Eigene Chancen sehen', 'Seeing own chances'),
  midAllowed: () => t('Antworten des Gegners sehen', 'Seeing answers of the opponent'),
  bishopForKnight: () => t('Läufer gegen Springer tauschen', 'Trading bishop for knight'),
  knightForBishop: () => t('Springer gegen Läufer tauschen', 'Trading knight for bishop'),
  minorTrade: () => t('Gleiche Leichtfiguren tauschen', 'Trading the same minor pieces'),
  rookTrade: () => t('Türme tauschen', 'Trading rooks'),
  queenTrade: () => t('Damen tauschen', 'Trading queens'),
  missedLever: () => t('Bauernhebel finden', 'Finding pawn levers'),
  badLever: () => t('Bauernhebel richtig einsetzen', 'Using pawn levers well'),
  missedPawnPush: () => t('Bauern vorstoßen', 'Advancing pawns'),
  missedFile: () => t('Offene Linien nutzen', 'Using open files'),
  missedOutpost: () => t('Vorposten nutzen', 'Using outposts'),
  missedTrade: () => t('Guten Abtausch finden', 'Finding good exchanges'),
  weakenedPawns: () => t('Bauernstruktur bewahren', 'Keeping the pawn structure'),
  weakenedKing: () => t('Königsstellung schützen', 'Protecting the king position'),
  timeTrouble: () => t('Umgang mit Zeitnot', 'Handling time trouble'),
  hasty: () => t('Zeit zum Nachdenken nehmen', 'Taking time to think'),
  wastedWin: () => t('Gewinnstellungen verwerten', 'Converting won positions'),
  savedGame: () => t('Verluststellungen retten', 'Saving lost positions'),
}

/** The neutral name of an area, for verdicts. Without one of its own the name of the phase or motif is neutral already. */
export const abilityName = (skill: Skill) => (ABILITIES[skill] ?? SKILL_NAMES[skill])()

/** The same for lists, where the area above it is not visible */
export const abilityInList = (skill: Skill) => (([...THEMES, ...CAPTURES] as Skill[]).includes(skill) ? `${abilityName('tacticalMistake')} (${abilityName(skill)})` : abilityName(skill))

/** What goes wrong, for places that count or practise mistakes */
export function mistakeName(skill: Skill): string {
  if (([...THEMES, ...CAPTURES] as Skill[]).includes(skill)) {
    const theme = SKILL_NAMES[skill]()
    return t(`Taktische Fehler im Mittelspiel (${theme})`, `Tactical mistakes in the middlegame (${theme})`)
  }
  if ((TRADES as readonly Skill[]).includes(skill)) return `${t('Falscher Abtausch', 'Bad trades')} (${SKILL_NAMES[skill]().replace(/ getauscht| traded/, '')})`
  // The only skill where more is better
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

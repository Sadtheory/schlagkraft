// What to practise and what to keep in mind, for the plan and the next level.

import type { Skill } from '../analysis/skills'
import type { Theme } from '../plan/plan'
import { t } from '../state/i18n.svelte'

// The same words as on Lichess
export const THEMES: Record<Theme, () => string> = {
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

/** For the opening as long as theory is not worth the time */
export const PRINCIPLES = () => t('Entwickle zuerst alle Leichtfiguren, kämpfe um das Zentrum und rochiere früh. Sieh dir nach jeder Partie an, wo du in den ersten zehn Zügen davon abgewichen bist.', 'First develop all minor pieces, fight for the centre and castle early. After each game look where you left these rules in the first ten moves.')

export const HABITS: Partial<Record<Skill, () => string>> = {
  timeTrouble: () => t('Spiele mit Zuschlag pro Zug. Versuche, nach 20 Zügen noch die Hälfte der Zeit zu haben.', 'Play with an increment. Try to have half of your time left after 20 moves.'),
  hasty: () => t('Sieh vor jedem Zug nach, was der Gegner danach schlagen oder mit Schach angreifen kann. Auch wenn der Zug klar scheint.', 'Before each move check what the opponent can capture or check afterwards, even if the move seems obvious.'),
  wastedWin: () => t('Spiele deine gewonnenen Stellungen aus den Beispielen gegen den Computer zu Ende.', 'Play the won positions from your examples to the end against the computer.'),
  middlegame: () => t('Suche in deinen Beispielen die Stelle, an der dein Plan schiefging, und schreib den besseren Plan in einem Satz auf.', 'Find the moment in your examples where your plan went wrong and write down the better plan in one sentence.'),
  quiet: () => t('Frag dich in ruhigen Stellungen vor jedem Zug, welche deiner Figuren am schlechtesten steht, und verbessere sie.', 'In quiet positions ask yourself before each move which of your pieces is placed worst, and improve it.'),
  transition: () => t('Prüfe vor jedem Damentausch, ob das Endspiel danach für dich gut ist.', 'Before each queen trade check whether the endgame after it is good for you.'),
  positionalMistake: () => t('Schreib zu drei Beispielen auf, was der bessere Zug für deine Stellung getan hätte.', 'For three examples write down what the better move would have done for your position.'),
  badTrade: () => t('Frag dich vor jedem Abtausch, wessen Figur gerade mehr leistet.', 'Before each trade ask yourself whose piece is doing more.'),
  midTradeAllowed: () => t('Prüfe vor jedem Zug, welche deiner Figuren der Gegner abtauschen kann und ob du sie noch brauchst.', 'Before each move check which of your pieces the opponent can trade off and whether you still need them.'),
  midTradeMissed: () => t('Prüfe bei jedem möglichen Abtausch, ob du damit die beste Figur des Gegners loswirst.', 'For each possible trade check whether it removes the best piece of your opponent.'),
  midPawnTrade: () => t('Prüfe vor jedem Bauerntausch, welche Linien sich öffnen und wer sie zuerst nutzen kann.', 'Before each pawn trade check which lines open and who can use them first.'),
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

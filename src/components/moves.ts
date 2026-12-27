import type { Game } from '../model/game'
import { language } from '../state/i18n.svelte'

/** German piece letters */
export const san = (move: string) => (language.current === 'de' ? move.replace(/[NBRQ]/g, (c) => ({ N: 'S', B: 'L', R: 'T', Q: 'D' })[c]!) : move)

export const moveNumber = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? ' …' : '.'}`

/** On Lichess the link opens the position before the move */
export const linkTo = (game: Game, ply: number) => (game.source === 'lichess' && game.url ? `${game.url.split('#')[0]}${game.color === 'black' ? '/black' : ''}#${ply}` : game.url)

<script lang="ts">
  import { Chess, type Square } from 'chess.js'
  import { boardOf } from '../analysis/subareas'
  import { t } from '../state/i18n.svelte'
  import { SHAPES, SIZE } from './pieces'

  interface Props {
    fen: string
    /** seen from Black's side */
    flipped: boolean
    played?: string
    better?: string
    label: string
    /** makes the board playable and gets each legal move in UCI */
    onmove?: (uci: string) => void
  }
  let { fen, flipped, played, better, label, onmove }: Props = $props()

  const PIECES: Record<string, () => string> = {
    k: () => t('König', 'king'), q: () => t('Dame', 'queen'), r: () => t('Turm', 'rook'), b: () => t('Läufer', 'bishop'), n: () => t('Springer', 'knight'), p: () => t('Bauer', 'pawn'),
  }
  const place = (i: number) => (flipped ? { x: 7 - (i % 8), y: 7 - Math.floor(i / 8) } : { x: i % 8, y: Math.floor(i / 8) })
  const squareAt = (x: number, y: number) => (flipped ? `${'hgfedcba'[x]}${y + 1}` : `${'abcdefgh'[x]}${8 - y}`) as Square
  const squares = $derived(boardOf(fen).map((piece, i) => ({ piece, ...place(i), name: squareAt(place(i).x, place(i).y) })))
  const centre = (square: string) => {
    const { x, y } = place((8 - Number(square[1])) * 8 + square.charCodeAt(0) - 97)
    return { x: x + 0.5, y: y + 0.5 }
  }
  const arrow = (san: string) => {
    const move = new Chess(fen).move(san)
    const [a, b] = [centre(move.from), centre(move.to)]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length]
    const neck = { x: b.x - dx * 0.35, y: b.y - dy * 0.35 }
    return { line: `M${a.x},${a.y}L${neck.x},${neck.y}`, head: `${b.x},${b.y} ${neck.x - dy * 0.2},${neck.y + dx * 0.2} ${neck.x + dy * 0.2},${neck.y - dx * 0.2}` }
  }
  const arrows = $derived([...(better ? [{ kind: 'better', ...arrow(better) }] : []), ...(played ? [{ kind: 'played', ...arrow(played) }] : [])])

  let selected = $state<Square | null>(null)
  let promotion = $state<{ from: Square; to: Square } | null>(null)
  /** pointer position in squares while a piece is dragged */
  let drag = $state<{ x: number; y: number } | null>(null)
  /** for the keyboard */
  let cursor = $state<{ x: number; y: number } | null>(null)

  const legal = $derived(onmove ? new Chess(fen).moves({ verbose: true }) : [])
  const targets = $derived(new Set(legal.filter((m) => m.from === selected).map((m) => m.to)))
  $effect(() => {
    // A new position or a locked board ends what was begun
    void [fen, onmove]
    selected = promotion = drag = null
  })

  function go(to: Square): boolean {
    const from = selected
    if (!from || !targets.has(to)) return false
    selected = drag = null
    if (legal.some((m) => m.from === from && m.to === to && m.promotion)) promotion = { from, to }
    else onmove?.(from + to)
    return true
  }
  function press(square: Square) {
    promotion = null
    if (go(square)) return
    selected = legal.some((m) => m.from === square) && square !== selected ? square : null
  }
  function promote(piece: string) {
    const { from, to } = promotion!
    promotion = null
    onmove?.(from + to + piece)
  }

  function pointer(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: ((event.clientX - box.left) / box.width) * 8, y: ((event.clientY - box.top) / box.height) * 8 }
  }
  const under = ({ x, y }: { x: number; y: number }) => (x >= 0 && y >= 0 && x < 8 && y < 8 ? squareAt(Math.floor(x), Math.floor(y)) : null)
  function down(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (!onmove || event.button) return
    cursor = null
    const at = pointer(event)
    const square = under(at)
    if (!square) return
    press(square)
    if (selected) {
      drag = at
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }
  function drop(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (!drag) return
    const square = under(pointer(event))
    drag = null
    // Released on its own square the piece stays selected
    if (square && square !== selected && !go(square)) selected = null
  }

  const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  function key(event: KeyboardEvent) {
    const step = STEPS[event.key]
    if (step) {
      const { x, y } = cursor ?? { x: 4 - step[0], y: 4 - step[1] }
      cursor = { x: Math.max(0, Math.min(7, x + step[0])), y: Math.max(0, Math.min(7, y + step[1])) }
    } else if (event.key === 'Escape') selected = promotion = null
    else if ((event.key === 'Enter' || event.key === ' ') && cursor) press(squareAt(cursor.x, cursor.y))
    else return
    event.preventDefault()
  }
  const spoken = $derived.by(() => {
    if (!cursor) return ''
    const name = squareAt(cursor.x, cursor.y)
    const { piece } = squares.find((s) => s.name === name)!
    const colour = piece && (piece < 'a' ? t('weiß', 'white') : t('schwarz', 'black'))
    return [name, piece && `${PIECES[piece.toLowerCase()]()} ${colour}`, name === selected && t('gewählt', 'selected'), targets.has(name) && t('möglicher Zug', 'legal move')].filter(Boolean).join(', ')
  })
</script>

{#snippet figure(piece: string, x: number, y: number)}
  <g class="piece" transform="translate({x} {y}) scale({1 / SIZE})">
    {#each SHAPES[piece] as shape (shape.d)}<path {...shape} />{/each}
  </g>
{/snippet}

{#snippet drawing()}
  {#each squares as { x, y, name } (name)}
    <rect {x} {y} width="1" height="1" class={[(x + y) % 2 ? 'dark' : 'light', name === selected && 'selected']} />
    {#if onmove && y === 7}<text class="coordinate" x={x + 0.94} y={y + 0.95} text-anchor="end">{name[0]}</text>{/if}
    {#if onmove && x === 0}<text class="coordinate" x={x + 0.05} y={y + 0.22}>{name[1]}</text>{/if}
  {/each}
  {#each squares as { piece, x, y, name } (name)}
    {#if piece && !(drag && name === selected)}{@render figure(piece, x, y)}{/if}
    {#if targets.has(name)}<circle cx={x + 0.5} cy={y + 0.5} r={piece ? 0.45 : 0.15} class={piece ? 'capture' : 'target'} />{/if}
  {/each}
  {#each arrows as a (a.kind)}<g class={['arrow', a.kind]}><path d={a.line} /><polygon points={a.head} /></g>{/each}
{/snippet}

{#if onmove}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg
    viewBox="0 0 8 8" role="application" aria-label={label} tabindex="0" class="playable" data-orientation={flipped ? 'black' : 'white'}
    onpointerdown={down} onpointermove={(e) => drag && (drag = pointer(e))} onpointerup={drop} onpointercancel={() => (drag = null)} onkeydown={key}
  >
    {@render drawing()}
    {#if cursor}<rect class="cursor" x={cursor.x + 0.04} y={cursor.y + 0.04} width="0.92" height="0.92" />{/if}
    {#if drag && selected}
      {#each squares.filter((s) => s.name === selected) as { piece } (piece)}
        {@render figure(piece!, drag.x - 0.5, drag.y - 0.5)}
      {/each}
    {/if}
  </svg>
  <span class="spoken" aria-live="polite">{spoken}</span>
  {#if promotion}
    <div class="row" role="group" aria-label={t('Umwandlung', 'Promotion')}>
      {#each ['q', 'r', 'b', 'n'] as p (p)}<button type="button" onclick={() => promote(p)}><svg class="small" viewBox="0 0 1 1" aria-hidden="true">{@render figure(fen.split(' ')[1] === 'w' ? p.toUpperCase() : p, 0, 0)}</svg>{PIECES[p]()}</button>{/each}
    </div>
  {/if}
{:else}
  <svg viewBox="0 0 8 8" role="img" aria-label={label}>{@render drawing()}</svg>
{/if}

<style>
  svg { display: block; width: 100%; max-width: var(--board, 16.25rem); border-radius: 6px; }
  .playable { touch-action: none; cursor: pointer; user-select: none; -webkit-user-select: none; }
  .light { fill: var(--square-light); }
  .dark { fill: var(--square-dark); }
  rect.selected { fill: #e3c65b; }
  .cursor { fill: none; stroke: #2f5bea; stroke-width: 0.08; }
  .target { fill: #1d8a4b; opacity: 0.6; }
  .capture { fill: none; stroke: #1d8a4b; stroke-width: 0.08; opacity: 0.8; }
  .coordinate { font-size: 0.2px; fill: #1b2330; opacity: 0.75; }
  .piece { fill-rule: evenodd; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .small { display: inline-block; width: 1.8em; height: 1.8em; vertical-align: middle; margin-right: 0.3rem; background: var(--square-dark); border-radius: 4px; }
  .arrow { opacity: 0.85; }
  .arrow path { fill: none; stroke-width: 0.15; stroke-linecap: round; }
  .played path { stroke: #c62f3b; }
  .played polygon { fill: #c62f3b; }
  .better path { stroke: #1d8a4b; }
  .better polygon { fill: #1d8a4b; }
  .row { margin-top: 0.6rem; }
  .spoken { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>

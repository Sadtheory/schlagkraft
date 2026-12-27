<script lang="ts">
  import type { MonthPoint } from '../analysis/profile'
  import { locale, plural, t } from '../state/i18n.svelte'

  import { compared } from './rates'

  interface Props {
    months: MonthPoint[]
  }
  let { months }: Props = $props()

  const HEIGHT = 150
  const PAD = { top: 12, right: 14, bottom: 24, left: 58 }
  let width = $state(480)
  let active = $state<number | null>(null)

  const index = (ms: number) => new Date(ms).getFullYear() * 12 + new Date(ms).getMonth()
  const first = $derived(index(months[0].month))
  const span = $derived(Math.max(1, index(months[months.length - 1].month) - first))
  const top = $derived(Math.max(2, Math.ceil(Math.max(...months.map((m) => m.ratio!)))))
  const x = (m: MonthPoint) => PAD.left + ((index(m.month) - first) / span) * (width - PAD.left - PAD.right)
  const y = (ratio: number) => PAD.top + (1 - ratio / top) * (HEIGHT - PAD.top - PAD.bottom)
  // Months without enough games leave a gap in the line
  const path = $derived(
    months.map((m, i) => `${i && index(m.month) - index(months[i - 1].month) === 1 ? 'L' : 'M'}${x(m)},${y(m.ratio!)}`).join(''),
  )
  const name = (ms: number) => new Date(ms).toLocaleDateString(locale(), { month: 'short', year: 'numeric' })
  const tickName = (n: number) => (n === 0 ? t('nie', 'never') : n === 1 ? t('andere', 'others') : n === 2 ? t('doppelt', 'double') : t(`${n}-fach`, `${n} times`))
  const shown = $derived(months[active ?? months.length - 1] ?? months[months.length - 1])

  function point(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left
    active = months.reduce((best, m, i) => (Math.abs(x(m) - at) < Math.abs(x(months[best]) - at) ? i : best), 0)
  }
</script>

<div bind:clientWidth={width}>
  <svg {width} height={HEIGHT} aria-hidden="true" onpointermove={point} onpointerdown={point} onpointerleave={() => (active = null)}>
    {#each Array.from({ length: top + 1 }, (_, i) => i) as tick (tick)}
      {#if tick === 1 || tick === 0 || tick === top}
        <line class={['grid', tick === 1 && 'typical']} x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} />
        <text x={PAD.left - 8} y={y(tick) + 4} text-anchor="end">{tickName(tick)}</text>
      {/if}
    {/each}
    <line class="cross" x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} opacity={active === null ? 0 : 1} />
    <path d={path} />
    {#each months as m (m.month)}<circle class={{ on: m === shown }} cx={x(m)} cy={y(m.ratio!)} r={m === shown ? 5 : 4} />{/each}
    <text x={PAD.left} y={HEIGHT - 6}>{name(months[0].month)}</text>
    <text x={width - PAD.right} y={HEIGHT - 6} text-anchor="end">{name(months[months.length - 1].month)}</text>
  </svg>
</div>
<p class="note" aria-hidden="true">
  <strong>{name(shown.month)}: {compared(shown.ratio!)}</strong>, {plural(shown.games, 'Partie', 'Partien', 'game', 'games')}. {t('Die gestrichelte Linie zeigt, wie oft es anderen passiert.', 'The dashed line shows how often it happens to others.')}
</p>
<table class="hidden">
  <caption>{t('Je Monat im Vergleich mit anderen', 'By month, compared with others')}</caption>
  <tbody>
    {#each months as m (m.month)}<tr><th scope="row">{name(m.month)}</th><td>{compared(m.ratio!)}</td></tr>{/each}
  </tbody>
</table>

<style>
  svg { display: block; touch-action: pan-y; }
  text { fill: var(--text-dim); font-size: 12px; }
  .grid { stroke: var(--border); }
  .typical { stroke: var(--text-dim); stroke-dasharray: 4 4; }
  .cross { stroke: var(--text-dim); }
  path { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
  circle { fill: var(--accent); stroke: var(--surface); stroke-width: 2; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>

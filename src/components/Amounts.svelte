<script lang="ts">
  import type { Totals } from '../analysis/profile'
  import { locale, t } from '../state/i18n.svelte'
  import { KIND_NAMES, SKILL_NAMES } from './names'

  interface Props {
    totals: Totals
    mistakes: number
  }
  let { totals, mistakes }: Props = $props()

  const sorted = (list: { name: string; count: number }[]) => list.sort((a, b) => b.count - a.count)
  const lists = $derived([
    { title: t('Nach Art', 'By kind'), rows: sorted((Object.keys(totals.kinds) as (keyof Totals['kinds'])[]).map((k) => ({ name: KIND_NAMES[k](), count: totals.kinds[k] }))) },
    { title: t('Nach Partiephase', 'By phase'), rows: sorted((Object.keys(totals.phases) as (keyof Totals['phases'])[]).map((k) => ({ name: SKILL_NAMES[k](), count: totals.phases[k] }))) },
  ])
  const share = (n: number) => (n / mistakes).toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 0 })
</script>

<div class="lists">
  {#each lists as list (list.title)}
    <div class="card">
      <h4>{list.title}</h4>
      <ul>
        {#each list.rows as row (row.name)}
          <li>
            <span>{row.name}</span>
            <span class="number"><b>{row.count.toLocaleString(locale())}</b> · {share(row.count)}</span>
            <span class="track"><i style:width="{(row.count / mistakes) * 100}%"></i></span>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</div>

<style>
  .lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(16.25rem, 1fr)); gap: 1rem; margin-bottom: 0.8rem; }
  .card { align-content: start; }
  h4 { margin: 0 0 0.5rem; font-size: 0.9rem; font-weight: 500; color: var(--text-dim); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; }
  li { display: grid; grid-template-columns: 1fr auto; gap: 0.2rem 0.6rem; font-size: 0.95rem; }
  .number { color: var(--text-dim); font-variant-numeric: tabular-nums; }
  b { color: var(--text); }
  .track { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--surface-high); }
  i { display: block; height: 100%; border-radius: 0 4px 4px 0; background: var(--accent); }
</style>

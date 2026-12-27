<script lang="ts">
  import type { Rate, Verdict } from '../analysis/profile'
  import type { Skill } from '../analysis/skills'
  import { t } from '../state/i18n.svelte'
  import { shownRate } from './rates'

  interface Props {
    rate: Rate
    verdict: Verdict
    skill: Skill
  }
  let { rate, verdict, skill }: Props = $props()

  const shown = $derived(shownRate(rate, skill))
  const width = (n: number) => `${(n / Math.max(rate.own, rate.typical)) * 100}%`
</script>

<span class="bars {verdict}">
  <span>{t('Du', 'You')}</span><span class="track"><i class="own" style:width={width(rate.own)}></i></span><b>{shown.own}</b>
  <span>{t('Andere', 'Others')}</span><span class="track"><i style:width={width(rate.typical)}></i></span><b>{shown.typical}</b>
  <small>{shown.unit}</small>
</span>

<style>
  .bars { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 0.15rem 0.5rem; font-size: 0.88rem; color: var(--text-dim); --own: var(--accent); }
  .weakness { --own: var(--bad); }
  .strength { --own: var(--good); }
  b { color: var(--text); font-weight: 500; text-align: right; font-variant-numeric: tabular-nums; }
  small { grid-column: 2 / -1; text-align: right; }
  .track { height: 8px; }
  i { display: block; height: 100%; min-width: 2px; border-radius: 0 4px 4px 0; background: var(--text-dim); }
  .own { background: var(--own); }
</style>

<script lang="ts">
  import { effectsOf, type Effect } from '../analysis/effect'
  import { locale, plural, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { week } from '../state/week.svelte'
  import { SKILL_NAMES } from './names'
  import { compared } from './rates'

  const SHOWN = 8
  const weeks = $derived(week.practice.weeks.slice(-SHOWN).reverse())
  const practised = $derived(week.practice.skills)
  // The results of the games are there as soon as the first evaluation is finished
  const effects = $derived(profile.current ? effectsOf(library.games, Date.now(), profile.ownRating, practised).sort((a, b) => practised[b.skill]!.minutes - practised[a.skill]!.minutes) : [])

  const date = (ms: number) => new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })
  const time = (minutes: number) => {
    const h = Math.floor(minutes / 60)
    return [h ? `${h} h` : '', minutes % 60 || !h ? `${minutes % 60} min` : ''].filter(Boolean).join(' ')
  }
  const VERDICTS: Record<'better' | 'worse' | 'same', () => string> = {
    better: () => t('Besser geworden', 'Got better'),
    worse: () => t('Schlechter geworden', 'Got worse'),
    same: () => t('Noch kein sicherer Unterschied', 'No certain difference yet'),
  }
  function waiting({ missing, games }: Effect): string {
    if (missing === null) return t('Aus der Zeit davor fehlen Partien zum Vergleich.', 'There are no earlier games to compare with.')
    return t(`Bisher ${plural(games, 'analysierte Partie', 'analysierte Partien', '', '')} seitdem. Für eine Aussage fehlen noch etwa ${missing}.`, `${plural(games, '', '', 'analysed game', 'analysed games')} since then. About ${missing} more are needed.`)
  }
</script>

{#if !effects.length && !weeks.length}
  <p class="note">{t('Hak im Plan ab, was du geübt hast. Hier siehst du dann, ob die geübten Fehler in neuen Partien seltener werden.', 'Tick what you practised in the plan. Then this shows whether the practised mistakes become less frequent in new games.')}</p>
{/if}

{#if effects.length}
  <h3>{t('Hilft das Üben?', 'Does the practice help?')}</h3>
  <ul aria-label={t('Geübte Bereiche', 'Practised areas')}>
    {#each effects as e (e.skill)}
      <li class="card">
        <div><strong>{SKILL_NAMES[e.skill]()}</strong><br /><span class="note">{time(practised[e.skill]!.minutes)} {t('geübt seit', 'practised since')} {date(practised[e.skill]!.since)}</span></div>
        {#if e.verdict === 'unknown'}
          <p class="note">{waiting(e)}</p>
        {:else}
          <p class={e.verdict === 'better' ? 'good' : e.verdict === 'worse' ? 'bad' : ''}>{VERDICTS[e.verdict]()}</p>
          <p class="note">{t('Ohne Üben zu erwarten:', 'To expect without practice:')} {compared(e.before!)}<br />{t('Seitdem:', 'Since then:')} {compared(e.after.ratio!)} ({plural(e.games, 'Partie', 'Partien', 'game', 'games')})</p>
        {/if}
      </li>
    {/each}
  </ul>
  <p class="note">
    {t(
      'Ein Teil jeder Schwäche ist Pech und verschwindet von selbst. Das ist hier schon abgezogen. „Besser“ steht nur da, wenn Zufall unwahrscheinlich ist. Woran es liegt, kann die Messung nicht sagen.',
      'A part of every weakness is bad luck and disappears by itself. This is already taken into account. “Better” only appears if chance is unlikely. The measurement cannot tell the reason.',
    )}
  </p>
{/if}

{#if weeks.length}
  <h3>{t('Letzte Wochen', 'Latest weeks')}</h3>
  <ul class="weeks" aria-label={t('Letzte Wochen', 'Latest weeks')}>
    {#each weeks as w (w.started)}
      <li><span>{t('ab', 'from')} {date(w.started)}</span> <progress max={w.planned || 1} value={w.minutes} aria-label={t('Geschafft', 'Done')}></progress> <span class="note">{time(w.minutes)} {t('von', 'of')} {time(w.planned)}</span></li>
    {/each}
  </ul>
{/if}

<style>
  h3 { margin: 1.2rem 0 0.6rem; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17.5rem), 1fr)); gap: 1rem; }
  .card { align-content: start; font-size: 0.95rem; }
  .weeks { grid-template-columns: 1fr; gap: 0.5rem; max-width: 40rem; }
  .weeks li { display: grid; grid-template-columns: 9rem 1fr auto; gap: 0.8rem; align-items: center; font-size: 0.95rem; }
  progress { width: 100%; height: 0.5rem; accent-color: var(--accent); }
  @media (max-width: 500px) { .weeks li { grid-template-columns: 1fr auto; } .weeks progress { grid-column: 1 / -1; grid-row: 2; } }
</style>

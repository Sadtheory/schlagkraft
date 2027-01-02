<script lang="ts">
  import { analysis } from '../state/analysis.svelte'
  import { depthOf } from '../model/game'
  import { clock } from '../state/clock.svelte'
  import { locale, t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { puzzles } from '../state/puzzles.svelte'
  import { training } from '../state/training.svelte'
  import { countsOf } from '../training/puzzles'
  import { view } from '../state/view.svelte'

  /** Repetitions that wait, as soon as the progress is read */
  const due = $derived(training.ready ? countsOf(puzzles.all, training.progress, clock.today).due : 0)
  const progress = $derived(
    analysis.running ? (Math.floor((library.games.filter((g) => depthOf(g) >= analysis.level).length / library.games.length) * 100) / 100).toLocaleString(locale(), { style: 'percent' }) : '',
  )

  /** Only sections with something to see */
  const items = $derived(
    [
      { id: 'games', name: t('Partien', 'Games'), on: true, badge: progress, hint: t('analysiert', 'analysed') },
      { id: 'skills', name: t('Stärken und Schwächen', 'Strengths and weaknesses'), on: view.has('skills') },
      { id: 'style', name: t('Spielertyp', 'Type of player'), on: view.has('style') },
      { id: 'openings', name: t('Eröffnungen', 'Openings'), on: view.has('style') && !!profile.current?.player && !!profile.current.style?.own.length },
      { id: 'level', name: t('Nächstes Level', 'Next level'), on: view.has('level') },
      { id: 'plan', name: t('Wochenplan', 'Weekly plan'), on: view.has('plan') },
      { id: 'training', name: t('Aufgaben', 'Puzzles'), on: view.has('training'), badge: due ? due.toLocaleString(locale()) : '', hint: t('fällig', 'due') },
      { id: 'books', name: t('Bücher und Kurse', 'Books and courses'), on: view.has('books') },
    ].filter((i) => i.on),
  )
  const current = $derived(view.target === 'openings' && view.pane === 'style' ? 'openings' : view.pane)

  let bar: HTMLElement | undefined = $state()
  // On small screens the bar scrolls sideways, without moving the page
  $effect(() => {
    const link = bar?.querySelector<HTMLElement>(`a[href="#${current}"]`)
    if (bar && link && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2 })
  })

  function open(event: MouseEvent, id: string) {
    // A new tab is fine as well
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    view.go(id)
  }
</script>

<!-- The address is the only state: links anywhere on the page and the back button lead here -->
<svelte:window onhashchange={() => view.show(location.hash.slice(1))} />

<nav aria-label={t('Bereiche', 'Sections')} bind:this={bar}>
  <ul>
    {#each items as i (i.id)}
      <li><a href="#{i.id}" aria-current={current === i.id ? 'page' : undefined} onclick={(e) => open(e, i.id)}>{i.name}{#if i.badge}{' '}<span class="badge">{i.badge}<span class="hidden">{' '}{i.hint}</span></span>{/if}</a></li>
    {/each}
  </ul>
</nav>

<style>
  nav { position: sticky; top: 0; z-index: 5; overflow-x: auto; background: var(--ground); border-bottom: 1px solid var(--border); scrollbar-width: none; }
  ul { list-style: none; margin: 0; padding: 0.4rem 0.8rem; display: flex; gap: 0.2rem; }
  a { display: block; padding: 0.45rem 0.8rem; border-radius: var(--radius-small); color: var(--text-dim); text-decoration: none; white-space: nowrap; transition: background 0.15s; }
  a:hover { background: var(--surface-hover); color: var(--text); }
  a[aria-current] { background: var(--surface-high); color: var(--text); box-shadow: inset 0 -3px 0 var(--accent); }
  .badge { display: inline-block; padding: 0 0.5rem; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: 0.88rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (min-width: 1000px) {
    nav { align-self: start; border: none; background: none; max-height: 100vh; overflow-y: auto; }
    ul { flex-direction: column; padding: 1.5rem 0 1.5rem 1.2rem; }
    a { white-space: normal; }
    a[aria-current] { box-shadow: inset 3px 0 0 var(--accent); }
  }
</style>

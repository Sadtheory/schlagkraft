<script lang="ts">
  import { t } from '../state/i18n.svelte'
  import { library } from '../state/library.svelte'
  import { profile } from '../state/profile.svelte'
  import { puzzles } from '../state/puzzles.svelte'

  /** Called before the jump, for sections that are folded */
  let { show }: { show: (id: string) => void } = $props()

  const result = $derived(profile.current)
  /** Only sections that are on the page right now */
  const items = $derived(
    [
      { id: 'import', name: t('Partien holen', 'Get games'), on: library.loaded },
      { id: 'analysis', name: t('Analyse', 'Analysis'), on: library.games.length > 0 },
      { id: 'training', name: t('Aufgaben', 'Puzzles'), on: puzzles.all.length > 0 },
      { id: 'skills', name: t('Stärken und Schwächen', 'Strengths and weaknesses'), on: !!result && (result.games > 0 || result.unrated > 0) },
      { id: 'style', name: t('Spielertyp', 'Type of player'), on: !!result },
      { id: 'openings', name: t('Eröffnungen', 'Openings'), on: !!result?.player && !!result.style?.own.length },
      { id: 'level', name: t('Nächstes Level', 'Next level'), on: library.games.length > 0 },
      { id: 'plan', name: t('Wochenplan', 'Weekly plan'), on: library.games.length > 0 },
      { id: 'books', name: t('Bücher und Kurse', 'Books and courses'), on: library.games.length > 0 },
      { id: 'overview', name: t('Partienliste', 'List of games'), on: library.games.length > 0 },
    ].filter((i) => i.on),
  )

  let current = $state('import')
  let bar: HTMLElement | undefined = $state()

  /** The last section whose heading has passed the upper third. At the very end it is the last one. */
  function locate() {
    const { scrollHeight } = document.documentElement
    const atEnd = scrollY > 0 && scrollY + innerHeight >= scrollHeight - 2
    const passed = items.filter((i) => (document.getElementById(i.id)?.getBoundingClientRect().top ?? Infinity) < innerHeight / 3)
    current = (atEnd ? items.at(-1) : passed.at(-1))?.id ?? items[0]?.id ?? ''
  }
  let frame = 0
  function later() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(locate)
  }
  $effect(() => {
    void items
    later()
  })
  // On small screens the bar scrolls sideways, without moving the page
  $effect(() => {
    const link = bar?.querySelector<HTMLElement>(`a[href="#${current}"]`)
    if (bar && link && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2 })
  })

  function jump(event: MouseEvent, id: string) {
    event.preventDefault()
    show(id)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const target = document.getElementById(id)
    target?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
    // Keyboard and screen reader go on from there as well
    target?.setAttribute('tabindex', '-1')
    target?.focus({ preventScroll: true })
  }
</script>

<svelte:window onscroll={later} onresize={later} />

<nav aria-label={t('Abschnitte', 'Sections')} bind:this={bar}>
  <ul>
    {#each items as i (i.id)}
      <li><a href="#{i.id}" aria-current={current === i.id ? 'location' : undefined} onclick={(e) => jump(e, i.id)}>{i.name}</a></li>
    {/each}
  </ul>
</nav>

<style>
  nav { position: sticky; top: 0; z-index: 5; overflow-x: auto; background: var(--ground); border-bottom: 1px solid var(--border); scrollbar-width: none; }
  ul { list-style: none; margin: 0; padding: 0.4rem 0.8rem; display: flex; gap: 0.2rem; }
  a { display: block; padding: 0.4rem 0.7rem; border-radius: 8px; color: var(--text-dim); text-decoration: none; font-size: 0.9rem; white-space: nowrap; }
  a:hover { background: var(--surface-hover); color: var(--text); }
  a[aria-current] { background: var(--surface-high); color: var(--text); box-shadow: inset 3px 0 0 var(--accent); }
  @media (min-width: 1000px) {
    nav { align-self: start; border: none; max-height: 100vh; overflow-y: auto; }
    ul { flex-direction: column; padding: 1.5rem 0 1.5rem 1.2rem; }
    a { white-space: normal; }
  }
</style>

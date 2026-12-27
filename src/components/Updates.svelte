<script lang="ts">
  import { plural, t } from '../state/i18n.svelte'
  import { updates, type Site } from '../state/updates.svelte'

  const NAMES: Record<Site, string> = { lichess: 'Lichess', chesscom: 'Chess.com' }
  const added = $derived(Object.entries(updates.added) as [Site, number][])
</script>

{#if added.length || updates.failed.length}
  <div role="status">
    {#if added.length}<p class="good">{added.map(([site, n]) => `${plural(n, 'neue Partie', 'neue Partien', 'new game', 'new games')} ${t('von', 'from')} ${NAMES[site]}`).join(', ')}.</p>{/if}
    {#if updates.failed.length}<p class="note">{t('Neue Partien konnten gerade nicht geladen werden von:', 'New games could not be loaded right now from:')} {updates.failed.map((s) => NAMES[s]).join(', ')}.</p>{/if}
  </div>
{/if}

<style>
  p { margin: 0; }
</style>

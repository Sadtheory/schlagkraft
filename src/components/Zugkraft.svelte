<script lang="ts">
  import { ZUGKRAFT } from '../plan/theory'

  let { button = false, text = 'Zugkraft' }: { button?: boolean; text?: string } = $props()
</script>

<a class={{ button }} href={ZUGKRAFT} target="_blank" rel="noreferrer">{text}</a>

<style>
  a { color: var(--accent); }
  .button { text-decoration: none; }
</style>

<script lang="ts">
  /** El freno general se ve y se quita desde cualquier parte de Bots. */
  import { createQuery } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import { botsQuery, useBotControl } from '$components/housekeeping/bots/bots.svelte';

  let { children } = $props();
  const botsQ = createQuery(botsQuery);
  const control = useBotControl();
</script>

{#if botsQ.data?.killAll}
  <div class="brake" role="status">
    <p>Freno general puesto. Ningún bot trabaja hasta que lo quites.</p>
    <Button variant="secondary" size="sm" loading={control.busy.has('*')} onclick={() => control.brake(false)}>Quitar el freno</Button>
  </div>
{/if}

{@render children()}

<style>
  .brake {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4) var(--space-3) var(--space-5);
    border: 1px solid var(--status-warning-border);
    border-radius: var(--radius-lg);
    background: var(--status-warning-bg);
  }
  p { margin: 0; font-size: var(--text-sm); font-weight: 500; color: var(--status-warning-text); }
  @media (max-width: 640px) {
    .brake :global(button[data-size]) { height: 44px; width: 100%; }
  }
</style>

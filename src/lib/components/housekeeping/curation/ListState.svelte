<script lang="ts">
  /** Carga y error de una lista dentro de un panel que tiene varias. */
  import Button from '$components/shared/Button.svelte';
  import Skeleton from '$components/shared/Skeleton.svelte';

  type Props = { error: string | null; retrying: boolean; onRetry: () => void };
  let { error, retrying, onRetry }: Props = $props();
</script>

{#if error}
  <div class="state">
    <p>{error}</p>
    <Button variant="secondary" size="sm" loading={retrying} onclick={onRetry}>Reintentar</Button>
  </div>
{:else}
  <div class="lines" aria-busy="true">
    {#each Array(3) as _, i (i)}<Skeleton height="44px" />{/each}
  </div>
{/if}

<style>
  .state { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); padding: var(--space-6) 0; text-align: center; }
  p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  .lines { display: flex; flex-direction: column; gap: var(--space-2); }
</style>

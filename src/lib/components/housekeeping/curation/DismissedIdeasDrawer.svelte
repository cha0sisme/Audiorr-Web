<script lang="ts">
  /** «Descartadas · N»: propuestas rechazadas y playlists borradas. */
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import type { PlaylistIdea } from '$types/curation';
  import type { Ideas } from './ideas.svelte';

  let { items, ideas }: { items: PlaylistIdea[]; ideas: Ideas } = $props();
  let open = $state(false);
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>Descartadas · {items.length}</Button>

<DetailDrawer {open} title="Descartadas" onClose={() => (open = false)}>
  {#if items.length === 0}
    <p>Aquí quedan las propuestas que descartes y las playlists que borres.</p>
  {:else}
    <ul>
      {#each items as idea (idea.key)}
        {@const error = ideas.errors.get(idea.key)}
        <li>
          <div class="text">
            <span class="name">{idea.name}</span>
            <span class="sub">{idea.reason}</span>
            {#if error}<span class="error" role="alert">{error}</span>{/if}
          </div>
          <Button
            variant="ghost"
            size="sm"
            loading={ideas.busy.has(idea.key)}
            onclick={() => ideas.recover(idea)}
            aria-label={`Recuperar ${idea.name}`}>Recuperar</Button>
        </li>
      {/each}
    </ul>
  {/if}
</DetailDrawer>

<style>
  p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px solid var(--separator-subtle); }
  li:last-child { border-bottom: 0; }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .name { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  .sub, .error { font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); }
  .error { color: var(--status-danger-text); }
</style>

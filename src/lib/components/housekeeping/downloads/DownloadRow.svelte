<script lang="ts">
  /** Un disco o una canción pedidos: qué es, cómo va y qué se puede hacer. */
  import { MusicNote } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import { downloadView, type DownloadAction } from '$utils/downloads';
  import type { Download } from '$types/downloads';
  import DownloadState from './DownloadState.svelte';
  import type { Downloads } from './downloads.svelte';

  let { item, downloads, now }: { item: Download; downloads: Downloads; now: Date } = $props();
  const view = $derived(downloadView(item, now));
  const facts = $derived([item.artist, item.kind === 'album' ? 'Disco' : 'Canción', item.wanted.toUpperCase()].join(' · '));

  const ACTIONS: Record<DownloadAction, { label: string; run: (d: Download) => void }> = {
    cancel: { label: 'Cancelar', run: (d) => void downloads.cancel(d) },
    now: { label: 'Buscar ahora', run: (d) => void downloads.retry(d) },
    retry: { label: 'Reintentar', run: (d) => void downloads.retry(d) },
    again: { label: 'Descargar igualmente', run: (d) => void downloads.again(d) }
  };
</script>

<li>
  <div class="art">
    <CoverImage src={item.cover ?? undefined} alt="" priority="low">
      {#snippet fallback()}<MusicNote size={18} />{/snippet}
    </CoverImage>
  </div>
  <div class="text">
    <h4>{item.title}</h4>
    <p>{facts}</p>
  </div>
  <div class="how"><DownloadState {view} title={item.title} /></div>
  {#if view.actions.length > 0}
    <div class="controls">
      {#each view.actions as action (action)}
        <Button
          variant={action === 'cancel' ? 'ghost' : 'secondary'}
          size="sm"
          disabled={downloads.busy.has(item.id)}
          onclick={() => ACTIONS[action].run(item)}
          aria-label={`${ACTIONS[action].label}: ${item.title}`}>{ACTIONS[action].label}</Button>
      {/each}
    </div>
  {/if}
</li>

<style>
  li {
    display: grid;
    grid-template-columns: 48px minmax(0, 1.2fr) minmax(0, 1fr) 236px;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  li:last-child { border-bottom: 0; }
  .art {
    width: 48px;
    aspect-ratio: 1;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--artwork-placeholder-bg);
    color: var(--artwork-placeholder-fg);
  }
  .text { min-width: 0; }
  h4 { margin: 0; font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  p { margin: 2px 0 0; font-size: var(--text-xs); color: var(--text-secondary); overflow-wrap: anywhere; }
  .controls { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); }

  @media (max-width: 1280px) {
    li { grid-template-columns: 48px minmax(0, 1fr) auto; }
    .how { grid-area: 2 / 2 / auto / -1; }
    .controls { grid-area: 1 / 3; }
  }
  @media (max-width: 640px) {
    li { grid-template-columns: 48px minmax(0, 1fr); }
    .controls { grid-area: 3 / 2; justify-content: flex-start; }
    /* Sin fondo: que su texto caiga a plomo con el resto. */
    .controls > :global(button[data-variant='ghost']:first-child) { margin-left: calc(-1 * var(--space-4)); }
    .controls :global(button[data-size]) { height: 44px; }
  }
</style>

<script lang="ts">
  /** Acciones de una canción o un disco propuestos, o la decisión tomada con
      «Deshacer». */
  import { createQuery } from '@tanstack/svelte-query';
  import { Check, DownloadSimple, Plus, X } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import { downloadsOnceQuery } from '$components/housekeeping/downloads/downloads.svelte';
  import type { CurationDecision } from '$types/curation';

  type Props = {
    title: string;
    what?: 'song' | 'album';
    decision: CurationDecision | null;
    busy: boolean;
    /** Marcarlo lo ha pedido además al bot de descargas. */
    requested: boolean;
    onDecide: (d: CurationDecision) => void;
    onUndo: () => void;
  };
  let { title, what = 'song', decision, busy, requested, onDecide, onUndo }: Props = $props();

  // Sin slskd, marcar como pendiente solo lo apunta.
  const downloadsQ = createQuery(downloadsOnceQuery);
  const downloads = $derived(downloadsQ.data?.configured ?? false);
  const add = $derived(downloads ? 'Descargar' : 'Añadir a pendientes');

  const DONE = $derived<Record<CurationDecision, string>>({
    pending: 'En pendientes',
    dismissed: what === 'album' ? 'Descartado' : 'Descartada',
    owned: what === 'album' ? 'Marcado como tuyo' : 'Marcada como tuya'
  });
  const own = $derived(what === 'album' ? 'Ya lo tengo' : 'Ya la tengo');
</script>

<div class="actions">
  {#if decision}
    <span class="done" role="status">
      {#if decision === 'pending' && requested}
        <a href="/housekeeping/descargas">{what === 'album' ? 'Pedido' : 'Pedida'}</a>
      {:else}{DONE[decision]}{/if}
    </span>
    <button type="button" class="undo" disabled={busy} onclick={onUndo} aria-label={`Deshacer: ${title}`}>
      Deshacer
    </button>
  {:else}
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      onclick={() => onDecide('pending')}
      aria-label={`${add}: ${title}`}
      title={add}
    >
      {#if downloads}<DownloadSimple size={13} weight="bold" /> Descargar{:else}<Plus size={13} weight="bold" /> Pendientes{/if}
    </Button>
    <button
      type="button"
      class="icon"
      disabled={busy}
      onclick={() => onDecide('owned')}
      aria-label={`${own}: ${title}`}
      title={own}
    >
      <Check size={15} weight="bold" />
    </button>
    <button
      type="button"
      class="icon"
      disabled={busy}
      onclick={() => onDecide('dismissed')}
      aria-label={`Descartar: ${title}`}
      title="Descartar"
    >
      <X size={15} weight="bold" />
    </button>
  {/if}
</div>

<style>
  .actions {
    display: flex;
    align-items: center;
    min-height: 32px;
  }
  /* En la tarjeta más estrecha (180 px) caben justo los tres botones. */
  .actions :global(button[data-variant='secondary']) { padding: 0 var(--space-2); }
  .actions :global(button[data-variant='secondary'] .label) { gap: var(--space-1); }
  .actions :global(button[data-variant='secondary'] svg) { flex-shrink: 0; }
  .done {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    white-space: nowrap;
  }
  .done a { color: inherit; text-underline-offset: 3px; }
  .done a:hover { color: var(--text-primary); }
  .undo,
  .icon {
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    font: inherit;
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-ios-default), color var(--duration-fast) var(--ease-ios-default);
  }
  .undo {
    padding: 6px 10px;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-accent);
  }
  .icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    color: var(--text-secondary);
  }
  .undo:hover:not(:disabled),
  .icon:hover:not(:disabled) { background: var(--bg-surface-hover); }
  .icon:hover:not(:disabled) { color: var(--text-primary); }
  .undo:focus-visible,
  .icon:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .undo:disabled,
  .icon:disabled { opacity: 0.5; cursor: progress; }

  @media (max-width: 640px) {
    .icon { width: 44px; height: 44px; }
    .undo { min-height: 44px; }
    .actions :global(button[data-variant][data-size]) { height: 44px; }
  }
</style>

<script lang="ts">
  /** Acciones de una canción o un disco propuestos, o la decisión tomada con
      «Deshacer». */
  import { Check, Plus, X } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import type { CurationDecision } from '$types/curation';

  type Props = {
    title: string;
    what?: 'song' | 'album';
    decision: CurationDecision | null;
    busy: boolean;
    onDecide: (d: CurationDecision) => void;
    onUndo: () => void;
  };
  let { title, what = 'song', decision, busy, onDecide, onUndo }: Props = $props();

  const DONE = $derived<Record<CurationDecision, string>>({
    pending: 'En pendientes',
    dismissed: what === 'album' ? 'Descartado' : 'Descartada',
    owned: what === 'album' ? 'Marcado como tuyo' : 'Marcada como tuya'
  });
  const own = $derived(what === 'album' ? 'Ya lo tengo' : 'Ya la tengo');
</script>

<div class="actions">
  {#if decision}
    <span class="done" role="status">{DONE[decision]}</span>
    <button type="button" class="undo" disabled={busy} onclick={onUndo} aria-label={`Deshacer: ${title}`}>
      Deshacer
    </button>
  {:else}
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      onclick={() => onDecide('pending')}
      aria-label={`Añadir a pendientes: ${title}`}
      title="Añadir a pendientes"
    >
      <Plus size={13} weight="bold" /> Pendientes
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

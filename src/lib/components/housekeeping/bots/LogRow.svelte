<script lang="ts">
  /** Un cambio del registro: qué canción, qué había y qué hay ahora. */
  import Button from '$components/shared/Button.svelte';
  import { botInfo, changedFields, clock } from '$utils/bots';
  import type { LogEntry, LogField } from '$types/bots';

  type Props = {
    entry: LogEntry;
    /** Dentro de un grupo, el motivo ya está en la cabecera. */
    grouped?: boolean;
    undoing: boolean;
    error: string | null;
    onUndo: () => void;
  };
  let { entry, grouped = false, undoing, error, onUndo }: Props = $props();

  const fields = $derived(changedFields(entry));
  let details = $state(false);
</script>

{#snippet field(f: LogField)}
  <div class="field">
    <dt>{f.label}</dt>
    <dd>
      <span class="sr">Antes:</span>
      {#if f.before === null}<span class="none">no se sabe</span>
      {:else if f.before.length === 0}<span class="none">sin etiqueta</span>
      {:else}<s>{f.before.join(' · ')}</s>{/if}
      <span aria-hidden="true">→</span>
      <span class="sr">Después:</span>
      <span class="after">{f.after.length > 0 ? f.after.join(' · ') : 'sin etiqueta'}</span>
    </dd>
  </div>
{/snippet}

<article>
  <time datetime={entry.at}>{clock(entry.at)}</time>
  <div class="body">
    <h4>
      {#if entry.song}{entry.song.title}<span class="artist">{' · '}{entry.song.artist}</span>{:else}{botInfo(entry.bot).name}{/if}
    </h4>
    {#if !grouped}
      <p class:fail={!entry.ok}>{#if entry.song}{`${botInfo(entry.bot).name}: `}{/if}{entry.text}</p>
    {/if}
    {#if fields.shown.length > 0}<dl>{#each fields.shown as f (f.field)}{@render field(f)}{/each}</dl>{/if}
    {#if fields.technical.length > 0}
      <button type="button" class="more" aria-expanded={details} onclick={() => (details = !details)}>
        {details ? 'Ocultar detalles' : 'Ver detalles'}
      </button>
      {#if details}<dl class="technical">{#each fields.technical as f (f.field)}{@render field(f)}{/each}</dl>{/if}
    {/if}
    {#if error}<p class="fail" role="alert">{error}</p>{/if}
  </div>
  <div class="action">
    {#if entry.undoneAt}
      <span role="status">Deshecho</span>
    {:else if entry.canUndo}
      <Button variant="ghost" size="sm" loading={undoing} onclick={onUndo} aria-label={`Deshacer: ${entry.song?.title ?? entry.text}`}>Deshacer</Button>
    {/if}
  </div>
</article>

<style>
  article {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) auto;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  time { font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  .body { min-width: 0; }
  h4 { margin: 0; font-size: var(--text-sm); font-weight: 600; line-height: 1.4; color: var(--text-primary); overflow-wrap: anywhere; }
  .artist { font-weight: 400; color: var(--text-secondary); }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); }
  .fail { color: var(--status-danger-text); }
  dl { margin: 4px 0 0; display: grid; gap: 2px; }
  .field { display: flex; flex-wrap: wrap; gap: 0 var(--space-2); font-size: var(--text-sm); line-height: 1.45; }
  dt { color: var(--text-secondary); }
  dt::after { content: ':'; }
  dd { margin: 0; min-width: 0; color: var(--text-secondary); overflow-wrap: anywhere; }
  .after { color: var(--text-primary); }
  .none { font-style: italic; }
  .technical { font-size: var(--text-xs); }
  .technical .field { font-size: inherit; }
  .more {
    padding: 4px 0;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-accent);
    cursor: pointer;
  }
  .more:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius-xs); }
  .action { font-size: var(--text-sm); color: var(--text-secondary); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  @media (max-width: 640px) {
    article { grid-template-columns: 44px minmax(0, 1fr); gap: var(--space-2); }
    .action { grid-column: 2; }
    .action:empty { display: none; }
    .action :global(button[data-size]) { height: 44px; margin-left: calc(var(--space-3) * -1); }
    .more { min-height: 44px; }
  }
</style>

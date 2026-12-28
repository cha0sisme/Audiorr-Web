<script lang="ts">
  /**
   * Una playlist sugerida («Por decidir») o ya creada («Creadas»). Todo pasa en
   * la propia fila: renombrar, confirmar el borrado, el progreso y el resultado.
   */
  import { PencilSimple, Trash, WarningCircle, X } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import { getPlaylistCoverUrl } from '$services/dailyMixes';
  import { plural, renewalText } from '$utils/curation';
  import type { PlaylistIdea } from '$types/curation';
  import type { Ideas } from './ideas.svelte';

  type Props = {
    idea: PlaylistIdea;
    ideas: Ideas;
    onPreview: () => void;
  };
  let { idea, ideas, onPreview }: Props = $props();

  const MAX_NAME = 80;
  let draft = $state<string | null>(null);
  let confirming = $state(false);
  let pencil = $state<HTMLButtonElement>();
  let trash = $state<HTMLButtonElement>();

  const inCreated = $derived(ideas.section(idea) === 'active');
  const busy = $derived(ideas.busy.get(idea.key) ?? null);
  const error = $derived(ideas.errors.get(idea.key) ?? null);
  const href = $derived(idea.status === 'active' && idea.navidromeId ? `/playlist/${idea.navidromeId}` : null);
  const closed = $derived(idea.status === 'dismissed');
  const cleanDraft = $derived(draft?.trim() ?? '');

  const focusOnMount = (el: HTMLElement) => {
    el.focus();
    if (el instanceof HTMLInputElement) el.select();
  };

  function stopEditing() {
    draft = null;
    queueMicrotask(() => pencil?.focus());
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!cleanDraft || busy) return;
    if (cleanDraft === idea.name || (await ideas.rename(idea, cleanDraft))) stopEditing();
  }
  function cancelRemove() {
    confirming = false;
    queueMicrotask(() => trash?.focus());
  }
  async function remove() {
    await ideas.act(idea, 'remove');
    confirming = false;
  }
</script>

{#snippet rename()}
  <button
    type="button"
    class="icon"
    bind:this={pencil}
    disabled={busy !== null}
    onclick={() => (draft = idea.name)}
    aria-label={`Cambiar nombre: ${idea.name}`}
    title="Cambiar nombre"
  ><PencilSimple size={15} weight="bold" /></button>
{/snippet}

<li class="row" class:closed aria-busy={busy !== null}>
  {#if inCreated}
    <div class="art">
      {#if href}
        <!-- El nombre ya enlaza: este no se repite al tabular. -->
        <a {href} tabindex="-1" aria-hidden="true">
          <CoverImage src={getPlaylistCoverUrl(idea.navidromeId!)} alt="" priority="low" />
        </a>
      {/if}
    </div>
  {/if}

  <div class="text">
    {#if draft !== null}
      <form onsubmit={save}>
        <input
          type="text"
          aria-label="Nombre de la playlist"
          maxlength={MAX_NAME}
          bind:value={draft}
          use:focusOnMount
          onkeydown={(e) => e.key === 'Escape' && stopEditing()}
        />
        <Button type="submit" variant="secondary" size="sm" loading={busy === 'rename'} disabled={!cleanDraft}>Guardar</Button>
        <Button variant="ghost" size="sm" disabled={busy !== null} onclick={stopEditing}>Cancelar</Button>
      </form>
    {:else}
      <div class="name">
        <h4>{#if href}<a {href}>{idea.name}</a>{:else}{idea.name}{/if}</h4>
        {#if !closed}{@render rename()}{/if}
      </div>
    {/if}
    {#if !inCreated}<p>{idea.reason}</p>{/if}
    <p>{idea.stats.topArtists.join(', ')}</p>
    {#if idea.lastError}
      <p class="alert warn"><WarningCircle size={14} weight="fill" /> {idea.lastError}</p>
    {/if}
    {#if error}
      <p class="alert fail" role="alert"><WarningCircle size={14} weight="fill" /> {error}</p>
    {/if}
  </div>

  <div class="fact">
    {#if inCreated}
      {#if !closed}<span class="sub">{renewalText(idea)}</span>{/if}
    {:else if idea.stats.hidden === null}
      <span class="num">{plural(idea.stats.songs, 'canción', 'canciones')}</span>
    {:else}
      <span class="num">{idea.stats.hidden} de {idea.stats.songs}</span>
      <span class="sub">no están en ninguna playlist</span>
    {/if}
  </div>

  <div class="act">
    {#if draft !== null}
      <!-- Guardar y Cancelar van junto al campo. -->
    {:else if confirming}
      <div class="confirm" role="group" aria-label={`Borrar ${idea.name}`}>
        <span class="sub">Se borra para todos y en todas las apps</span>
        <span class="buttons">
          <button type="button" class="danger" disabled={busy !== null} onclick={remove}>
            {busy === 'remove' ? 'Borrando…' : 'Borrar'}
          </button>
          <button type="button" class="cancel" disabled={busy !== null} use:focusOnMount onclick={cancelRemove}>Cancelar</button>
        </span>
      </div>
    {:else if closed}
      <span class="done" role="status">{inCreated ? 'Borrada' : 'Descartada'}</span>
      {#if !inCreated}
        <Button
          variant="ghost"
          size="sm"
          loading={busy === 'restore'}
          onclick={() => ideas.act(idea, 'restore')}
          aria-label={`Deshacer: ${idea.name}`}>Deshacer</Button>
      {/if}
    {:else if inCreated}
      <button
        type="button"
        class="icon"
        bind:this={trash}
        disabled={busy !== null}
        onclick={() => (confirming = true)}
        aria-label={`Borrar ${idea.name}`}
        title="Borrar"
      ><Trash size={15} weight="bold" /></button>
    {:else if href}
      <span class="done" role="status">Creada</span>
      <a class="open" {href} aria-label={`Abrir ${idea.name}`}>Abrir</a>
    {:else}
      <span class="create">
        <Button
          variant="secondary"
          size="sm"
          loading={busy === 'accept'}
          disabled={busy !== null}
          onclick={() => ideas.act(idea, 'accept')}
          aria-label={`Crear ${idea.name}`}>Crear</Button>
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={busy !== null}
        onclick={onPreview}
        aria-label={`Ver canciones de ${idea.name}`}>Ver canciones</Button>
      <button
        type="button"
        class="icon"
        disabled={busy !== null}
        onclick={() => ideas.act(idea, 'dismiss')}
        aria-label={`Descartar ${idea.name}`}
        title="Descartar"
      ><X size={15} weight="bold" /></button>
    {/if}
  </div>
</li>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  .row:last-child { border-bottom: 0; }
  .art, .text, .fact { transition: opacity var(--duration-fast) var(--ease-ios-default); }
  .closed :is(.art, .text, .fact) { opacity: 0.45; }
  .art {
    width: 48px;
    aspect-ratio: 1;
    flex-shrink: 0;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--artwork-placeholder-bg);
  }
  .art a { display: block; width: 100%; height: 100%; }

  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .name { display: flex; align-items: center; gap: var(--space-1); min-height: 32px; }
  h4 { margin: 0; min-width: 0; font-size: var(--text-base); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  h4 a { color: inherit; text-decoration: none; }
  h4 a:hover { text-decoration: underline; }
  h4 a:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius-xs); }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); }
  .alert { display: flex; align-items: center; gap: 6px; margin-top: var(--space-1); }
  .alert :global(svg) { flex-shrink: 0; }
  .warn { color: var(--status-warning-text); }
  .fail { color: var(--status-danger-text); }

  form { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-bottom: var(--space-1); }
  input {
    flex: 1 1 200px;
    min-width: 0;
    max-width: 420px;
    height: 32px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
    color: var(--text-primary);
    font: inherit;
    /* Por debajo de 16 px, iOS amplía la página al enfocar. */
    font-size: var(--text-base);
  }
  input:focus-visible { outline: none; box-shadow: var(--focus-ring); }

  .fact { width: 190px; flex-shrink: 0; display: flex; flex-direction: column; gap: 1px; }
  .num { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); font-variant-numeric: tabular-nums; }
  .sub { font-size: var(--text-xs); color: var(--text-secondary); }

  .act { width: 252px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; gap: var(--space-1); }
  .act:empty { display: none; }
  .done { font-size: var(--text-sm); color: var(--text-secondary); white-space: nowrap; }
  .confirm { display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-1); }
  .buttons { display: flex; gap: var(--space-1); }
  .icon, .danger, .cancel, .open {
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    font: inherit;
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-ios-default), color var(--duration-fast) var(--ease-ios-default);
  }
  .icon { display: grid; place-items: center; width: 32px; height: 32px; flex-shrink: 0; color: var(--text-secondary); }
  .danger, .cancel, .open {
    display: inline-flex;
    align-items: center;
    height: 32px;
    padding: 0 var(--space-3);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;
  }
  .danger { color: var(--status-danger-text); }
  .cancel { color: var(--text-primary); }
  .open { color: var(--text-accent); }
  :is(.icon, .danger, .cancel):hover:not(:disabled), .open:hover { background: var(--bg-surface-hover); }
  .icon:hover:not(:disabled) { color: var(--text-primary); }
  :is(.icon, .danger, .cancel, .open):focus-visible { outline: none; box-shadow: var(--focus-ring); }
  :is(.icon, .danger, .cancel):disabled { opacity: 0.5; cursor: progress; }

  @media (max-width: 1100px) {
    .row { flex-wrap: wrap; }
    .text { flex-basis: 100%; }
    .art + .text { flex-basis: calc(100% - 48px - var(--space-4)); }
    .fact { width: auto; flex: 1; }
    .act { width: auto; }
  }
  @media (max-width: 640px) {
    .fact { flex-basis: 100%; }
    .fact:empty { display: none; }
    .act { width: 100%; }
    .create { flex: 1; display: grid; }
    .confirm { width: 100%; align-items: flex-start; }
    .icon { width: 44px; height: 44px; }
    .danger, .cancel, .open { height: 44px; }
    input { flex-basis: 100%; height: 44px; }
    .row :global(button[data-variant][data-size]) { height: 44px; }
  }
</style>

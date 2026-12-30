<script lang="ts">
  /** Lista de nombres que se pueden cambiar, quitar y añadir. */
  import { tick } from 'svelte';
  import { X } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';

  type Props = {
    names: string[];
    /** Cómo se llama cada uno: «Artista», «Miembro». */
    what: string;
    min?: number;
    /** Un solo nombre, sin añadir ni quitar. */
    single?: boolean;
  };
  let { names = $bindable(), what, min = 1, single = false }: Props = $props();
  let el: HTMLElement | undefined = $state();

  async function add() {
    names = [...names, ''];
    await tick();
    el?.querySelector<HTMLInputElement>('li:last-child input')?.focus();
  }
</script>

<div bind:this={el}>
  <ul>
    {#each names as _, i (i)}
      <li>
        <input type="text" aria-label={single ? what : `${what} ${i + 1}`} bind:value={names[i]} />
        {#if !single}
          <button type="button" class="remove" disabled={names.length <= min} aria-label={`Quitar ${names[i] || `${what} ${i + 1}`}`} onclick={() => (names = names.filter((_n, j) => j !== i))}>
            <X size={14} weight="bold" />
          </button>
        {/if}
      </li>
    {/each}
  </ul>
  {#if !single}<Button variant="ghost" size="sm" onclick={add}>Añadir otro</Button>{/if}
</div>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); max-width: 420px; }
  li { display: flex; align-items: center; gap: var(--space-1); }
  input {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
  }
  input:focus { outline: none; border-color: var(--border-focus); box-shadow: var(--focus-ring); }
  .remove { display: grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: var(--radius-full); background: transparent; color: var(--text-secondary); cursor: pointer; }
  .remove:hover:not(:disabled) { background: var(--bg-surface-hover); color: var(--text-primary); }
  .remove:disabled { opacity: 0.35; cursor: default; }
  .remove:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  @media (max-width: 640px) {
    input { height: 44px; }
    .remove { width: 44px; height: 44px; }
    div > :global(button[data-size]) { height: 44px; }
  }
</style>

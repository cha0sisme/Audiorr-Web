<script lang="ts">
  /** Una propuesta: cómo está, cómo quedaría y por qué. Se decide una a una. */
  import { tick } from 'svelte';
  import { WarningCircle } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { correctionProblem, fixResult, looksSame } from '$utils/bots';
  import { plural } from '$utils/curation';
  import type { ArtistFix } from '$types/bots';
  import type { ArtistFixes } from './bots.svelte';
  import NameList from './NameList.svelte';

  let { fix, fixes, showReason }: { fix: ArtistFix; fixes: ArtistFixes; showReason: boolean } = $props();

  const state_ = $derived(fixes.stateOf(fix));
  const busy = $derived(fixes.busy.get(fix.id) ?? null);
  const error = $derived(fixes.errorOf(fix));
  const after = $derived(fixes.resultOf(fix));
  const result = $derived(fixResult({ before: fix.before, after }));
  const closed = $derived(state_ === 'applied' || state_ === 'dismissed');
  const title = $derived(fix.kind === 'feat' && fix.song ? fix.song.title : fix.before.join(', '));
  const logHref = $derived(`/housekeeping/bots/registro?q=${encodeURIComponent(fix.song?.title ?? after[0] ?? '')}`);

  let names = $state<string[] | null>(null);
  let tried = $state(false);
  const problem = $derived(names ? correctionProblem(fix, names) : null);
  let el: HTMLElement | undefined = $state();

  async function correct() {
    names = fix.kind === 'name' ? [after[0] ?? ''] : [...after];
    tried = false;
    await tick();
    el?.querySelector<HTMLInputElement>('form input')?.focus();
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (!names || problem) return;
    const list = names.map((n) => n.trim());
    names = null;
    await fixes.accept(fix, list);
  }
  async function dismiss() {
    await fixes.dismiss(fix);
    await tick();
    // El botón pulsado ya no está: el foco pasa a «Deshacer».
    if (fixes.stateOf(fix) === 'dismissed') el?.querySelector<HTMLButtonElement>('.result button')?.focus();
  }
</script>

<article bind:this={el} class:closed aria-busy={busy !== null || state_ === 'applying'}>
  {#if closed}
    <h3>{title}</h3>
    <div class="result">
      {#if state_ === 'applied'}
        <span role="status">Cambiado: {after.join(', ')}</span>
        <a href={logHref}>Ver en el registro</a>
      {:else}
        <span role="status">Descartada</span>
        <Button variant="ghost" size="sm" loading={busy === 'restore'} onclick={() => fixes.restore(fix)} aria-label={`Deshacer: ${title}`}>Deshacer</Button>
      {/if}
    </div>
    {#if error}<p class="fail" role="alert"><WarningCircle size={14} weight="fill" /> {error}</p>{/if}
  {:else}
    <div class="what">
      {#if fix.kind === 'feat'}
        <div>
          <h3>{title}</h3>
          {#if fix.song?.album}<p>{fix.song.album}</p>{/if}
        </div>
        <p class="names">
          {#each result as r, i (i)}{#if i > 0}{', '}{/if}<span class:added={r.added}>{r.added ? `+ ${r.name}` : r.name}</span>{/each}
        </p>
      {:else if fix.kind === 'split'}
        <div>
          <h3>{title}</h3>
          <p>{plural(fix.songs, 'canción', 'canciones')}{#if fix.song}{' · '}{fix.song.title}{/if}</p>
        </div>
        <div class="boxes">
          <span class="sr">Quedaría como</span>
          {#each after as name, i (i)}<span class="box">{name}</span>{/each}
          <span class="count">{plural(after.length, 'artista', 'artistas')}</span>
        </div>
      {:else}
        <dl>
          <div><dt>Ahora</dt><dd>{fix.before.join(', ')}</dd></div>
          <div><dt>Quedaría</dt><dd>{after[0]}</dd></div>
        </dl>
      {/if}

      {#if showReason}<p>{fix.reason}</p>{/if}
      {#if fix.kind === 'name'}
        <p>
          {fix.confirmed === true ? 'MusicBrainz: es el mismo.' : 'Sin confirmar.'}
          {#if looksSame(fix.before[0] ?? '', after[0] ?? '')}Se ven igual, pero cambia un signo, como el guion.{/if}
        </p>
      {/if}
      {#if error}<p class="fail" role="alert"><WarningCircle size={14} weight="fill" /> {error}</p>{/if}
    </div>

    {#if state_ === 'applying'}
      <span role="status"><AdminStatusPill tone="running" label="Aplicando" /></span>
    {:else if names}
      <form onsubmit={submit} novalidate>
        <NameList bind:names what={fix.kind === 'name' ? 'Nombre correcto' : 'Artista'} single={fix.kind === 'name'} />
        {#if tried && problem}<p class="fail" role="alert">{problem}</p>{/if}
        <div class="buttons">
          <Button type="submit" variant="secondary" size="sm">Aceptar corrección</Button>
          <Button variant="ghost" size="sm" onclick={() => (names = null)}>Cancelar</Button>
        </div>
      </form>
    {:else}
      <div class="buttons">
        <Button variant="secondary" size="sm" loading={busy === 'accept'} disabled={busy !== null} onclick={() => fixes.accept(fix)} aria-label={error ? `Reintentar: ${title}` : undefined}>
          {#if error}Reintentar{:else if fix.kind === 'name'}Cambiar {plural(fix.songs, 'canción', 'canciones')}{:else}Aceptar{/if}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy !== null} onclick={correct} aria-label={`Corregir: ${title}`}>Corregir</Button>
        <Button variant="ghost" size="sm" loading={busy === 'dismiss'} disabled={busy !== null} onclick={dismiss} aria-label={`Descartar: ${title}`}>Descartar</Button>
      </div>
    {/if}
  {/if}
</article>

<style>
  article { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-3) var(--space-5); padding: var(--space-4) 0; border-bottom: 1px solid var(--separator-subtle); }
  article:last-child { border-bottom: 0; }
  .what { min-width: 0; display: grid; gap: var(--space-1); }
  .closed { gap: var(--space-1) var(--space-3); padding: var(--space-2) 0; min-height: 48px; }
  .closed h3 { font-weight: 400; color: var(--text-secondary); }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 600; line-height: 1.35; color: var(--text-primary); overflow-wrap: anywhere; }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; }
  .result { display: flex; align-items: center; gap: var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); }
  a { color: var(--text-accent); text-decoration: none; white-space: nowrap; }
  a:hover { text-decoration: underline; }
  a:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius-xs); }

  .names { font-size: var(--text-base); }
  .added { font-weight: 600; color: var(--text-primary); }
  .boxes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
  .box { padding: 4px 10px; border: 1px solid var(--border-default); border-radius: var(--radius-sm); font-size: var(--text-sm); color: var(--text-primary); overflow-wrap: anywhere; }
  .count { font-size: var(--text-sm); color: var(--text-secondary); }
  /* Una debajo de otra y al mismo tamaño: a veces solo cambia una tilde. */
  dl { margin: 0; display: grid; gap: 2px; }
  dl div { display: grid; grid-template-columns: 72px minmax(0, 1fr); align-items: baseline; }
  dt { font-size: var(--text-sm); color: var(--text-secondary); }
  dd { margin: 0; font-size: var(--text-lg); font-weight: 600; line-height: 1.35; color: var(--text-primary); overflow-wrap: anywhere; }

  .fail { display: flex; align-items: center; gap: 6px; color: var(--status-danger-text); }
  .fail :global(svg) { flex-shrink: 0; }
  form { grid-column: 1 / -1; display: flex; flex-direction: column; gap: var(--space-3); padding-top: var(--space-1); }
  .buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  @media (max-width: 640px) {
    article { grid-template-columns: minmax(0, 1fr); }
    .closed { display: flex; flex-wrap: wrap; justify-content: space-between; }
    .buttons :global(button[data-size]) { height: 44px; flex: 1 1 auto; }
    .result :global(button[data-size]) { height: 44px; }
  }
</style>

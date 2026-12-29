<script lang="ts">
  /**
   * Un disco con un género muy general y los que se le podrían añadir, cada uno
   * con su casilla. Primero el porqué; las playlists son solo la consecuencia.
   */
  import { WarningCircle } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { getCoverArtUrl } from '$services/NavidromeService';
  import { playlistEffectText, plural } from '$utils/curation';
  import type { GenreIdea } from '$types/curation';
  import type { GenreIdeas } from './genres.svelte';

  type Props = {
    idea: GenreIdea;
    ideas: GenreIdeas;
    playlistsKnown: boolean;
    /** Por qué falló alguna canción, si se sabe. */
    failure: string | null;
  };
  let { idea, ideas, playlistsKnown, failure }: Props = $props();

  const PLAYLISTS_SHOWN = 3;
  const uid = $props.id();
  let expanded = $state(false);

  const busy = $derived(ideas.busy.get(idea.albumId) ?? null);
  const error = $derived(ideas.errors.get(idea.albumId) ?? null);
  const collapsed = $derived(idea.status === 'applied' || idea.status === 'dismissed');
  const locked = $derived(busy !== null || idea.status === 'applying');
  const chosen = $derived(idea.suggestions.filter((s) => ideas.picked(idea, s)));
  const href = $derived(`/album/${idea.albumId}`);
</script>

<article class:collapsed aria-busy={locked}>
  <!-- El título ya enlaza: la portada no se repite al tabular. -->
  <a class="cover" {href} tabindex="-1" aria-hidden="true">
    <CoverImage src={getCoverArtUrl(idea.albumId, 300)} alt="" priority="low" />
  </a>

  <div class="body">
    <header>
      <div class="names">
        <h3><a {href}>{idea.title}</a></h3>
        <p>{idea.artist} · {plural(idea.songs, 'canción', 'canciones')}{#if idea.isNew && !collapsed}{' · '}recién añadido{/if}</p>
        {#if !collapsed}<p>Ahora: {idea.current.join(', ') || 'sin género'}</p>{/if}
      </div>
      {#if collapsed}
        <div class="result">
          <span role="status">{idea.status === 'applied' ? `Añadidos: ${chosen.map((s) => s.genre).join(', ')}` : 'Descartado'}</span>
          {#if idea.status === 'dismissed' || ideas.canUndo(idea)}
            <Button
              variant="ghost"
              size="sm"
              loading={busy !== null}
              onclick={() => (idea.status === 'applied' ? ideas.undo(idea) : ideas.restore(idea))}
              aria-label={`Deshacer: ${idea.title}`}>Deshacer</Button>
          {/if}
        </div>
      {/if}
    </header>

    {#if !collapsed}
      <fieldset disabled={locked}>
        <legend>Géneros para añadir a {idea.title}</legend>
        {#each idea.suggestions as s, n (s.genre)}
          {@const shown = expanded ? s.playlists : s.playlists.slice(0, PLAYLISTS_SHOWN)}
          <div class="option">
            <label>
              <input
                type="checkbox"
                checked={ideas.picked(idea, s)}
                aria-describedby={`${uid}-${n}`}
                onchange={(e) => ideas.pick(idea, s, e.currentTarget.checked)}
              />
              <span class="genre">{s.genre}</span>
              {#if s.confidence === 'medium'}<span class="sub">Menos seguro</span>{/if}
            </label>
            <div class="why" id={`${uid}-${n}`}>
              <p>{s.reason}</p>
              {#if shown.length > 0}
                <p class="sub">Podrían entrar en</p>
                <ul>
                  {#each shown as p (p.playlist)}
                    <li class="sub"><span class="playlist">{p.playlist}</span>: {playlistEffectText(p)}</li>
                  {/each}
                </ul>
              {:else if playlistsKnown}
                <p class="sub">No entraría en más playlists.</p>
              {/if}
            </div>
            {#if s.playlists.length > shown.length}
              <button type="button" class="more" onclick={() => (expanded = true)}>
                {s.playlists.length - shown.length === 1 ? 'Ver la restante' : `Ver las ${s.playlists.length - shown.length} restantes`}
              </button>
            {/if}
          </div>
        {/each}
      </fieldset>

      {#if idea.status === 'partial'}
        <p class="alert warn"><WarningCircle size={14} weight="fill" /> {failure ?? 'Algunas canciones han fallado.'}</p>
      {/if}
    {/if}
    {#if error}<p class="alert fail" role="alert"><WarningCircle size={14} weight="fill" /> {error}</p>{/if}

    {#if !collapsed}
      <footer>
        {#if idea.status === 'applying'}
          <span role="status"><AdminStatusPill tone="running" label="Añadiendo" /></span>
        {:else}
          <Button
            variant="secondary"
            size="sm"
            loading={busy === 'accept'}
            disabled={locked || chosen.length === 0}
            onclick={() => ideas.accept(idea)}
          >
            {idea.status === 'partial' ? 'Reintentar' : `Añadir ${chosen.length > 0 ? plural(chosen.length, 'género', 'géneros') : 'géneros'}`}
          </Button>
          {#if idea.status === 'partial'}
            <span role="status"><AdminStatusPill tone="warn" label="Añadido a medias" /></span>
          {:else}
            <Button
              variant="ghost"
              size="sm"
              disabled={locked}
              onclick={() => ideas.dismiss(idea)}
              aria-label={`Descartar: ${idea.title}`}>Descartar</Button>
          {/if}
        {/if}
      </footer>
    {/if}
  </div>
</article>

<style>
  article {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    gap: var(--space-5);
    padding: var(--space-5) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  article:last-child { border-bottom: 0; }
  .cover {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    align-self: start;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--artwork-placeholder-bg);
  }
  .collapsed { grid-template-columns: 48px minmax(0, 1fr); padding: var(--space-3) 0; align-items: center; }
  .collapsed .cover { opacity: 0.45; }

  .body { min-width: 0; display: flex; flex-direction: column; gap: var(--space-3); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .names { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 600; overflow-wrap: anywhere; }
  h3 a { color: var(--text-primary); text-decoration: none; }
  h3 a:hover { text-decoration: underline; }
  h3 a:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius-xs); }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); }
  .sub { font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); }
  .result { display: flex; align-items: center; gap: var(--space-1); font-size: var(--text-sm); color: var(--text-secondary); }

  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: var(--space-3); }
  legend {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  label { display: inline-flex; align-items: center; gap: var(--space-3); min-height: 28px; cursor: pointer; }
  fieldset:disabled label { cursor: default; }
  input { width: 16px; height: 16px; flex-shrink: 0; margin: 0; accent-color: var(--accent); cursor: inherit; color-scheme: light; }
  /* La casilla nativa sigue al sistema; aquí manda el tema de la app. */
  :global(:root.dark) input { color-scheme: dark; }
  .genre { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); }
  .why, .more { margin-left: calc(16px + var(--space-3)); }
  .why ul { list-style: none; margin: 0; padding: 0; }
  .why .sub { margin-top: 2px; }
  .playlist { color: var(--text-primary); }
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

  .alert { display: flex; align-items: center; gap: 6px; }
  .alert :global(svg) { flex-shrink: 0; }
  .warn { color: var(--status-warning-text); }
  .fail { color: var(--status-danger-text); }
  footer { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); min-height: 32px; }

  @media (max-width: 640px) {
    article { grid-template-columns: 56px minmax(0, 1fr); gap: var(--space-3); }
    article:not(.collapsed) .body { display: contents; }
    article:not(.collapsed) .body > :global(:not(header)) { grid-column: 1 / -1; }
    .collapsed header { flex-wrap: wrap; }
    label, .more { min-height: 44px; }
    footer :global(button[data-size]) { height: 44px; flex: 1; }
  }
</style>

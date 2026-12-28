<script lang="ts">
  /**
   * Un disco por decidir: sus pistas de más a menos populares, con la propuesta
   * ya marcada. Aprobar es siempre un gesto por disco, y una pista marcada
   * nunca queda oculta tras «Ver las restantes».
   */
  import { WarningCircle } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import { getCoverArtUrl } from '$services/NavidromeService';
  import { selectionSession as session } from '$stores/curation.svelte';
  import { MAX_SONGS_PER_APPROVAL, formatDay, orderTracks, plural } from '$utils/curation';
  import { formatTime } from '$utils/format';
  import type { SelectionAlbum, SelectionTrack } from '$types/curation';

  type Props = {
    album: SelectionAlbum;
    busy: boolean;
    onApprove: (songIds: string[]) => void;
    onSkip: () => void;
    /** Cierra un disco aprobado a medias, dejando sin aprobar lo que falló. */
    onClose: () => void;
    onUndo: () => void;
  };
  let { album, busy, onApprove, onSkip, onClose, onUndo }: Props = $props();

  const FOLD_AT = 5;
  let expanded = $state(false);

  const outcome = $derived(session.outcomes.get(album.albumId));
  const collapsed = $derived(outcome?.kind === 'skipped' || (outcome?.kind === 'approved' && outcome.closed));
  const partial = $derived(outcome?.kind === 'approved' && !outcome.closed);

  const picked = (t: SelectionTrack) => session.picks.get(t.songId) ?? t.suggested;
  const settled = (t: SelectionTrack) => {
    const s = session.results.get(t.songId)?.status;
    return s === 'approved' || s === 'already';
  };
  const failure = (t: SelectionTrack) => {
    const r = session.results.get(t.songId);
    return r?.status === 'failed' ? (r.error ?? 'No se ha podido aprobar') : null;
  };

  const ordered = $derived(orderTracks(album));
  // Lo tocado también se queda a la vista: desmarcar una pista no la esconde.
  const visible = $derived(
    expanded
      ? ordered
      : ordered.filter((t, i) => i < FOLD_AT || t.suggested || session.picks.has(t.songId) || session.results.has(t.songId))
  );
  const hidden = $derived(ordered.length - visible.length);
  const toApprove = $derived(album.tracks.filter((t) => picked(t) && !settled(t)).map((t) => t.songId));
  const hasFailures = $derived(album.tracks.some((t) => failure(t) !== null));
  const tooMany = $derived(toApprove.length > MAX_SONGS_PER_APPROVAL);
  const summary = $derived(
    outcome?.kind === 'approved'
      ? plural(outcome.count, 'canción aprobada', 'canciones aprobadas')
      : 'Disco omitido'
  );
</script>

<article class:collapsed aria-busy={busy}>
  <a class="cover" href={`/album/${album.albumId}`} aria-label={`Abrir «${album.album}»`}>
    <CoverImage src={getCoverArtUrl(album.albumId, 300)} alt="" priority="low" />
  </a>

  <div class="body">
    <header>
      <div class="names">
        <h3><a href={`/album/${album.albumId}`}>{album.album}</a></h3>
        <p>
          {album.artist}{#if album.year}{' · '}{album.year}{/if}{#if !collapsed}{' · '}añadido el {formatDay(album.addedAt)}{/if}
        </p>
      </div>
      {#if collapsed}
        <div class="result">
          <span role="status">{summary}</span>
          {#if outcome?.kind === 'skipped' || (outcome?.kind === 'approved' && outcome.batchIds.length > 0)}
            <Button variant="ghost" size="sm" loading={busy} onclick={onUndo} aria-label={`Deshacer: ${album.album}`}>
              Deshacer
            </Button>
          {/if}
        </div>
      {/if}
    </header>

    {#if !collapsed}
      {#if album.basis === 'none'}
        <p class="hint">Sin propuesta de Deezer: elige tú.</p>
      {/if}
      <ul>
        {#each visible as t (t.songId)}
          {@const error = failure(t)}
          <li>
            <label class:done={settled(t)}>
              <input
                type="checkbox"
                checked={settled(t) || picked(t)}
                disabled={busy || settled(t)}
                onchange={(e) => session.picks.set(t.songId, e.currentTarget.checked)}
              />
              <span class="track">
                <span class="title">{t.title}</span>
                {#if t.artist !== album.artist}<span class="feat">{t.artist}</span>{/if}
              </span>
              {#if album.basis !== 'none'}
                <span class="pop" title="Popularidad en Deezer dentro del disco">
                  {#if t.popularity !== null}
                    <span class="bar" aria-hidden="true">
                      <span class="fill" class:on={picked(t)} style:width="{t.popularity}%"></span>
                    </span>
                    <span class="val">{t.popularity}</span>
                  {:else}
                    <span class="val">—</span>
                  {/if}
                </span>
              {/if}
              <span class="time">{formatTime(t.duration)}</span>
            </label>
            {#if error}<p class="error"><WarningCircle size={14} weight="fill" /> {error}</p>{/if}
          </li>
        {/each}
      </ul>
      {#if hidden > 0}
        <button type="button" class="more" onclick={() => (expanded = true)}>
          Ver {hidden === 1 ? 'la restante' : `las ${hidden} restantes`}
        </button>
      {/if}

      <footer>
        <Button
          variant="secondary"
          size="sm"
          loading={busy}
          disabled={toApprove.length === 0 || tooMany}
          onclick={() => onApprove(toApprove)}
        >
          {hasFailures ? 'Reintentar' : 'Aprobar'}
          {toApprove.length > 0 ? plural(toApprove.length, 'canción', 'canciones') : ''}
        </Button>
        {#if partial}
          <Button variant="ghost" size="sm" disabled={busy} onclick={onClose}>Dejarlo así</Button>
        {:else}
          <Button variant="ghost" size="sm" disabled={busy} onclick={onSkip}>Omitir disco</Button>
        {/if}
        {#if tooMany}<span class="hint">Máximo {MAX_SONGS_PER_APPROVAL} canciones por aprobación.</span>{/if}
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
  .cover:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .collapsed { grid-template-columns: 48px minmax(0, 1fr); padding: var(--space-3) 0; align-items: center; }
  .collapsed .cover { opacity: 0.45; }

  .body { min-width: 0; display: flex; flex-direction: column; gap: var(--space-3); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .names { min-width: 0; }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 600; }
  h3 a { color: var(--text-primary); text-decoration: none; }
  h3 a:hover { text-decoration: underline; }
  .names p, .hint { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  .result { display: flex; align-items: center; gap: var(--space-1); flex-shrink: 0; font-size: var(--text-sm); color: var(--text-secondary); }

  ul { list-style: none; margin: 0 calc(-1 * var(--space-2)); padding: 0; }
  label {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 36px;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }
  label:hover { background: var(--row-hover); }
  label.done { cursor: default; }
  input { width: 16px; height: 16px; flex-shrink: 0; margin: 0; accent-color: var(--accent); cursor: inherit; color-scheme: light; }
  /* La casilla nativa sigue al sistema; aquí manda el tema de la app. */
  :global(:root.dark) input { color-scheme: dark; }
  .track { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: var(--space-2); }
  .title { font-size: var(--text-sm); color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .feat { flex-shrink: 1; min-width: 0; font-size: var(--text-xs); color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pop { display: flex; align-items: center; justify-content: flex-end; gap: var(--space-2); width: 150px; flex-shrink: 0; }
  .bar { flex: 1; height: 4px; border-radius: var(--radius-full); background: var(--viz-track); overflow: hidden; }
  .fill { display: block; height: 100%; border-radius: inherit; background: var(--viz-neutral); }
  .fill.on { background: var(--viz-focus); }
  .val, .time { font-size: var(--text-xs); color: var(--text-secondary); font-variant-numeric: tabular-nums; text-align: right; }
  .val { width: 3ch; }
  .time { width: 5ch; flex-shrink: 0; }
  .error {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 var(--space-2) calc(var(--space-2) + 16px + var(--space-3));
    font-size: var(--text-xs);
    color: var(--status-danger-text);
  }
  .error :global(svg) { flex-shrink: 0; }
  .more {
    align-self: flex-start;
    padding: 6px 0;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-accent);
    cursor: pointer;
  }
  .more:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius-xs); }
  footer { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }

  @media (max-width: 640px) {
    article { grid-template-columns: 56px minmax(0, 1fr); gap: var(--space-3); }
    article:not(.collapsed) .body { display: contents; }
    article:not(.collapsed) .body > :global(:not(header)) { grid-column: 1 / -1; }
    label { min-height: 44px; }
    .pop { width: 72px; }
    .time { display: none; }
    .more { min-height: 44px; }
    footer { flex-direction: column; align-items: stretch; }
    footer :global(button[data-size]) { height: 44px; }
  }
</style>

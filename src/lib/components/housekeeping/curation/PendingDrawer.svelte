<script lang="ts">
  /**
   * Botón «Pendientes · N» y su cajón: la lista de la compra, con discos y
   * canciones. Los baja el bot de descargas; las tiendas quedan para lo que no
   * encuentra o si no está configurado.
   */
  import { createQuery } from '@tanstack/svelte-query';
  import { X } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { getPending, getPendingAlbums } from '$services/curation';
  import DownloadState from '$components/housekeeping/downloads/DownloadState.svelte';
  import { downloadsOnceQuery, useDownloads } from '$components/housekeeping/downloads/downloads.svelte';
  import { downloadView, pollEvery } from '$utils/downloads';
  import type { Download } from '$types/downloads';
  import { formatDay, storeLinks } from '$utils/curation';
  import { useAlbumDecisions } from './albums.svelte';
  import { CURATION_KEYS, type Decisions } from './decisions.svelte';

  let { decisions }: { decisions: Decisions } = $props();
  const albumDecisions = useAlbumDecisions();
  const downloads = useDownloads();
  const downloadsQ = createQuery(downloadsOnceQuery);
  const configured = $derived(downloadsQ.data?.configured ?? false);
  let open = $state(false);

  const songsQ = createQuery(() => ({
    queryKey: CURATION_KEYS.pending,
    queryFn: getPending,
    staleTime: 60_000,
    refetchInterval: open ? (q) => pollEvery((q.state.data?.items ?? []).map((s) => s.download), new Date()) : false,
    retry: false
  }));
  const albumsQ = createQuery(() => ({
    queryKey: CURATION_KEYS.pendingAlbums,
    queryFn: getPendingAlbums,
    staleTime: 60_000,
    refetchInterval: open ? (q) => pollEvery((q.state.data?.items ?? []).map((a) => a.download), new Date()) : false,
    retry: false
  }));

  type Row = {
    id: string;
    what: 'song' | 'album';
    title: string;
    artist: string;
    detail: string;
    got: boolean;
    busy: boolean;
    download: Download | null;
    ask: () => void;
    remove: () => void;
  };
  const albums = $derived(
    (albumsQ.data?.items ?? []).map((a): Row => ({
      id: `album ${a.key}`,
      what: 'album',
      title: a.title,
      artist: a.artist,
      detail: `desde el ${formatDay(a.since)}${a.owned > 0 && a.songs ? ` · tienes ${a.owned} de ${a.songs}` : ''}`,
      got: a.inLibrary,
      busy: albumDecisions.isBusy(a.key),
      download: a.download ?? null,
      ask: () => albumDecisions.set(a.key, 'pending'),
      remove: () => albumDecisions.set(a.key, null)
    }))
  );
  const songs = $derived(
    (songsQ.data?.items ?? []).map((s): Row => ({
      id: `song ${s.key}`,
      what: 'song',
      title: s.title,
      artist: s.artist,
      detail: `desde el ${formatDay(s.since)}`,
      got: s.library !== null,
      busy: decisions.isBusy({ key: s.key }),
      download: s.download ?? null,
      ask: () => decisions.download(s),
      remove: () => decisions.removePending(s)
    }))
  );
  const wantedAlbums = $derived(albums.filter((r) => !r.got));
  const wantedSongs = $derived(songs.filter((r) => !r.got));
  const got = $derived([...albums, ...songs].filter((r) => r.got));
  /** Con una de las dos listas sin leer, la suma sería falsa. */
  const count = $derived(songsQ.data && albumsQ.data ? wantedAlbums.length + wantedSongs.length : null);
  const lists = $derived([
    { q: albumsQ, name: 'los discos' },
    { q: songsQ, name: 'las canciones' }
  ]);
</script>

{#snippet row(item: Row)}
  {@const failed = item.download?.status === 'not_found' || item.download?.status === 'canceled'}
  <li>
    <div class="text">
      <span class="title">{item.title}</span>
      <span class="sub">{item.artist}{#if !item.got}{' · '}{item.detail}{/if}</span>
      {#if !item.got && item.download}
        <DownloadState view={downloadView(item.download, new Date())} title={item.title} />
      {/if}
      {#if !item.got && (!configured || failed)}
        <span class="stores">
          Buscar en
          {#each storeLinks(item.title, item.artist, item.what) as store (store.name)}
            <a href={store.url} target="_blank" rel="noopener noreferrer">{store.name}</a>
          {/each}
        </span>
      {/if}
    </div>
    {#if item.got}<AdminStatusPill tone="ok" label={item.what === 'album' ? 'Conseguido' : 'Conseguida'} />{/if}
    {#if !item.got && configured && item.download && failed}
      <Button variant="secondary" size="sm" disabled={downloads.busy.has(item.download.id)} onclick={() => item.download && downloads.retry(item.download)} aria-label={`Reintentar: ${item.title}`}>Reintentar</Button>
    {:else if !item.got && configured && !item.download}
      <Button variant="secondary" size="sm" disabled={item.busy} onclick={item.ask} aria-label={`Descargar: ${item.title}`}>Descargar</Button>
    {/if}
    <button
      type="button"
      class="remove"
      disabled={item.busy}
      onclick={item.remove}
      aria-label={`Quitar de pendientes: ${item.title}`}
      title="Quitar de pendientes"
    ><X size={14} weight="bold" /></button>
  </li>
{/snippet}

{#snippet group(title: string, rows: Row[])}
  {#if rows.length > 0}
    <section>
      <h3>{title}</h3>
      <ul>{#each rows as item (item.id)}{@render row(item)}{/each}</ul>
    </section>
  {/if}
{/snippet}

<Button variant="secondary" size="sm" onclick={() => (open = true)}>
  Pendientes{#if count !== null}{' · '}{count}{/if}
</Button>

<DetailDrawer {open} title="Pendientes" onClose={() => (open = false)}>
  {#each lists as { q, name } (name)}
    {#if q.isPending}
      <p class="note" aria-busy="true">Cargando {name}…</p>
    {:else if q.isError && !q.data}
      <p class="note">No se han podido leer {name}: {q.error.message}</p>
      <div class="retry"><Button variant="secondary" size="sm" onclick={() => q.refetch()}>Reintentar</Button></div>
    {/if}
  {/each}
  {#if songsQ.data && albumsQ.data && albums.length + songs.length === 0}
    <p class="note">Aquí se guardan los discos y las canciones que quieres conseguir.</p>
  {/if}
  {@render group('Discos', wantedAlbums)}
  {@render group('Canciones', wantedSongs)}
  {@render group('Ya en tu biblioteca', got)}
</DetailDrawer>

<style>
  .retry { margin-bottom: var(--space-4); }
  section + section { margin-top: var(--space-6); }
  .note { margin: 0 0 var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  h3 { margin: 0 0 var(--space-1); font-size: var(--text-sm); font-weight: 600; color: var(--text-secondary); }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  li:last-child { border-bottom: 0; }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .title { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  .sub, .stores { font-size: var(--text-xs); color: var(--text-secondary); }
  .stores { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .stores a { color: var(--text-accent); font-weight: 600; text-decoration: none; }
  .stores a:hover { text-decoration: underline; }
  .remove {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
  }
  .remove:hover:not(:disabled) { background: var(--bg-surface-hover); color: var(--text-primary); }
  .remove:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .remove:disabled { opacity: 0.5; }
  @media (max-width: 640px) {
    .remove { width: 44px; height: 44px; }
    li :global(button[data-size]) { height: 44px; }
  }
</style>

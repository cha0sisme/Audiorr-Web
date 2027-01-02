<script lang="ts">
  /** Artistas que se buscan siempre en FLAC. */
  import { createQuery, useQueryClient } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import Input from '$components/shared/Input.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { getFlacArtists, setFlacArtist } from '$services/downloads';
  import { downloadsLoadError } from '$utils/downloads';
  import { DOWNLOAD_KEYS } from './keys';

  const client = useQueryClient();
  let open = $state(false);
  const artistsQ = createQuery(() => ({ queryKey: DOWNLOAD_KEYS.flac, queryFn: getFlacArtists, staleTime: 30_000, retry: false }));
  const artists = $derived([...(artistsQ.data?.items ?? [])].sort((a, b) => a.localeCompare(b, 'es')));

  let name = $state('');
  /** Nombre que se está quitando; «+» al añadir. */
  let busy = $state<string | null>(null);
  let error = $state<string | null>(null);

  async function change(what: string, artist: string, on: boolean): Promise<boolean> {
    if (busy !== null) return false;
    busy = what;
    error = null;
    try {
      client.setQueryData(DOWNLOAD_KEYS.flac, await setFlacArtist(artist, on));
      return true;
    } catch (err) {
      error = err instanceof Error ? err.message : 'No se ha podido guardar.';
      return false;
    } finally {
      busy = null;
    }
  }
  async function add(e: SubmitEvent) {
    e.preventDefault();
    if (name.trim() && (await change('+', name.trim(), true))) name = '';
  }
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>
  Siempre en FLAC{#if artistsQ.data}{' · '}{artists.length}{/if}
</Button>

<DetailDrawer {open} title="Siempre en FLAC" onClose={() => (open = false)}>
  <p>Lo de estos artistas se busca solo en FLAC. Lo de los demás, en el mejor MP3 que haya, y en FLAC si no hay ninguno bueno.</p>

  {#if artistsQ.isPending}
    <p aria-busy="true">Cargando…</p>
  {:else if artistsQ.isError && !artistsQ.data}
    <p>{downloadsLoadError(artistsQ.error, 'No se ha podido leer la lista.')}</p>
    <Button variant="secondary" size="sm" onclick={() => artistsQ.refetch()}>Reintentar</Button>
  {:else}
    <form onsubmit={add} novalidate>
      <Input label="Añadir artista" bind:value={name} maxlength={200} autocomplete="off" />
      {#if error}<p class="fail" role="alert">{error}</p>{/if}
      <div class="submit"><Button type="submit" variant="secondary" size="sm" loading={busy === '+'} disabled={busy !== null || !name.trim()}>Añadir</Button></div>
    </form>
    {#if artists.length > 0}
      <ul>
        {#each artists as artist (artist)}
          <li>
            <span>{artist}</span>
            <Button variant="ghost" size="sm" loading={busy === artist} disabled={busy !== null} onclick={() => change(artist, artist, false)} aria-label={`Quitar: ${artist}`}>Quitar</Button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</DetailDrawer>

<style>
  p { margin: 0; font-size: var(--text-sm); line-height: 1.45; color: var(--text-secondary); }
  form { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-3) 0; }
  ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--separator-subtle); }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-2) 0; border-bottom: 1px solid var(--separator-subtle); }
  span { min-width: 0; font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  .fail { color: var(--status-danger-text); }
  @media (max-width: 640px) {
    li :global(button[data-size]), .submit :global(button[data-size]) { height: 44px; }
  }
</style>

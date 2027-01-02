<script lang="ts">
  /** Pedir una canción o un disco. La vista previa es opcional: nunca bloquea «Descargar». */
  import { MusicNote } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import Input from '$components/shared/Input.svelte';
  import SegmentedControl from '$components/shared/SegmentedControl.svelte';
  import { previewDownload, type DownloadOrder } from '$services/downloads';
  import { previewText } from '$utils/downloads';
  import type { DownloadKind, DownloadPreview, Wanted } from '$types/downloads';
  import { orderId, type Downloads } from './downloads.svelte';

  let { downloads }: { downloads: Downloads } = $props();

  let kind = $state<DownloadKind>('song');
  let format = $state<Wanted | 'auto'>('auto');
  let artist = $state('');
  let title = $state('');
  let tried = $state(false);

  const order = $derived<DownloadOrder>({
    kind,
    artist: artist.trim(),
    title: title.trim(),
    ...(format === 'auto' ? {} : { format })
  });
  const ready = $derived(order.artist !== '' && order.title !== '');
  const asking = $derived(downloads.busy.has(orderId(order)));

  /** Va con lo que se preguntó: al cambiar un campo deja de valer. */
  type Look = { id: string; result: DownloadPreview | null; error: string | null };
  const lookId = $derived(JSON.stringify(order));
  let look = $state.raw<Look | null>(null);
  const shown = $derived(look?.id === lookId ? look : null);
  const looking = $derived(shown !== null && !shown.result && !shown.error);

  async function preview() {
    tried = true;
    if (!ready || looking) return;
    const id = lookId;
    look = { id, result: null, error: null };
    let done: Look;
    try {
      done = { id, result: await previewDownload(order), error: null };
    } catch (err) {
      done = { id, result: null, error: err instanceof Error ? err.message : 'No se ha podido buscar.' };
    }
    if (look?.id === id) look = done;
  }
  async function send(force: boolean) {
    tried = true;
    if (!ready) return;
    const sent = title;
    if (!(await downloads.request(force ? { ...order, force } : order))) return;
    // Lo normal es pedir varias del mismo artista.
    if (title === sent) title = '';
    tried = false;
  }
</script>

<form
  novalidate
  onsubmit={(e) => {
    e.preventDefault();
    void send(false);
  }}
>
  <SegmentedControl
    items={[{ id: 'song', label: 'Canción' }, { id: 'album', label: 'Disco' }]}
    value={kind}
    onChange={(k: DownloadKind) => (kind = k)}
    ariaLabel="Qué pedir"
  />
  <div class="fields">
    <Input label="Artista" bind:value={artist} maxlength={200} autocomplete="off" error={tried && !order.artist ? 'Falta el artista' : undefined} />
    <Input
      label={kind === 'song' ? 'Canción' : 'Disco'}
      bind:value={title}
      maxlength={200}
      autocomplete="off"
      error={tried && !order.title ? `Falta ${kind === 'song' ? 'la canción' : 'el disco'}` : undefined}
    />
    <label>
      Formato
      <select bind:value={format}>
        <option value="auto">Según el artista</option>
        <option value="mp3">MP3</option>
        <option value="flac">FLAC</option>
      </select>
    </label>
  </div>
  <div class="buttons">
    <Button type="submit" size="sm" loading={asking}>Descargar</Button>
    <Button variant="secondary" size="sm" loading={looking} onclick={preview}>Ver qué encontraría</Button>
  </div>

  <div role="status">
    {#if looking}
      <p>Buscando, puede tardar un minuto.</p>
    {:else if shown?.error}
      <p class="warn">{shown.error}</p>
    {:else if shown?.result}
      {@const found = shown.result}
      <div class="found">
        <div class="art">
          <CoverImage src={found.cover ?? undefined} alt="">
            {#snippet fallback()}<MusicNote size={18} />{/snippet}
          </CoverImage>
        </div>
        <div class="text">
          <p class="title">{found.title} · {found.artist}</p>
          <p>{previewText(found)}</p>
          {#if found.owned}<p>Ya está en tu biblioteca.</p>{/if}
        </div>
        {#if found.owned && found.found > 0}
          <Button variant="secondary" size="sm" disabled={asking} onclick={() => send(true)}>Descargar igualmente</Button>
        {/if}
      </div>
    {/if}
  </div>
</form>

<style>
  form { display: flex; flex-direction: column; gap: var(--space-4); }
  .fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 190px; align-items: start; gap: var(--space-4); }
  label { display: grid; gap: var(--space-2); font-size: var(--text-sm); font-weight: 500; line-height: 1.3; color: var(--text-primary); }
  select {
    width: 100%;
    height: 40px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-base);
    font-weight: 400;
    color-scheme: light;
  }
  /* El desplegable nativo sigue al sistema; aquí manda el tema de la app. */
  :global(:root.dark) select { color-scheme: dark; }
  select:focus { outline: none; border-color: var(--border-focus); box-shadow: var(--focus-ring); }
  .buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
  .warn { color: var(--status-warning-text); }
  .found { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-4); }
  .art { width: 48px; aspect-ratio: 1; border-radius: var(--radius-sm); overflow: hidden; background: var(--artwork-placeholder-bg); color: var(--artwork-placeholder-fg); }
  .text { flex: 1; min-width: 200px; }
  .title { font-weight: 600; color: var(--text-primary); }
  @media (max-width: 860px) {
    .fields { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 640px) {
    select, .fields :global(input) { height: 44px; }
    form :global(button[data-size]) { height: 44px; }
  }
</style>

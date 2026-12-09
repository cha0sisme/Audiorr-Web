<script lang="ts">
  /**
   * /rewind — Audiorr Rewind (resumen anual). Mirrors RewindScreen.kt.
   *
   * Vive DENTRO del shell (no es bare route) como overlay a pantalla
   * completa: al cerrar no se re-monta el shell y la música no se entera.
   * Comparte la query del Home (`rewindQueryKey`) → si se entra desde la
   * tarjeta, abre al instante con el manifiesto ya cacheado.
   */
  import { createQuery } from '@tanstack/svelte-query';
  import { afterNavigate, goto } from '$app/navigation';
  import RewindPlayer from '$components/rewind/RewindPlayer.svelte';
  import { credentials } from '$stores/credentials.svelte';
  import { pageTitle } from '$stores/page-title.svelte';
  import { getRewindManifest, rewindQueryKey } from '$services/rewind';

  const year = new Date().getFullYear();

  const rewindQ = createQuery(() => ({
    queryKey: rewindQueryKey(credentials.current?.username ?? '', year),
    queryFn: () => getRewindManifest(credentials.current!.username, year),
    enabled: credentials.isConfigured,
    staleTime: 30 * 60 * 1000
  }));

  $effect(() => {
    pageTitle.set([`Rewind ${year}`]);
  });

  // Precarga de lottie-web mientras llega/abre el manifiesto (chunk diferido).
  $effect(() => {
    void import('lottie-web/build/player/lottie_light');
  });

  // Cerrar = volver a donde estaba el usuario; si se entró por URL directa,
  // al Home SIN dejar /rewind en el historial.
  let cameFromApp = false;
  afterNavigate(({ from }) => {
    cameFromApp = from !== null;
  });
  function close() {
    if (cameFromApp) history.back();
    else void goto('/', { replaceState: true });
  }
</script>

<svelte:head>
  <!-- Clash Display + General Sans (ITF Free Font License). Se sirven desde
       la API de Fontshare, que es la vía que la licencia permite para web:
       prohíbe alojar los ficheros en un servidor público (este repo lo es). -->
  <link rel="preconnect" href="https://api.fontshare.com" crossorigin="anonymous" />
  <link
    rel="stylesheet"
    href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600,700&f[]=general-sans@400,500,600&display=swap"
  />
</svelte:head>

{#if rewindQ.data}
  <RewindPlayer manifest={rewindQ.data} onClose={close} />
{:else}
  <div class="empty" role="dialog" aria-modal="true" aria-label="Audiorr Rewind">
    {#if rewindQ.isPending && credentials.isConfigured}
      <span class="spinner" aria-label="Cargando"></span>
    {:else}
      <p class="msg">
        {rewindQ.isError
          ? 'No hemos podido cargar tu Rewind.'
          : `Tu Rewind ${year} llega en diciembre.`}
      </p>
      <button type="button" class="back" onclick={close}>Volver</button>
    {/if}
  </div>
{/if}

<style>
  .empty {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--space-4);
    background: var(--rw-backdrop);
    color: var(--rw-on-bg);
    text-align: center;
    padding: var(--space-6);
  }
  .msg {
    margin: 0;
    font-size: var(--text-lg);
    color: var(--rw-on-bg-muted);
  }
  .back {
    padding: var(--space-3) var(--space-6);
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--rw-on-bg) 10%, transparent);
    color: var(--rw-on-bg);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .spinner {
    width: var(--space-8);
    height: var(--space-8);
    border-radius: 50%;
    border: 3px solid color-mix(in srgb, var(--rw-on-bg) 18%, transparent);
    border-top-color: var(--rw-accent);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
</style>

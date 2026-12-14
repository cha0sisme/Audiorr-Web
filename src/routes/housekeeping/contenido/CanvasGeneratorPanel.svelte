<script lang="ts">
  /**
   * Auto-Generador de Canvas desde YouTube — panel admin housekeeping.
   *
   * Flujo:
   *   1) Buscar canción en Navidrome.
   *   2) Pegar URL de YouTube + elegir modo (random | loop).
   *   3) Generar → encola el job en la cola FIFO del backend y el panel queda
   *      libre para mandar más. La lista de cola (en cola / en curso /
   *      recientes) la pinta el store `canvasJobs`, que también recoge los
   *      jobs enviados desde el menú de 3 puntos de las canciones.
   *   4) Si ya existe canvas para esta canción → modal de confirmación
   *      con phone-frame del canvas actual + opción "Reemplazar" (force:true).
   *   5) Al terminar un job → toast + invalidar caches de canvas (store).
   *
   * Servicio: $services/CanvasGenerationService.ts
   */
  import { untrack } from 'svelte';
  import { createQuery, useQueryClient } from '@tanstack/svelte-query';
  import {
    MagnifyingGlass,
    LinkSimple,
    X,
    Check,
    MusicNote,
    Warning,
    YoutubeLogo,
    ArrowsClockwise,
    Sparkle,
    Repeat,
    Clock
  } from 'phosphor-svelte';
  import * as nav from '$services/NavidromeService';
  import { getCoverArtUrl } from '$services/NavidromeService';
  import { backendService } from '$services/BackendService.svelte';
  import {
    enqueueCanvasJob,
    isLikelyYoutubeUrl,
    extractYoutubeVideoId,
    canonicalYoutubeUrl,
    CanvasGenerateError
  } from '$services/CanvasGenerationService';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import CanvasAdvancedSettings from '$components/shared/CanvasAdvancedSettings.svelte';
  import { canvasJobs } from '$stores/canvas-jobs.svelte';
  import { groupJobs } from '$utils/canvasJobs';
  import { DEFAULT_CANVAS_SETTINGS } from '$utils/canvasFragments';
  import { credentials } from '$stores/credentials.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import type { NavidromeSong } from '$types/navidrome';
  import type {
    CanvasEntry,
    CanvasGenerateMode,
    CanvasGenerationJob,
    CanvasGenerationPhase
  } from '$types/backend';

  const queryClient = useQueryClient();

  // ─── Búsqueda Navidrome ───────────────────────────────────────────────
  let searchValue = $state('');
  let searchDebounced = $state('');
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  function handleSearchInput(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    searchValue = v;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => (searchDebounced = v.trim()), 250);
  }

  const searchQ = createQuery(() => ({
    queryKey: ['hk-cangen-search', searchDebounced],
    queryFn: () =>
      nav.search3(searchDebounced, {
        artistCount: 0,
        albumCount: 0,
        songCount: 20
      }),
    enabled: credentials.isConfigured && searchDebounced.length >= 2,
    staleTime: 60 * 1000
  }));
  const searchResults = $derived(searchQ.data?.songs ?? []);

  // ─── Estado del form ──────────────────────────────────────────────────
  let selectedSong = $state<NavidromeSong | null>(null);
  let youtubeUrl = $state('');
  let mode = $state<CanvasGenerateMode>('random');
  let showAdvanced = $state(false);
  // 5 fragmentos × 3 s = 15 s; los tres valores van enlazados (CanvasAdvancedSettings).
  let settings = $state({ ...DEFAULT_CANVAS_SETTINGS });

  const urlOk = $derived(youtubeUrl.length === 0 || isLikelyYoutubeUrl(youtubeUrl));
  // Detecta si el enlace pegado arrastra parámetros de más (list, index, t, si…)
  // que se descartarán al enviar solo el vídeo. Solo mostramos el aviso cuando
  // reconocemos un ID Y la forma canónica difiere de lo pegado (trim).
  const youtubeVideoId = $derived(extractYoutubeVideoId(youtubeUrl));
  const urlHasExtras = $derived(
    youtubeVideoId !== null && youtubeUrl.trim() !== canonicalYoutubeUrl(youtubeUrl)
  );
  const canGenerate = $derived(
    !!selectedSong && youtubeUrl.trim().length > 0 && urlOk
  );

  // ─── Envío ────────────────────────────────────────────────────────────
  // El panel NO se bloquea mientras hay jobs: cada envío queda en la cola FIFO
  // del backend y se ve en la lista de abajo. `submitting` solo cubre el POST.
  let pendingForceCanvas = $state<CanvasEntry | null>(null);
  let submitting = $state(false);

  const grouped = $derived(groupJobs(canvasJobs.jobs));
  const hasAnyJob = $derived(canvasJobs.jobs.length > 0);

  // Recoge jobs lanzados desde otro sitio (menú de 3 puntos) y, cuando uno
  // termina, invalida las queries propias de esta página.
  $effect(() => {
    untrack(() => void canvasJobs.refresh());
    return canvasJobs.onFinished((j) => {
      void queryClient.invalidateQueries({ queryKey: ['hk-canvas-existing', j.songId] });
      void queryClient.invalidateQueries({ queryKey: ['hk-canvas-search'] });
    });
  });

  // ─── Estado actual de canvas para la canción (para hint "ya tiene") ───
  const existingQ = createQuery(() => ({
    queryKey: ['hk-canvas-existing', selectedSong?.id ?? ''],
    queryFn: async () => {
      // Reutilizamos `getCanvasBySongId` del canvas-admin para consistencia
      // con el panel Spotify (misma queryKey, misma invalidación).
      const mod = await import('$services/canvas-admin');
      return mod.getCanvasBySongId(selectedSong!.id);
    },
    enabled: credentials.isConfigured && !!selectedSong,
    staleTime: 5 * 60 * 1000,
    retry: false
  }));

  // El backend a veces devuelve un CanvasEntry con `canvasUrl: null` y
  // `localPath: null` para canciones que solo tienen metadata sembrada
  // pero sin canvas resuelto. Un `if existingQ.data` directo trataría eso
  // como "tiene canvas" → falso positivo. Solo consideramos que hay canvas
  // cuando existe URL externa o localPath.
  const existingCanvas = $derived<CanvasEntry | null>(
    existingQ.data && (existingQ.data.canvasUrl || existingQ.data.localPath)
      ? existingQ.data
      : null
  );
  const existingCanvasUrl = $derived(
    existingCanvas ? existingCanvasVideoUrl(existingCanvas) : null
  );

  // ─── Acciones del UI ──────────────────────────────────────────────────
  function handleSelectSong(s: NavidromeSong) {
    selectedSong = s;
    searchValue = '';
    searchDebounced = '';
    pendingForceCanvas = null;
  }
  function handleClearSelection() {
    selectedSong = null;
    youtubeUrl = '';
    pendingForceCanvas = null;
  }

  async function submit(force: boolean) {
    if (!selectedSong || !canGenerate || submitting) return;
    submitting = true;
    const song = selectedSong;
    try {
      const r = await enqueueCanvasJob({
        songId: song.id,
        youtubeUrl: youtubeUrl.trim(),
        mode,
        fragments: settings.fragments,
        fragmentSec: settings.fragmentSec,
        durationSec: settings.durationSec,
        force
      });
      canvasJobs.notifyEnqueued(r.job);
      toasts.success('Canvas en cola', `«${song.title}» — se generará en cuanto sea su turno.`);
      pendingForceCanvas = null;
      // Listo para el siguiente: vaciamos canción y URL, mantenemos modo y ajustes.
      selectedSong = null;
      youtubeUrl = '';
    } catch (e) {
      if (e instanceof CanvasGenerateError) {
        if (e.kind === 'existing-canvas' && e.existingCanvas) {
          pendingForceCanvas = e.existingCanvas;
        } else if (e.kind === 'existing-job') {
          // Mutex por canción del backend: aviso, no error.
          toasts.info(
            'Ya estaba en cola',
            `«${song.title}» ya tiene un job en cola o en curso; lo ves en la lista.`
          );
          canvasJobs.notifyEnqueued(e.existingJob);
        } else if (e.kind === 'bad-request') {
          toasts.warning('Datos no válidos', e.message);
        } else if (e.kind === 'not-found-song') {
          toasts.error('Canción no encontrada', e.message);
        } else if (e.kind === 'no-credentials') {
          toasts.error('Backend sin credenciales Navidrome', e.message);
        } else {
          toasts.error('No se ha podido generar', e.message);
        }
      } else {
        toasts.error(
          'No se ha podido generar',
          e instanceof Error ? e.message : 'Algo ha ido mal'
        );
      }
    } finally {
      submitting = false;
    }
  }

  async function confirmOverwrite() {
    pendingForceCanvas = null;
    await submit(true);
  }
  function cancelOverwrite() {
    pendingForceCanvas = null;
  }

  // ─── Helpers de UI ────────────────────────────────────────────────────
  function existingCanvasVideoUrl(c: CanvasEntry): string | null {
    if (c.localPath) {
      const apiPath = c.localPath.replace(/^\/canvas-files\//, '/api/canvas/files/');
      return backendService.fileUrl(apiPath);
    }
    return c.canvasUrl ?? null;
  }

  const PHASES: CanvasGenerationPhase[] = [
    'probing',
    'downloading',
    'evaluating',
    'concatenating',
    'normalizing'
  ];
  const PHASE_LABEL: Record<CanvasGenerationPhase, string> = {
    probing: 'Inspeccionando vídeo',
    downloading: 'Descargando',
    evaluating: 'Evaluando fragmentos',
    concatenating: 'Concatenando',
    normalizing: 'Normalizando'
  };
  function phaseIndex(p: CanvasGenerationPhase | null): number {
    if (!p) return -1;
    return PHASES.indexOf(p);
  }
  function jobSummary(j: CanvasGenerationJob): string {
    return j.mode === 'loop'
      ? `loop · ${j.durationSec} s`
      : `${j.fragments} × ${j.fragmentSec} s = ${j.durationSec} s`;
  }
</script>

<AdminPanel title="Generar Canvas desde YouTube">
  {#snippet info()}
    Cuando Spotify no tiene Canvas oficial, podemos crearlo a partir de un
    vídeo de YouTube. Modo aleatorio para clips dinámicos; modo loop para
    visualizadores.
  {/snippet}

  <!-- Paso 1: canción ────────────────────────────────────────────────── -->
  <div class="hk-step">
    <span class="hk-step-tag">1</span>
    <div class="hk-step-body">
      <span class="hk-block-label">¿Qué canción?</span>

      {#if !selectedSong}
        <span class="hk-input">
          <MagnifyingGlass size={14} weight="bold" />
          <input
            type="text"
            placeholder="Busca por título o artista en tu biblioteca"
            value={searchValue}
            oninput={handleSearchInput}
          />
          {#if searchValue.length > 0}
            <button
              type="button"
              class="hk-input-clear"
              onclick={() => {
                searchValue = '';
                searchDebounced = '';
              }}
              aria-label="Limpiar"
            >
              <X size={11} weight="bold" />
            </button>
          {/if}
        </span>

        {#if searchDebounced.length >= 2}
          {#if searchQ.isPending}
            <p class="hk-step-empty">Buscando…</p>
          {:else if searchResults.length === 0}
            <p class="hk-step-empty">
              Nada coincide con <strong>"{searchDebounced}"</strong>.
            </p>
          {:else}
            <ul class="hk-search-list">
              {#each searchResults as s (s.id)}
                <li>
                  <button
                    type="button"
                    class="hk-search-row"
                    onclick={() => handleSelectSong(s)}
                  >
                    <span class="hk-row-cover">
                      {#if s.coverArt}
                        <img src={getCoverArtUrl(s.coverArt, 80)} alt="" loading="lazy" />
                      {:else}
                        <MusicNote size={14} weight="regular" />
                      {/if}
                    </span>
                    <span class="hk-row-meta">
                      <span class="hk-row-title">{s.title}</span>
                      <span class="hk-row-sub">
                        {s.artist ?? 'Sin artista'}
                        {#if s.album} · {s.album}{/if}
                      </span>
                    </span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        {:else if searchValue.length === 0}
          <p class="hk-step-hint">Escribe al menos 2 letras para empezar.</p>
        {/if}
      {:else}
        <div class="hk-selected">
          <span class="hk-row-cover lg">
            {#if selectedSong.coverArt}
              <img src={getCoverArtUrl(selectedSong.coverArt, 200)} alt="" loading="lazy" />
            {:else}
              <MusicNote size={20} weight="regular" />
            {/if}
          </span>
          <div class="hk-selected-meta">
            <span class="hk-selected-title">{selectedSong.title}</span>
            <span class="hk-selected-sub">
              {selectedSong.artist ?? 'Sin artista'}
              {#if selectedSong.album} · {selectedSong.album}{/if}
            </span>
            {#if existingCanvas}
              <span class="hk-existing">
                <Check size={11} weight="bold" />
                Ya tiene canvas
                {#if existingCanvas.source === 'generated'}(generado){:else}(Spotify){/if}
              </span>
            {/if}
          </div>
          <button
            type="button"
            class="hk-btn-ghost"
            onclick={handleClearSelection}
            disabled={submitting}
          >
            Cambiar
          </button>
        </div>

        {#if existingCanvas && existingCanvasUrl}
          <div class="hk-existing-preview">
            <div class="hk-preview-wrap sm">
              <video
                class="hk-preview-video"
                src={existingCanvasUrl}
                autoplay
                loop
                muted
                playsinline
                controls={false}
              ></video>
            </div>
            <div class="hk-existing-preview-meta">
              <span class="hk-block-label">Canvas vinculado</span>
              <span class="hk-existing-preview-sub">
                {#if existingCanvas.source === 'generated'}
                  Generado anteriormente desde YouTube.
                {:else}
                  Canvas oficial de Spotify.
                {/if}
              </span>
              <span class="hk-existing-preview-hint">
                Genera otro abajo y se reemplazará tras confirmar.
              </span>
            </div>
          </div>
        {/if}
      {/if}
    </div>
  </div>

  <!-- Paso 2: YouTube URL + modo + advanced ──────────────────────────── -->
  <div class="hk-step" class:disabled={!selectedSong}>
    <span class="hk-step-tag">2</span>
    <div class="hk-step-body">
      <span class="hk-block-label">¿De qué vídeo?</span>

      <span class="hk-input" class:hk-input-error={!urlOk}>
        <LinkSimple size={14} weight="bold" />
        <input
          type="text"
          placeholder="https://www.youtube.com/watch?v=..."
          value={youtubeUrl}
          oninput={(e) => (youtubeUrl = e.currentTarget.value)}
          disabled={!selectedSong || submitting}
        />
        {#if youtubeUrl.length > 0}
          <button
            type="button"
            class="hk-input-clear"
            onclick={() => (youtubeUrl = '')}
            aria-label="Limpiar"
          >
            <X size={11} weight="bold" />
          </button>
        {/if}
      </span>

      {#if !urlOk}
        <span class="hk-step-hint warning">
          <Warning size={11} weight="fill" /> No reconozco esto como un enlace de YouTube.
        </span>
      {:else if urlHasExtras}
        <span class="hk-step-hint">
          Se usará solo el vídeo <code>v={youtubeVideoId}</code> — se ignoran lista, índice y tiempo.
        </span>
      {/if}

      <span class="hk-block-label" style="margin-top: 6px;">Modo</span>
      <div class="hk-mode-row">
        <button
          type="button"
          class="hk-mode-chip"
          class:active={mode === 'random'}
          onclick={() => (mode = 'random')}
          disabled={submitting}
        >
          <Sparkle size={13} weight={mode === 'random' ? 'fill' : 'regular'} />
          <span>
            <strong>Fragmentos aleatorios</strong>
            <em>{settings.fragments} cortes de {settings.fragmentSec} s tipo collage (Spotify-style)</em>
          </span>
        </button>
        <button
          type="button"
          class="hk-mode-chip"
          class:active={mode === 'loop'}
          onclick={() => (mode = 'loop')}
          disabled={submitting}
        >
          <Repeat size={13} weight={mode === 'loop' ? 'fill' : 'regular'} />
          <span>
            <strong>Visualizador en loop</strong>
            <em>Ventana centrada (vídeos lentos/abstractos)</em>
          </span>
        </button>
      </div>

      <CanvasAdvancedSettings bind:mode bind:settings bind:open={showAdvanced} disabled={submitting} />

      <div class="hk-step-actions">
        <button
          type="button"
          class="hk-btn-primary"
          onclick={() => submit(false)}
          disabled={!canGenerate || submitting}
        >
          {#if submitting}
            <ArrowsClockwise size={13} weight="bold" class="hk-cangen-spin" />
            Encolando…
          {:else}
            <YoutubeLogo size={13} weight="fill" /> Generar canvas
          {/if}
        </button>
      </div>
    </div>
  </div>

  <!-- Paso 3: cola de generación (store canvasJobs) ──────────────────── -->
  {#if hasAnyJob}
    <div class="hk-step">
      <span class="hk-step-tag">3</span>
      <div class="hk-step-body">
        <span class="hk-block-label">
          Cola de canvas
          {#if canvasJobs.hasActive}
            <ArrowsClockwise size={10} weight="bold" class="hk-cangen-spin" />
          {/if}
        </span>

        <ul class="hk-queue" aria-live="polite">
          {#each grouped.running as j (j.id)}
            <li class="hk-qrow running">
              <div class="hk-qmain">
                <span class="hk-qtitle">{j.songTitle}</span>
                <span class="hk-qsub">{j.songArtist} · {jobSummary(j)}</span>
                <div class="hk-phase-track" aria-hidden="true">
                  {#each PHASES as p (p)}
                    <span
                      class="hk-phase-dot"
                      class:done={phaseIndex(j.phase) > PHASES.indexOf(p)}
                      class:active={j.phase === p}
                      title={PHASE_LABEL[p]}
                    ></span>
                  {/each}
                </div>
                {#if j.phaseDetail}
                  <span class="hk-qdetail"><code>{j.phaseDetail}</code></span>
                {/if}
              </div>
              <span class="hk-qstate running">
                <ArrowsClockwise size={12} weight="bold" class="hk-cangen-spin" />
                {j.phase ? PHASE_LABEL[j.phase] : 'Procesando'}
              </span>
            </li>
          {/each}

          {#each grouped.queued as j, i (j.id)}
            <li class="hk-qrow">
              <div class="hk-qmain">
                <span class="hk-qtitle">{j.songTitle}</span>
                <span class="hk-qsub">{j.songArtist} · {jobSummary(j)}</span>
              </div>
              <span class="hk-qstate queued">
                <Clock size={12} weight="bold" />
                En cola · nº {i + 1}
              </span>
            </li>
          {/each}

          {#each grouped.finished as j (j.id)}
            <li class="hk-qrow finished" class:failed={j.status === 'failed'}>
              <div class="hk-qmain">
                <span class="hk-qtitle">{j.songTitle}</span>
                <span class="hk-qsub">
                  {#if j.status === 'failed'}
                    {j.error ?? 'sin detalle'}
                    {#if j.mode === 'random'} · si los fragmentos se rechazan, prueba el modo loop{/if}
                  {:else}
                    {j.songArtist} · {jobSummary(j)}
                  {/if}
                </span>
              </div>
              {#if j.status === 'done'}
                <span class="hk-qstate done"><Check size={12} weight="bold" /> Generado</span>
              {:else if j.status === 'failed'}
                <span class="hk-qstate failed"><Warning size={12} weight="fill" /> Falló</span>
              {:else}
                <span class="hk-qstate">Cancelado</span>
              {/if}
            </li>
          {/each}
        </ul>

        {#if canvasJobs.error}
          <span class="hk-step-hint warning">
            <Warning size={11} weight="fill" /> No se pudo actualizar la cola: {canvasJobs.error}
          </span>
        {/if}
      </div>
    </div>
  {/if}
</AdminPanel>

<!-- Modal de confirmación cuando ya hay canvas (overlay flotante) ──────── -->
{#if pendingForceCanvas}
    <div
      class="hk-modal-backdrop"
      onclick={cancelOverwrite}
      onkeydown={(e) => e.key === 'Escape' && cancelOverwrite()}
      role="button"
      tabindex="-1"
    >
      <div
        class="hk-modal"
        onclick={(e) => e.stopPropagation()}
        onkeydown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        tabindex="-1"
      >
        <header class="hk-modal-head">
          <h3>
            {#if pendingForceCanvas.source === 'spotify'}
              Reemplazar canvas oficial de Spotify
            {:else}
              Regenerar canvas existente
            {/if}
          </h3>
          <p>
            {#if pendingForceCanvas.source === 'spotify'}
              Esta canción ya tiene un canvas oficial de Spotify. Si lo
              reemplazas, perderás el original y el nuevo será generado.
            {:else}
              Esta canción ya tiene un canvas generado anteriormente. Si
              continúas, lo sobrescribiremos.
            {/if}
          </p>
        </header>

        {#if existingCanvasVideoUrl(pendingForceCanvas)}
          <div class="hk-preview-wrap centered">
            <video
              class="hk-preview-video"
              src={existingCanvasVideoUrl(pendingForceCanvas) ?? ''}
              autoplay
              loop
              muted
              playsinline
              controls={false}
            ></video>
          </div>
        {/if}

        <div class="hk-modal-actions">
          <button type="button" class="hk-btn-ghost" onclick={cancelOverwrite}>
            Cancelar
          </button>
          <button type="button" class="hk-btn-danger" onclick={confirmOverwrite}>
            Reemplazar
          </button>
        </div>
      </div>
    </div>
  {/if}

<style>
  /* Operación dentro de AdminPanel (chasis claro); el componente está acoplado
     a la página Contenido por diseño — no se reutiliza fuera. */

  /* Steps */
  .hk-step {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 14px;
    transition: opacity 200ms var(--hk-spring-soft);
  }
  .hk-step.disabled { opacity: 0.42; pointer-events: none; }
  .hk-step-tag {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    background: var(--bg-surface-elevated);
    color: var(--text-secondary);
    font-family: 'Söhne Mono', var(--font-mono);
    font-size: 12px;
    font-weight: 600;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    margin-top: 4px;
  }
  .hk-step-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .hk-block-label {
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-tertiary);
  }

  /* Inputs */
  .hk-input {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 11px 14px;
    background: var(--bg-canvas);
    border: 1px solid color-mix(in srgb, var(--border-subtle) 80%, transparent);
    border-radius: 12px;
    color: var(--text-secondary);
    transition:
      border-color 200ms var(--hk-spring-soft),
      background 200ms var(--hk-spring-soft);
  }
  .hk-input:focus-within { border-color: var(--accent); background: var(--bg-surface); }
  .hk-input.hk-input-error { border-color: oklch(0.65 0.2 25); }
  .hk-input input {
    flex: 1;
    background: transparent;
    border: 0;
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
    outline: none;
    -webkit-appearance: none;
    appearance: none;
  }
  .hk-input input:disabled { color: var(--text-tertiary); cursor: not-allowed; }
  .hk-input input::placeholder { color: var(--text-tertiary); }
  .hk-input-clear {
    width: 18px;
    height: 18px;
    border: 0;
    border-radius: 999px;
    background: var(--hk-handle-bg);
    color: var(--text-secondary);
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .hk-input-clear:hover { color: var(--text-primary); }

  .hk-step-hint {
    font-size: 11px;
    color: var(--text-tertiary);
    padding-left: 4px;
  }
  .hk-step-hint code {
    font-family: 'Söhne Mono', var(--font-mono);
    font-size: 11px;
    padding: 1px 6px;
    background: var(--bg-surface);
    border-radius: 4px;
    color: var(--text-secondary);
  }
  .hk-step-hint.warning {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: oklch(0.78 0.15 75);
  }
  .hk-step-empty {
    margin: 0;
    padding: 12px 14px;
    font-size: var(--text-sm);
    color: var(--text-tertiary);
    background: var(--bg-surface);
    border-radius: 10px;
  }
  .hk-step-empty strong { color: var(--text-secondary); font-weight: 600; }

  /* Search list */
  .hk-search-list {
    list-style: none;
    margin: 0;
    padding: 4px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 320px;
    overflow-y: auto;
    background: var(--bg-surface);
    border-radius: 12px;
  }
  .hk-search-row {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 6px 8px;
    background: transparent;
    border: 0;
    border-radius: 8px;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 140ms var(--hk-spring-soft);
  }
  .hk-search-row:hover { background: var(--bg-surface-hover); }
  .hk-search-row:focus-visible {
    outline: none;
    background: var(--bg-surface-hover);
    box-shadow: var(--focus-ring);
  }
  .hk-row-cover {
    width: 36px;
    height: 36px;
    border-radius: 7px;
    overflow: hidden;
    background: var(--bg-canvas);
    display: grid;
    place-items: center;
    color: var(--text-tertiary);
    flex-shrink: 0;
  }
  .hk-row-cover.lg { width: 56px; height: 56px; border-radius: 10px; }
  .hk-row-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .hk-row-meta { display: flex; flex-direction: column; min-width: 0; }
  .hk-row-title {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    letter-spacing: -0.005em;
  }
  .hk-row-sub {
    margin-top: 2px;
    font-size: 11px;
    color: var(--text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Selected song */
  .hk-selected {
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    padding: 12px 14px;
    background: color-mix(in srgb, var(--accent) 10%, var(--hk-tile-bg));
    border-radius: 12px;
  }
  .hk-selected-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .hk-selected-title {
    font-size: var(--text-base);
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    letter-spacing: -0.005em;
  }
  .hk-selected-sub {
    font-size: var(--text-xs);
    color: var(--text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hk-existing {
    margin-top: 6px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    background: color-mix(in srgb, oklch(0.72 0.18 145) 18%, transparent);
    border-radius: 999px;
    font-size: 10px;
    font-weight: 500;
    color: oklch(0.72 0.18 145);
    width: fit-content;
  }

  /* Mode chips */
  .hk-mode-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .hk-mode-chip {
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr);
    gap: 10px;
    align-items: start;
    text-align: left;
    padding: 12px 14px;
    background: var(--bg-canvas);
    border: 1px solid color-mix(in srgb, var(--border-subtle) 80%, transparent);
    border-radius: 12px;
    color: var(--text-secondary);
    font: inherit;
    cursor: pointer;
    transition:
      border-color 200ms var(--hk-spring-soft),
      background 200ms var(--hk-spring-soft),
      color 200ms var(--hk-spring-soft);
  }
  .hk-mode-chip > :global(svg) { margin-top: 3px; }
  .hk-mode-chip span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .hk-mode-chip strong {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }
  .hk-mode-chip em {
    font-style: normal;
    font-size: 11px;
    color: var(--text-tertiary);
    line-height: 1.4;
  }
  .hk-mode-chip:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent) 40%, var(--border-subtle));
  }
  .hk-mode-chip.active {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 8%, var(--bg-canvas));
    color: var(--accent);
  }
  .hk-mode-chip.active strong { color: var(--accent); }
  .hk-mode-chip:disabled { opacity: 0.45; cursor: not-allowed; }

  /* Step actions */
  .hk-step-actions { display: flex; gap: 6px; flex-wrap: wrap; }

  /* Cola de canvas */
  .hk-queue {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .hk-qrow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: 12px;
    padding: 10px 12px;
    background: var(--hk-tile-bg);
    border-radius: 10px;
    border: 1px solid transparent;
  }
  .hk-qrow.running {
    border-color: color-mix(in srgb, var(--accent) 45%, transparent);
    background: color-mix(in srgb, var(--accent) 8%, var(--hk-tile-bg));
  }
  .hk-qrow.finished { opacity: 0.8; }
  .hk-qmain { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .hk-qtitle {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hk-qsub {
    font-size: 11px;
    color: var(--text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hk-qrow.failed .hk-qsub { white-space: normal; }
  .hk-qdetail code {
    font-family: 'Söhne Mono', var(--font-mono);
    font-size: 11px;
    color: var(--text-secondary);
  }
  .hk-qstate {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 500;
    color: var(--text-tertiary);
    white-space: nowrap;
  }
  .hk-qstate.running { color: var(--accent); }
  .hk-qstate.done { color: oklch(0.72 0.18 145); }
  .hk-qstate.failed { color: oklch(0.68 0.2 25); }
  .hk-phase-track {
    display: flex;
    gap: 4px;
    margin-top: 4px;
  }
  .hk-phase-dot {
    flex: 1;
    height: 4px;
    background: var(--bg-surface);
    border-radius: 999px;
    transition: background 240ms var(--hk-spring-soft);
  }
  .hk-phase-dot.done { background: var(--accent); }
  .hk-phase-dot.active {
    background: color-mix(in srgb, var(--accent) 60%, transparent);
    animation: hk-pulse 1.4s ease-in-out infinite;
  }
  @keyframes hk-pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 1; }
  }

  /* Preview .mp4 */
  .hk-preview-wrap {
    position: relative;
    width: 200px;
    aspect-ratio: 9 / 16;
    border-radius: 14px;
    overflow: hidden;
    background: var(--bg-canvas);
  }
  .hk-preview-wrap.centered { margin: 0 auto; }
  .hk-preview-wrap.sm {
    width: 110px;
    border-radius: 10px;
    flex-shrink: 0;
  }

  /* Preview inline del canvas ya vinculado (Spotify o generado). Visible
     dentro del paso 1 cuando la canción seleccionada YA tiene canvas. */
  .hk-existing-preview {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 14px;
    background: var(--hk-tile-bg);
    border-radius: 12px;
    margin-top: 4px;
  }
  .hk-existing-preview-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .hk-existing-preview-sub {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.4;
  }
  .hk-existing-preview-hint {
    font-size: 11px;
    color: var(--text-tertiary);
    line-height: 1.4;
  }
  .hk-preview-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  /* Modal */
  .hk-modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.55);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    display: grid;
    place-items: center;
    z-index: 1000;
    padding: 20px;
    border: 0;
    cursor: default;
  }
  .hk-modal {
    width: min(100%, 420px);
    background: var(--hk-card-bg);
    backdrop-filter: var(--hk-card-blur);
    -webkit-backdrop-filter: var(--hk-card-blur);
    border-radius: var(--hk-card-radius);
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.45);
  }
  .hk-modal-head h3 {
    margin: 0 0 6px;
    font-size: var(--text-base);
    font-weight: 700;
    color: var(--text-primary);
    letter-spacing: -0.005em;
  }
  .hk-modal-head p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.5;
  }
  .hk-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  /* Buttons */
  .hk-btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 18px;
    background: var(--accent);
    border: 0;
    border-radius: 999px;
    color: #fff;
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 700;
    cursor: pointer;
    transition:
      transform 200ms var(--hk-spring),
      filter 200ms var(--hk-spring-soft);
  }
  .hk-btn-primary:hover:not(:disabled) { filter: brightness(1.08); }
  .hk-btn-primary:active:not(:disabled) { transform: scale(0.97); }
  .hk-btn-primary:disabled { opacity: 0.42; cursor: not-allowed; }
  .hk-btn-primary:focus-visible { outline: none; box-shadow: var(--focus-ring); }

  .hk-btn-ghost {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 14px;
    background: transparent;
    border: 0;
    border-radius: 999px;
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 500;
    cursor: pointer;
    transition: color 160ms var(--hk-spring-soft);
  }
  .hk-btn-ghost:hover:not(:disabled) { color: var(--text-primary); }
  .hk-btn-ghost:disabled { opacity: 0.4; cursor: not-allowed; }

  .hk-btn-danger {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 18px;
    background: oklch(0.62 0.22 25);
    border: 0;
    border-radius: 999px;
    color: #fff;
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 700;
    cursor: pointer;
    transition:
      transform 200ms var(--hk-spring),
      filter 200ms var(--hk-spring-soft);
  }
  .hk-btn-danger:hover:not(:disabled) { filter: brightness(1.08); }
  .hk-btn-danger:active:not(:disabled) { transform: scale(0.97); }

  :global(.hk-cangen-spin) { animation: hk-spin 1s linear infinite; }
  @keyframes hk-spin { to { transform: rotate(360deg); } }

  @media (max-width: 640px) {
    .hk-mode-row { grid-template-columns: 1fr; }
    .hk-selected { grid-template-columns: 56px minmax(0, 1fr); }
    .hk-selected > .hk-btn-ghost {
      grid-column: 1 / -1;
      justify-self: end;
    }
  }
</style>

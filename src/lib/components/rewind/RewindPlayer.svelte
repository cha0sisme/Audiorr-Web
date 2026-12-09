<script lang="ts">
  /**
   * Shell de "stories" de Audiorr Rewind. Mirrors RewindPlayer.kt:
   * progreso segmentado, auto-avance por `dwellMs` (0 = espera tap), tap
   * izquierda (33%) = anterior / resto = siguiente, mantener = pausa, arrastrar
   * hacia abajo = cerrar. Pasado el último slide, cierra.
   *
   * Extras web: teclado (←/→, Espacio = pausa, Esc = cerrar), flechas fuera
   * del marco en escritorio, pausa con la pestaña oculta. El shell NO conoce
   * las plantillas más allá del dispatch por `type` (catálogo cerrado).
   */
  import { fade } from 'svelte/transition';
  import { CaretLeft, CaretRight, X } from 'phosphor-svelte';
  import { toasts } from '$stores/toasts.svelte';
  import type { RewindManifest, RewindSlide } from '$types/rewind';
  import { formatThousands, prefersReducedMotion, themeStyle } from './rewind';
  import './rewind.css';
  import IntroSlide from './slides/IntroSlide.svelte';
  import BigNumberSlide from './slides/BigNumberSlide.svelte';
  import TopArtistSlide from './slides/TopArtistSlide.svelte';
  import RankedListSlide from './slides/RankedListSlide.svelte';
  import TopTrackSlide from './slides/TopTrackSlide.svelte';
  import TopGenresSlide from './slides/TopGenresSlide.svelte';
  import PersonalitySlide from './slides/PersonalitySlide.svelte';
  import EvolutionSlide from './slides/EvolutionSlide.svelte';
  import SummaryCardSlide from './slides/SummaryCardSlide.svelte';
  import OutroSlide from './slides/OutroSlide.svelte';

  type Props = { manifest: RewindManifest; onClose: () => void };
  let { manifest, onClose }: Props = $props();

  const slides = $derived(manifest.slides);
  let index = $state(0);
  let progress = $state(0);
  /** Mantener pulsado. */
  let held = $state(false);
  /** Espacio / botón de pausa. */
  let manualPause = $state(false);
  let tabHidden = $state(false);
  const paused = $derived(held || manualPause || tabHidden);

  const slide = $derived<RewindSlide | undefined>(slides[index]);

  function go(to: number) {
    if (to < 0) return; // en el primero, retroceder no hace nada (= Android)
    if (to >= slides.length) {
      onClose();
      return;
    }
    index = to;
  }

  // ── Auto-avance por frames; congela mientras está en pausa ──────────────
  $effect(() => {
    const i = index;
    const dwell = slides[i]?.dwellMs ?? 0;
    progress = 0;
    if (dwell <= 0) return;
    let elapsed = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      if (!paused) elapsed += now - last;
      last = now;
      progress = Math.min(1, elapsed / dwell);
      if (elapsed >= dwell) {
        go(i + 1);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  // ── Gestos: tap / mantener / arrastrar abajo ────────────────────────────
  const HOLD_MS = 220;
  let frameEl: HTMLDivElement | undefined = $state();
  let gesture: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null =
    null;
  let dragY = $state(0);

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    if ((e.target as Element).closest('button, a')) return;
    const timer = setTimeout(() => (held = true), HOLD_MS);
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, timer };
    frameEl?.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.id) return;
    const dy = e.clientY - gesture.y;
    dragY = Math.max(0, dy);
    if (Math.abs(dy) > 8 || Math.abs(e.clientX - gesture.x) > 8) clearTimeout(gesture.timer);
  }

  function endGesture(e: PointerEvent, cancelled: boolean) {
    if (!gesture || e.pointerId !== gesture.id) return;
    clearTimeout(gesture.timer);
    const wasHold = held;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    gesture = null;
    held = false;
    const closeThreshold = (frameEl?.clientHeight ?? 800) * 0.18;
    if (!cancelled && dragY > closeThreshold) {
      onClose();
      return;
    }
    dragY = 0;
    if (cancelled || wasHold || Math.hypot(dx, dy) > 10 || !frameEl) return;
    const rect = frameEl.getBoundingClientRect();
    go(e.clientX - rect.left < rect.width * 0.33 ? index - 1 : index + 1);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case 'Escape':
        onClose();
        break;
      case 'ArrowRight':
        go(index + 1);
        break;
      case 'ArrowLeft':
        go(index - 1);
        break;
      case ' ':
        if ((e.target as Element | null)?.closest?.('button')) return;
        manualPause = !manualPause;
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  $effect(() => {
    const onVis = () => (tabHidden = document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  });

  // El overlay vive dentro del <main> scrollable del shell: sin esto la
  // rueda del ratón desplazaría el Home que hay debajo.
  let stageEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    const el = stageEl;
    if (!el) return;
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    el.focus();
    return () => el.removeEventListener('wheel', stop);
  });

  // ── Compartir (solo texto hasta que exista el export 9:16) ──────────────
  // Web Share y el portapapeles exigen contexto seguro: por HTTP en la LAN
  // no existen → sin CTA en vez de un botón que no hace nada.
  const canShare =
    typeof navigator !== 'undefined' &&
    (typeof navigator.share === 'function' ||
      (typeof window !== 'undefined' && window.isSecureContext && !!navigator.clipboard));

  function shareText(): string {
    const summary = slides.find((s) => s.type === 'summaryCard');
    const y = manifest.year;
    const parts: string[] = [];
    if (summary?.type === 'summaryCard') {
      const d = summary.data;
      if (d.topArtistName) parts.push(`Artista n.º 1: ${d.topArtistName}`);
      if (d.topTrackTitle) parts.push(`Canción n.º 1: ${d.topTrackTitle}`);
      if (d.totalMinutes) parts.push(`${formatThousands(d.totalMinutes)} minutos de música`);
    }
    const body = parts.length > 0 ? ` — ${parts.join(' · ')}.` : '.';
    return `Mi Audiorr Rewind ${y}${body} Tu año, mezclado. #AudiorrRewind${y}`;
  }

  async function share() {
    manualPause = true;
    const text = shareText();
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `Audiorr Rewind ${manifest.year}`, text });
      } else {
        await navigator.clipboard.writeText(text);
        toasts.success('Copiado', 'Pégalo donde quieras compartir tu Rewind');
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        toasts.error('No se pudo compartir', 'Inténtalo de nuevo');
      }
    }
  }

  function replay() {
    manualPause = false;
    index = 0;
  }

  const enterMs = prefersReducedMotion() ? 0 : 220;
</script>

<div
  class="stage"
  bind:this={stageEl}
  role="dialog"
  aria-modal="true"
  aria-label="Audiorr Rewind {manifest.year}"
  tabindex="-1"
  style={themeStyle(manifest.theme.colors)}
  onkeydown={onKeyDown}
>
  {#if index > 0}
    <button type="button" class="side prev" aria-label="Anterior" onclick={() => go(index - 1)}>
      <CaretLeft weight="bold" />
    </button>
  {/if}

  <div
    class="rw-frame frame"
    class:dragging={dragY > 0}
    role="presentation"
    bind:this={frameEl}
    style:translate="0 {dragY}px"
    style:opacity={1 - Math.min(dragY / 600, 0.5)}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={(e) => endGesture(e, false)}
    onpointercancel={(e) => endGesture(e, true)}
  >
    {#if slide}
      {#key index}
        <div class="slide-host" in:fade={{ duration: enterMs }}>
          {#if slide.type === 'intro'}
            <IntroSlide {slide} />
          {:else if slide.type === 'bigNumber'}
            <BigNumberSlide {slide} year={manifest.year} />
          {:else if slide.type === 'topArtist'}
            <TopArtistSlide {slide} />
          {:else if slide.type === 'rankedList'}
            <RankedListSlide {slide} />
          {:else if slide.type === 'topTrack'}
            <TopTrackSlide {slide} />
          {:else if slide.type === 'topGenres'}
            <TopGenresSlide {slide} />
          {:else if slide.type === 'personality'}
            <PersonalitySlide {slide} />
          {:else if slide.type === 'evolution'}
            <EvolutionSlide {slide} />
          {:else if slide.type === 'summaryCard'}
            <SummaryCardSlide {slide} onShare={canShare ? share : undefined} />
          {:else if slide.type === 'outro'}
            <OutroSlide {slide} onShare={canShare ? share : undefined} onReplay={replay} />
          {/if}
          {#if manifest.theme.grainOpacity > 0}
            <div class="rw-grain" style:opacity={manifest.theme.grainOpacity}></div>
          {/if}
        </div>
      {/key}
    {/if}

    <!-- Chrome superior: progreso segmentado + cerrar. -->
    <div class="chrome">
      <div class="segments" aria-hidden="true">
        {#each slides as _, i (i)}
          <span class="segment">
            <span
              class="segment-fill"
              style:transform="scaleX({i < index ? 1 : i === index ? progress : 0})"
            ></span>
          </span>
        {/each}
      </div>
      <button type="button" class="close" aria-label="Cerrar" onclick={onClose}>
        <X weight="bold" />
      </button>
    </div>
  </div>

  {#if index < slides.length - 1}
    <button type="button" class="side next" aria-label="Siguiente" onclick={() => go(index + 1)}>
      <CaretRight weight="bold" />
    </button>
  {/if}
</div>

<style>
  /* Entre el MiniPlayer (z-sticky) y los toasts (z-toast): tapa el shell
     pero deja ver el feedback de "Copiado". */
  .stage {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    background:
      radial-gradient(60% 50% at 50% 40%, color-mix(in srgb, var(--rw-accent) 10%, transparent), transparent),
      var(--rw-backdrop);
    outline: none;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .frame {
    grid-column: 2;
    position: relative;
    height: 100dvh;
    width: min(100vw, calc(100dvh * 9 / 16));
    container-type: size;
    overflow: hidden;
    background: var(--rw-bg-base);
    cursor: pointer;
    transition:
      translate 280ms var(--ease-ios-default),
      opacity 280ms var(--ease-ios-default);
  }
  .frame.dragging {
    transition: none;
  }
  /* Pantallas más anchas que un móvil: marco flotante con aire y esquinas. */
  @media (min-aspect-ratio: 10 / 16) {
    .frame {
      height: calc(100dvh - 2 * var(--space-6));
      width: min(100vw, calc((100dvh - 2 * var(--space-6)) * 9 / 16));
      border-radius: var(--radius-xl);
      box-shadow: 0 var(--space-6) var(--space-12) calc(-1 * var(--space-4)) var(--shadow-color-2xl);
    }
  }
  .slide-host {
    position: absolute;
    inset: 0;
  }

  .chrome {
    position: absolute;
    z-index: 6;
    top: 0;
    left: 0;
    right: 0;
    padding: calc(12 * var(--u)) calc(16 * var(--u)) 0;
    pointer-events: none;
  }
  .segments {
    display: flex;
    gap: calc(4 * var(--u));
  }
  .segment {
    flex: 1;
    height: calc(3 * var(--u));
    min-height: 2px;
    border-radius: 99px;
    overflow: hidden;
    background: color-mix(in srgb, var(--rw-on-bg) 28%, transparent);
  }
  .segment-fill {
    display: block;
    height: 100%;
    background: var(--rw-on-bg);
    transform-origin: left center;
  }
  .close {
    pointer-events: auto;
    display: grid;
    place-items: center;
    margin: calc(4 * var(--u)) calc(-8 * var(--u)) 0 auto;
    width: calc(40 * var(--u));
    height: calc(40 * var(--u));
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--rw-on-bg);
    font-size: calc(20 * var(--u));
    cursor: pointer;
  }
  .close:hover {
    background: color-mix(in srgb, var(--rw-on-bg) 10%, transparent);
  }

  /* Flechas fuera del marco: solo cuando hay sitio (escritorio). */
  .side {
    display: none;
    place-items: center;
    width: var(--space-12);
    height: var(--space-12);
    border: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--rw-on-bg) 10%, transparent);
    color: var(--rw-on-bg);
    font-size: var(--text-xl);
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-ios-default);
  }
  .side:hover {
    background: color-mix(in srgb, var(--rw-on-bg) 18%, transparent);
  }
  .side.prev {
    grid-column: 1;
    justify-self: end;
    margin-right: var(--space-6);
  }
  .side.next {
    grid-column: 3;
    justify-self: start;
    margin-left: var(--space-6);
  }
  @media (min-aspect-ratio: 12 / 16) and (hover: hover) {
    .side {
      display: grid;
    }
  }
</style>

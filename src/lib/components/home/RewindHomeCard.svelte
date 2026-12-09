<script lang="ts">
  /**
   * Acceso al Rewind desde el Home (solo en diciembre, cuando el backend lo
   * sirve). Equivalente web del chip Rewind de la barra de presencia de
   * Android (StoriesBar.kt); en web, tarjeta bajo el saludo.
   *
   * Habla el idioma visual del Rewind (paleta del manifiesto, mesh de
   * acentos, año fantasma recortado) pero con la tipografía de la app: las
   * fuentes del Rewind solo se descargan al abrirlo. Sin spoilers: no enseña
   * ningún dato del resumen. Copy idéntico entre plataformas.
   */
  import { ArrowRight } from 'phosphor-svelte';
  import RewindMark from '$components/rewind/RewindMark.svelte';
  import { themeStyle } from '$components/rewind/rewind';
  import type { RewindManifest } from '$types/rewind';

  let { manifest }: { manifest: RewindManifest } = $props();
</script>

<a class="card" href="/rewind" style={themeStyle(manifest.theme.colors)}>
  <span class="mesh" aria-hidden="true"></span>
  <span class="ghost" aria-hidden="true">{manifest.year}</span>

  <span class="content">
    <span class="kicker">
      <span class="mark"><RewindMark /></span>
      REWIND {manifest.year}
    </span>
    <span class="title">Tu año, mezclado.</span>
    <span class="subtitle">Ya está aquí. Así sonó tu {manifest.year}.</span>
    <span class="cta">Ver mi Rewind <ArrowRight weight="bold" /></span>
  </span>
</a>

<style>
  .card {
    position: relative;
    isolation: isolate;
    display: block;
    overflow: hidden;
    margin: 0 var(--space-6);
    padding: var(--space-6);
    border-radius: var(--radius-xl);
    background: var(--rw-bg-base);
    color: var(--rw-on-bg);
    text-decoration: none;
    transition: transform var(--duration-normal) var(--ease-ios-default);
  }
  .card:hover {
    transform: translateY(-2px);
  }
  .card:active {
    transform: scale(0.99);
  }

  /* Mesh de los 3 acentos (el fondo de la summaryCard), respirando. */
  .mesh {
    position: absolute;
    inset: -20%;
    z-index: -1;
    background:
      radial-gradient(32% 60% at 18% 30%, color-mix(in srgb, var(--rw-accent) 55%, transparent), transparent 70%),
      radial-gradient(30% 55% at 72% 24%, color-mix(in srgb, var(--rw-accent3) 38%, transparent), transparent 70%),
      radial-gradient(36% 60% at 58% 92%, color-mix(in srgb, var(--rw-accent2) 34%, transparent), transparent 70%);
    animation: breathe 11s ease-in-out infinite alternate;
  }
  @keyframes breathe {
    to { transform: scale(1.09) translateX(2%); }
  }

  /* Año fantasma anclado a la derecha y recortado — eco del slide de minutos. */
  .ghost {
    position: absolute;
    z-index: -1;
    right: calc(-1 * var(--space-2));
    bottom: -0.22em;
    font-size: clamp(7rem, 18vw, 12rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.05em;
    color: color-mix(in srgb, var(--rw-on-bg) 9%, transparent);
    white-space: nowrap;
    pointer-events: none;
  }

  .content {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    max-width: 34rem;
  }
  .kicker {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-xs);
    font-weight: 700;
    letter-spacing: 0.08em;
  }
  .mark {
    font-size: 1.4em;
    line-height: 0;
    color: var(--rw-accent3);
  }
  .title {
    margin-top: var(--space-2);
    font-size: var(--text-3xl);
    font-weight: 800;
    letter-spacing: var(--tracking-display-lg);
    line-height: 1.05;
  }
  .subtitle {
    font-size: var(--text-base);
    color: var(--rw-on-bg-muted);
  }
  .cta {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-4);
    padding: var(--space-2) var(--space-4);
    border-radius: 999px;
    background: var(--rw-accent);
    color: var(--rw-bg-base);
    font-size: var(--text-sm);
    font-weight: 700;
  }

  @media (max-width: 640px) {
    .card {
      margin: 0 var(--space-4);
      padding: var(--space-5);
    }
    .title {
      font-size: var(--text-2xl);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mesh { animation: none; }
    .card:hover { transform: none; }
  }
</style>

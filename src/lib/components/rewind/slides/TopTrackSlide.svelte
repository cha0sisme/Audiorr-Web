<script lang="ts">
  /**
   * Clímax 2 — canción nº1. Mirrors TopTrackSlide (RewindSlidesC.kt): fondo
   * Ken Burns + card centrada con shimmer + cifra. El fondo es la PORTADA
   * real desenfocada (el diseño pide Ken Burns sobre la portada; Android aún
   * pinta un gradiente violeta, que aquí queda como fallback).
   */
  import RewindArt from '../RewindArt.svelte';
  import RollingNumber from '../RollingNumber.svelte';
  import { accentVar, copyOf, imageUrl, initialOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'topTrack'> } = $props();

  const accent = $derived(accentVar(slide.accentRole));
  const cover = $derived(imageUrl(slide.data.image, 600));
  // El copy puede traer "{n}" para intercalar el number-roll (contrato); el
  // backend actual manda la frase ya con la cifra → se pinta tal cual.
  const stat = $derived(copyOf(slide.copy, 'stat').split('{n}'));
</script>

<div class="rw-slide">
  <div class="kb" data-rw-anim>
    {#if cover}
      <img src={cover} alt="" class="kb-img" />
    {/if}
  </div>
  <div class="rw-layer veil"></div>
  <div class="rw-layer scrim-bottom"></div>

  <div class="rw-column center">
    <span class="rw-label" style:color={accent}>{copyOf(slide.copy, 'kicker')}</span>
    <div class="card">
      <span class="cover">
        <RewindArt
          src={cover}
          initial={initialOf(slide.data.title)}
          from="var(--rw-accent4)"
          to="color-mix(in srgb, var(--rw-accent4) 40%, var(--rw-bg-base))"
          priority
        />
      </span>
      <span class="meta">
        <span class="rw-subtitle rw-ellipsis">{slide.data.title}</span>
        <span class="rw-body rw-ellipsis">{slide.data.artist}</span>
      </span>
      <span class="shimmer" data-rw-anim></span>
    </div>
    <p class="rw-body-lg stat">
      {stat[0]}{#if stat.length > 1}<span style:color={accent}><RollingNumber value={slide.data.plays} /></span>{stat[1]}{/if}
    </p>
  </div>
</div>

<style>
  .kb {
    position: absolute;
    inset: 0;
    background: radial-gradient(
      85% 65% at 50% 28%,
      color-mix(in srgb, var(--rw-accent4) 55%, var(--rw-bg-base)),
      color-mix(in srgb, var(--rw-accent4) 12%, var(--rw-bg-base)) 80%
    );
    animation: kenburns 11s ease-in-out infinite alternate;
  }
  .kb-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: blur(calc(28 * var(--u))) saturate(1.2);
    transform: scale(1.2);
    opacity: 0.85;
  }
  @keyframes kenburns {
    to { transform: scale(1.16); }
  }
  .veil {
    background: color-mix(in srgb, var(--rw-bg-base) 42%, transparent);
  }
  .scrim-bottom {
    background: linear-gradient(180deg, transparent 55%, var(--rw-bg-base));
  }
  .card {
    position: relative;
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    margin-top: calc(14 * var(--u));
    padding: calc(16 * var(--u));
    border-radius: calc(18 * var(--u));
    background: color-mix(in srgb, var(--rw-bg-elevated) 82%, transparent);
    overflow: hidden;
    animation: card-in 640ms var(--ease-ios-default) both 120ms;
  }
  @keyframes card-in {
    from { opacity: 0; transform: translateY(calc(14 * var(--u))) scale(0.97); }
  }
  .cover {
    flex: none;
    width: calc(64 * var(--u));
    height: calc(64 * var(--u));
    border-radius: calc(12 * var(--u));
    overflow: hidden;
    font-size: calc(64 * var(--u));
  }
  .meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .shimmer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      110deg,
      transparent 40%,
      color-mix(in srgb, var(--rw-on-bg) 16%, transparent) 50%,
      transparent 60%
    );
    background-size: 250% 100%;
    animation: shimmer 3.5s linear infinite 0.7s;
  }
  @keyframes shimmer {
    from { background-position: 160% 0; }
    to { background-position: -60% 0; }
  }
  .stat {
    margin: calc(14 * var(--u)) 0 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .kb, .card, .shimmer { animation: none; }
  }
</style>

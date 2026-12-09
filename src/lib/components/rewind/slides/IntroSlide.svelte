<script lang="ts">
  /** Portada del Rewind. Mirrors IntroSlide (RewindSlidesA.kt). */
  import { CaretDown } from 'phosphor-svelte';
  import LottieBackground from '../LottieBackground.svelte';
  import RewindMark from '../RewindMark.svelte';
  import { accentVar, copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'intro'> } = $props();

  const title = $derived(copyOf(slide.copy, 'title'));
  // El nombre del usuario va en acento dentro del título (última aparición).
  const parts = $derived.by(() => {
    const name = slide.data.userName;
    const idx = name ? title.lastIndexOf(name) : -1;
    return idx >= 0
      ? { before: title.slice(0, idx), name, after: title.slice(idx + name.length) }
      : { before: title, name: '', after: '' };
  });
</script>

<div class="rw-slide">
  <div class="rw-pattern rw-dots" style:--tint="color-mix(in srgb, var(--rw-accent3) 14%, transparent)"></div>
  <LottieBackground name="intro-blobs" />

  <div class="brand rw-row">
    <span class="mark"><RewindMark /></span>
    <span class="rw-label">audiorr</span>
  </div>

  <div class="rw-column bottom">
    <span class="rw-label rw-muted">{copyOf(slide.copy, 'kicker')}</span>
    <h1 class="rw-title title">
      {parts.before}<span style:color={accentVar(slide.accentRole)}>{parts.name}</span>{parts.after}
    </h1>
    <div class="hint rw-row rw-body-lg rw-muted">
      <span>{copyOf(slide.copy, 'hint')}</span>
      <span class="caret"><CaretDown weight="bold" /></span>
    </div>
  </div>
</div>

<style>
  .brand {
    position: absolute;
    z-index: 4;
    top: calc(58 * var(--u));
    left: calc(28 * var(--u));
    gap: calc(7 * var(--u));
  }
  .mark {
    font-size: calc(22 * var(--u));
    color: var(--rw-accent3);
    line-height: 0;
  }
  .title {
    margin-top: calc(12 * var(--u));
  }
  .hint {
    margin-top: calc(18 * var(--u));
  }
  .caret {
    display: inline-flex;
    font-size: calc(18 * var(--u));
    animation: nudge 1.6s var(--ease-ios-default) infinite;
  }
  @keyframes nudge {
    50% { transform: translateY(calc(3 * var(--u))); }
  }
  @media (prefers-reduced-motion: reduce) {
    .caret { animation: none; }
  }
</style>

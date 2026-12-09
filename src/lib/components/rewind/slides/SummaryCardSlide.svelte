<script lang="ts">
  /**
   * Tarjeta resumen (la compartible). Mirrors SummaryCardSlide
   * (RewindSlidesC.kt): mesh Lottie compartido + 2 stat boxes + strip de
   * cifras con number-roll + firma y CTA.
   */
  import { Share } from 'phosphor-svelte';
  import LottieBackground from '../LottieBackground.svelte';
  import RewindMark from '../RewindMark.svelte';
  import RollingNumber from '../RollingNumber.svelte';
  import { copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  type Props = { slide: RewindSlideOf<'summaryCard'>; onShare?: (() => void) | undefined };
  let { slide, onShare }: Props = $props();

  const d = $derived(slide.data);
  const strip = $derived(
    [
      { value: d.totalMinutes, label: copyOf(slide.copy, 'labelMinutes'), color: 'var(--rw-accent2)' },
      { value: d.distinctArtists, label: copyOf(slide.copy, 'labelArtists'), color: 'var(--rw-accent)' },
      { value: d.distinctSongs, label: copyOf(slide.copy, 'labelSongs'), color: 'var(--rw-accent3)' }
    ].filter((s): s is { value: number; label: string; color: string } => s.value !== undefined)
  );
</script>

<div class="rw-slide">
  <LottieBackground name="mesh-breathe" />

  <div class="rw-column center">
    <span class="rw-label rw-muted">{copyOf(slide.copy, 'header')}</span>
    <h1 class="rw-title title">{copyOf(slide.copy, 'title')}</h1>

    <div class="boxes">
      <div class="box rw-enter" style:--i={0}>
        <span class="rw-label rw-muted small">{copyOf(slide.copy, 'labelArtist')}</span>
        <span class="rw-subtitle rw-ellipsis value">{d.topArtistName ?? '—'}</span>
      </div>
      <div class="box rw-enter" style:--i={1}>
        <span class="rw-label rw-muted small">{copyOf(slide.copy, 'labelTrack')}</span>
        <span class="rw-subtitle rw-ellipsis value">{d.topTrackTitle ?? '—'}</span>
      </div>
    </div>

    <div class="strip">
      {#each strip as s, i (s.label)}
        <div class="cell rw-enter" style:--i={i + 2}>
          <span class="rw-subtitle num" style:color={s.color}><RollingNumber value={s.value} /></span>
          <span class="rw-label rw-muted tiny">{s.label}</span>
        </div>
      {/each}
    </div>

    <div class="footer">
      <span class="rw-row sign">
        <span class="mark"><RewindMark /></span>
        <span class="rw-label">{copyOf(slide.copy, 'branding')}</span>
      </span>
      {#if onShare}
        <button type="button" class="rw-pill primary" onclick={onShare}>
          <Share weight="fill" />{copyOf(slide.copy, 'cta')}
        </button>
      {/if}
    </div>
  </div>
</div>

<style>
  .title {
    margin-top: calc(6 * var(--u));
    font-size: calc(26 * var(--u));
  }
  .boxes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: calc(12 * var(--u));
    margin-top: calc(16 * var(--u));
  }
  .box {
    display: flex;
    flex-direction: column;
    gap: calc(4 * var(--u));
    min-width: 0;
    padding: calc(12 * var(--u));
    border-radius: calc(14 * var(--u));
    background: color-mix(in srgb, var(--rw-on-bg) 5%, transparent);
  }
  .small {
    font-size: calc(10 * var(--u));
  }
  .value {
    font-size: calc(18 * var(--u));
  }
  .strip {
    display: flex;
    gap: calc(8 * var(--u));
    margin-top: calc(12 * var(--u));
  }
  .cell {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(2 * var(--u));
    min-width: 0;
    padding: calc(10 * var(--u)) calc(6 * var(--u));
    border-radius: calc(12 * var(--u));
    background: color-mix(in srgb, var(--rw-on-bg) 5%, transparent);
  }
  .num {
    font-size: calc(17 * var(--u));
  }
  .tiny {
    font-size: calc(9 * var(--u));
  }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: calc(12 * var(--u));
    margin-top: calc(18 * var(--u));
  }
  .sign {
    gap: calc(7 * var(--u));
    min-width: 0;
  }
  .mark {
    font-size: calc(18 * var(--u));
    color: var(--rw-accent3);
    line-height: 0;
  }
  .footer .rw-pill {
    align-self: center;
  }
</style>

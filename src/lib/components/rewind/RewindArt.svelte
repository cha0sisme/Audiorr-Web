<script lang="ts">
  /**
   * Portada / disco del Rewind: imagen real si hay `src`, y debajo SIEMPRE el
   * placeholder de Android (gradiente + inicial), que es lo que queda visible
   * si no hay imagen o falla la carga.
   */
  type Props = {
    src?: string | undefined;
    initial: string;
    shape?: 'circle' | 'rounded';
    /** Gradiente del placeholder. */
    from?: string;
    to?: string;
    /** Opacidad de la inicial (el disco del topArtist la quiere tenue). */
    initialOpacity?: number;
    priority?: boolean;
  };
  let {
    src,
    initial,
    shape = 'rounded',
    from = 'color-mix(in srgb, var(--rw-bg-elevated) 70%, var(--rw-accent3))',
    to = 'var(--rw-bg-elevated)',
    initialOpacity = 1,
    priority = false
  }: Props = $props();

  let failed = $state(false);
  let loaded = $state(false);
  $effect(() => {
    void src;
    failed = false;
    loaded = false;
  });
</script>

<span
  class="art"
  class:circle={shape === 'circle'}
  style:--from={from}
  style:--to={to}
>
  <span class="initial" style:opacity={initialOpacity}>{initial}</span>
  {#if src && !failed}
    <img
      {src}
      alt=""
      class:loaded
      decoding="async"
      fetchpriority={priority ? 'high' : 'auto'}
      onload={() => (loaded = true)}
      onerror={() => (failed = true)}
    />
  {/if}
</span>

<style>
  .art {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: inherit;
    background: linear-gradient(135deg, var(--from), var(--to));
  }
  .art.circle {
    border-radius: 50%;
  }
  .initial {
    font-family: var(--rw-font-display);
    font-weight: 600;
    font-size: 0.36em;
    color: var(--rw-on-bg);
    user-select: none;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 320ms var(--ease-ios-default);
  }
  img.loaded {
    opacity: 1;
  }
</style>

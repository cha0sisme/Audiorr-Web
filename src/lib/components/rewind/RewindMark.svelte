<script lang="ts">
  /**
   * Isotipo de Audiorr en MONO (ic_audiorr_mono de Android): el mismo SVG del
   * Logo de la app con el relleno de gradiente cambiado a `currentColor`, para
   * teñirlo con el acento del Rewind.
   */
  import logoSvg from '$lib/assets/logo-icon.svg?raw';

  const mono = logoSvg.replaceAll('url(#g)', 'currentColor');
</script>

<span class="mark" aria-hidden="true">{@html mono}</span>

<style>
  .mark {
    display: inline-block;
    width: 1em;
    height: 1em;
    line-height: 0;
    flex: none;
  }
  .mark :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }
</style>

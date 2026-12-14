<script lang="ts">
  /**
   * CanvasAdvancedSettings — ajustes avanzados de generación de Canvas,
   * compartidos por el panel de Housekeeping y CanvasQueueModal.
   *
   * Fragmentos, segundos por fragmento y duración total están enlazados
   * (duración = fragmentos × segundos; ver $utils/canvasFragments). En modo
   * loop solo cuenta la duración (el backend ignora fragmentos/segundos), así
   * que se edita libre y se reconcilia al volver a `random`.
   * Los inputs confirman en `change` (no en cada tecla) para no reajustar el
   * campo mientras se escribe un número de dos cifras.
   */
  import { SlidersHorizontal, Sparkle, Repeat, CaretDown } from 'phosphor-svelte';
  import {
    DEFAULT_CANVAS_SETTINGS,
    DURATION_MAX,
    DURATION_MIN,
    FRAGMENTS_MAX,
    FRAGMENTS_MIN,
    FRAGMENT_SEC_MAX,
    FRAGMENT_SEC_MIN,
    reconcile,
    setDuration,
    setDurationFree,
    setFragments,
    setFragmentSec,
    type CanvasFragmentSettings
  } from '$utils/canvasFragments';
  import type { CanvasGenerateMode } from '$types/backend';

  type Props = {
    mode: CanvasGenerateMode;
    settings: CanvasFragmentSettings;
    /** Muestra el selector de modo dentro del bloque (el panel lo pinta aparte). */
    showMode?: boolean;
    disabled?: boolean;
    /** Abierto/colapsado. Colapsado por defecto. */
    open?: boolean;
  };

  let {
    mode = $bindable('random'),
    settings = $bindable({ ...DEFAULT_CANVAS_SETTINGS }),
    showMode = false,
    disabled = false,
    open = $bindable(false)
  }: Props = $props();

  // Al volver a random, los tres valores deben cuadrar de nuevo.
  $effect(() => {
    if (mode === 'random') {
      const r = reconcile(settings);
      if (r !== settings) settings = r;
    }
  });

  function num(e: Event): number {
    return (e.currentTarget as HTMLInputElement).valueAsNumber;
  }
  function commit(e: Event, fn: (s: CanvasFragmentSettings, v: number) => CanvasFragmentSettings) {
    settings = fn(settings, num(e));
    // Si la normalización dejó el mismo valor, el input conserva lo tecleado: lo forzamos.
    (e.currentTarget as HTMLInputElement).value = String(
      fn === setFragments
        ? settings.fragments
        : fn === setFragmentSec
          ? settings.fragmentSec
          : settings.durationSec
    );
  }
</script>

<div class="cas">
  <button
    type="button"
    class="cas-toggle"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    <SlidersHorizontal size={11} weight="bold" />
    {open ? 'Ocultar ajustes avanzados' : 'Ajustes avanzados'}
    <span class="cas-summary">
      {mode === 'random'
        ? `${settings.fragments} × ${settings.fragmentSec} s = ${settings.durationSec} s`
        : `loop · ${settings.durationSec} s`}
    </span>
    <span class="cas-caret" class:open aria-hidden="true"><CaretDown size={10} weight="bold" /></span>
  </button>

  {#if open}
    <div class="cas-body">
      {#if showMode}
        <div class="cas-modes" role="group" aria-label="Modo">
          <button
            type="button"
            class="cas-mode"
            class:active={mode === 'random'}
            onclick={() => (mode = 'random')}
            {disabled}
          >
            <Sparkle size={12} weight={mode === 'random' ? 'fill' : 'regular'} />
            Fragmentos aleatorios
          </button>
          <button
            type="button"
            class="cas-mode"
            class:active={mode === 'loop'}
            onclick={() => (mode = 'loop')}
            {disabled}
          >
            <Repeat size={12} weight={mode === 'loop' ? 'fill' : 'regular'} />
            Visualizador en loop
          </button>
        </div>
      {/if}

      <div class="cas-fields">
        {#if mode === 'random'}
          <label class="cas-field">
            <span>Fragmentos <em>({FRAGMENTS_MIN}–{FRAGMENTS_MAX})</em></span>
            <input
              type="number"
              min={FRAGMENTS_MIN}
              max={FRAGMENTS_MAX}
              step="1"
              value={settings.fragments}
              onchange={(e) => commit(e, setFragments)}
              {disabled}
            />
          </label>
          <label class="cas-field">
            <span>Segundos por fragmento <em>({FRAGMENT_SEC_MIN}–{FRAGMENT_SEC_MAX})</em></span>
            <input
              type="number"
              min={FRAGMENT_SEC_MIN}
              max={FRAGMENT_SEC_MAX}
              step="1"
              value={settings.fragmentSec}
              onchange={(e) => commit(e, setFragmentSec)}
              {disabled}
            />
          </label>
        {/if}
        <label class="cas-field">
          <span>Duración total <em>({DURATION_MIN}–{DURATION_MAX} s)</em></span>
          <input
            type="number"
            min={DURATION_MIN}
            max={DURATION_MAX}
            step="1"
            value={settings.durationSec}
            onchange={(e) => commit(e, mode === 'random' ? setDuration : setDurationFree)}
            {disabled}
          />
        </label>
      </div>
      {#if mode === 'random'}
        <p class="cas-note">
          Duración = fragmentos × segundos: al tocar uno, los otros se reajustan.
        </p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cas {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .cas-toggle {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 0;
    background: transparent;
    border: 0;
    color: var(--text-tertiary);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    transition: color var(--duration-fast) var(--ease-ios-default);
  }
  .cas-toggle:hover {
    color: var(--text-secondary);
  }
  .cas-toggle:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
  .cas-summary {
    font-family: var(--font-mono);
    font-size: 11px;
    padding: 1px 7px;
    background: var(--bg-surface);
    border-radius: var(--radius-full);
    color: var(--text-secondary);
  }
  .cas-caret {
    display: inline-flex;
    transition: transform var(--duration-fast) var(--ease-ios-default);
  }
  .cas-caret.open {
    transform: rotate(180deg);
  }

  .cas-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px;
    background: var(--bg-surface);
    border-radius: 10px;
  }
  .cas-modes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  .cas-mode {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 10px;
    background: var(--bg-canvas);
    border: 1px solid var(--border-subtle);
    border-radius: 8px;
    color: var(--text-secondary);
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color var(--duration-fast) var(--ease-ios-default),
      color var(--duration-fast) var(--ease-ios-default);
  }
  .cas-mode.active {
    border-color: var(--accent);
    color: var(--accent);
  }
  .cas-mode:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .cas-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 10px;
  }
  .cas-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .cas-field > span {
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-tertiary);
  }
  .cas-field em {
    font-style: normal;
    font-weight: 400;
    text-transform: none;
    letter-spacing: 0;
    margin-left: 4px;
  }
  .cas-field input {
    padding: 8px 10px;
    background: var(--bg-canvas);
    border: 1px solid var(--border-subtle);
    border-radius: 8px;
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
    outline: none;
  }
  .cas-field input:focus {
    border-color: var(--accent);
  }
  .cas-field input:disabled {
    color: var(--text-tertiary);
    cursor: not-allowed;
  }
  .cas-note {
    margin: 0;
    font-size: 11px;
    color: var(--text-tertiary);
    line-height: 1.4;
  }
</style>

/**
 * audio-settings — preferencias de audio device-local (no se sincronizan
 * cross-device vía backend, igual que el volumen).
 *
 * Mirror del JSSettings dict de iOS (`SettingsView.swift:33,63`). Por ahora
 * solo `useReplayGain`; cuando portemos crossfade/scrobble settings vivirán
 * aquí también.
 *
 * Persistencia: localStorage. SSR-safe (browser check en lectura/escritura).
 */

import { browser } from '$app/environment';

/** Clave compartida con iOS UserDefaults / JSSettings — coherencia entre
    clientes aunque cada device guarda su valor por separado. */
const USE_REPLAY_GAIN_KEY = 'audiorr_useReplayGain';
/** Default `true` paridad iOS (`SettingsView.swift:33` — `@Published var
    useReplayGain = true`). */
const DEFAULT_USE_REPLAY_GAIN = true;

/** Transiciones decididas por el backend. En pruebas: apagado por defecto. */
const SERVER_TRANSITIONS_KEY = 'audiorr_serverTransitions';

function loadFlag(key: string, fallback: boolean): boolean {
  if (!browser) return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function persistFlag(key: string, v: boolean): void {
  if (!browser) return;
  try {
    localStorage.setItem(key, v ? 'true' : 'false');
  } catch {
    // private mode / quota — silencioso.
  }
}

class AudioSettingsStore {
  private _useReplayGain = $state(loadFlag(USE_REPLAY_GAIN_KEY, DEFAULT_USE_REPLAY_GAIN));
  private _serverTransitions = $state(loadFlag(SERVER_TRANSITIONS_KEY, false));

  get useReplayGain(): boolean {
    return this._useReplayGain;
  }
  set useReplayGain(v: boolean) {
    this._useReplayGain = v;
    persistFlag(USE_REPLAY_GAIN_KEY, v);
  }

  get serverTransitions(): boolean {
    return this._serverTransitions;
  }
  set serverTransitions(v: boolean) {
    this._serverTransitions = v;
    persistFlag(SERVER_TRANSITIONS_KEY, v);
  }
}

export const audioSettings = new AudioSettingsStore();

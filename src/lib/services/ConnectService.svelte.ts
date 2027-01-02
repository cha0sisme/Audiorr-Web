/**
 * ConnectService — port web del iOS ConnectService.swift.
 *
 * Cliente del Audiorr Hub (Socket.IO server montado en el backend Node.js).
 * Habilita control remoto cross-device: la pestaña web ve el playback de
 * iOS / otra pestaña, y a la inversa.
 *
 * Divergencia justificada vs iOS: el iOS implementa Engine.IO v4 manual
 * sobre URLSessionWebSocketTask para evitar la dependencia. En web usamos
 * `socket.io-client` oficial — autorizado por CEO en el roadmap 2026-05-10.
 * El protocolo (rooms, auth, ping/pong, reconexión) es el mismo, lo único
 * que cambia es la transporte.
 *
 * Singleton de runes — `connectService` exportado abajo. La UI consume
 * `connectedDevices`, `lanDevices`, `hubConnected`, `activeDeviceId`
 * directamente como `$state`.
 */

import { browser } from '$app/environment';
import { io, type Socket } from 'socket.io-client';

import { credentials } from '$stores/credentials.svelte';
import { backendService } from '$services/BackendService.svelte';
import { player, type Song } from '$stores/player.svelte';
import { audioEngine } from '$lib/audio/AudioEngine.svelte';
import { NavidromeError, getCoverArtUrl, ensureBackendSession } from '$services/NavidromeService';
import { diagnosticsBus } from '$stores/diagnostics-bus.svelte';
import { TransitionRecordSchema } from '$types/diagnostics';
import type { NavidromeItemArtist } from '$types/navidrome';

// ============================================================================
// Types
// ============================================================================

export type ConnectDeviceType =
  | 'controller'
  | 'receiver'
  | 'hybrid'
  | 'lan_device'
  | 'local';

export type ConnectDevice = {
  id: string;
  name: string;
  type: ConnectDeviceType;
  isThisDevice?: boolean;
};

type RemoteSong = {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  artists?: NavidromeItemArtist[];
  album?: string;
  albumId?: string;
  coverArt?: string;
  duration: number;
};

type RemotePlaybackPayload = {
  trackId?: string;
  metadata?: {
    title?: string;
    artist?: string;
    artistId?: string;
    artists?: NavidromeItemArtist[];
    album?: string;
    coverArt?: string;
    duration?: number;
  } | null;
  position?: number;
  startedAt?: number;
  playing?: boolean;
  volume?: number;
  queue?: unknown[];
  currentIndex?: number;
  source?: string | null;
  deviceId?: string;
  contextUri?: string;
  serverTime?: number;
};

type RemoteCommandPayload = {
  action: string;
  value?: unknown;
  targetDeviceId?: string;
  serverTime?: number;
};

// ============================================================================
// DeviceId — sessionStorage por pestaña (cada pestaña es un device propio).
// iOS usa `identifierForVendor` (estable por instalación). Aquí
// `localStorage` haría que dos pestañas del mismo browser sean indistinguibles
// para el hub — bug clásico del modelo "pestaña-como-sesión".
// ============================================================================

const DEVICE_ID_KEY = 'audiorr-connect-device-id';

function loadOrCreateDeviceId(): string {
  if (!browser) return 'web-ssr';
  let id = sessionStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = (typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `web-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    sessionStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function deriveDeviceName(): string {
  if (!browser) return 'Audiorr Web';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'Audiorr Web (iOS)';
  if (/Android/i.test(ua)) return 'Audiorr Web (Android)';
  if (/Mac/i.test(ua)) return 'Audiorr Web (Mac)';
  if (/Windows/i.test(ua)) return 'Audiorr Web (PC)';
  if (/Linux/i.test(ua)) return 'Audiorr Web (Linux)';
  return 'Audiorr Web';
}

// ============================================================================
// Helpers
// ============================================================================

function buildStreamUrl(songId: string): string | null {
  const c = credentials.current;
  if (!c) return null;
  return `${c.serverUrl}/rest/stream.view?u=${encodeURIComponent(c.username)}&t=${c.token}&s=${c.salt}&v=1.16.0&c=audiorr&f=json&id=${encodeURIComponent(songId)}`;
}

function parseRemoteSongs(arr: unknown[]): RemoteSong[] {
  const out: RemoteSong[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const meta = (item.metadata && typeof item.metadata === 'object'
      ? (item.metadata as Record<string, unknown>)
      : {});
    const id =
      typeof item.id === 'string'
        ? item.id
        : typeof item.trackId === 'string'
          ? item.trackId
          : '';
    if (!id) continue;
    const pickStr = (key: string): string | undefined => {
      const m = meta[key];
      if (typeof m === 'string') return m;
      const i = item[key];
      return typeof i === 'string' ? i : undefined;
    };
    const pickNum = (key: string): number => {
      const m = meta[key];
      if (typeof m === 'number') return m;
      const i = item[key];
      return typeof i === 'number' ? i : 0;
    };
    const pickArtists = (): NavidromeItemArtist[] | undefined => {
      const raw = (Array.isArray(meta.artists) && meta.artists) || item.artists;
      if (!Array.isArray(raw)) return undefined;
      const list: NavidromeItemArtist[] = [];
      for (const a of raw) {
        if (a && typeof a === 'object') {
          const o = a as Record<string, unknown>;
          if (typeof o.id === 'string' && typeof o.name === 'string') {
            list.push({ id: o.id, name: o.name });
          }
        }
      }
      return list.length > 0 ? list : undefined;
    };
    const artistId = pickStr('artistId');
    const artists = pickArtists();
    out.push({
      id,
      title: pickStr('title') ?? '',
      artist: pickStr('artist') ?? '',
      ...(artistId ? { artistId } : {}),
      ...(artists ? { artists } : {}),
      album: pickStr('album') ?? '',
      albumId: typeof item.albumId === 'string' ? item.albumId : '',
      coverArt: pickStr('coverArt') ?? '',
      duration: pickNum('duration')
    });
  }
  return out;
}

// ============================================================================
// ConnectService
// ============================================================================

/** Espera tras un rechazo del hub: 1 s, 2 s, 4 s… hasta un minuto. */
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 60_000;
/** Lo que se conserva la vista de otros dispositivos tras un corte. El primer
    reintento de socket.io llega entre 2,5 y 7,5 s después. */
const DROP_GRACE_MS = 12_000;

class ConnectService {
  // observable state
  connectedDevices = $state<ConnectDevice[]>([]);
  lanDevices = $state<ConnectDevice[]>([]);
  hubConnected = $state(false);
  /** id del device LAN al que estamos casteando, null = playback local. */
  activeDeviceId = $state<string | null>(null);

  readonly deviceId = loadOrCreateDeviceId();
  private readonly deviceName = deriveDeviceName();

  private socket: Socket | null = null;
  private shouldReconnect = true;
  /** Token del último handshake y, si el hub no lo quiso, el rechazado. */
  private sentToken: string | undefined;
  private rejectedToken: string | undefined;
  private handshake = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RETRY_MIN_MS;
  /** El backend no acepta las credenciales guardadas. Insistir bloquearía la
      cuenta (límite de intentos): se espera a que cambien. */
  private loginRefused = false;

  /** Mapeo deviceId → friendly name desde devices_list. Lo usamos para mostrar
      "Reproduciendo en {nombre}" al recibir playback_state_update remoto. */
  private knownDevices = new Map<string, string>();
  /** Device cuyo playback estamos espejando ahora mismo. */
  private remoteSourceDeviceId: string | null = null;
  /** Watchdog 30s — si el remote no manda update, asumimos device offline. */
  private staleRemoteTimer: ReturnType<typeof setTimeout> | null = null;
  /** Corte en curso: si no vuelve a tiempo, se olvidan los dispositivos. */
  private dropTimer: ReturnType<typeof setTimeout> | null = null;
  /** Throttle del broadcast progress-only — emitimos máximo 1Hz. */
  private lastBroadcastTime = 0;
  /** Listener de cambios de red (online/offline). */
  private networkListenersBound = false;

  // ==========================================================================
  // Public API — mirror del Swift ConnectService
  // ==========================================================================

  /**
   * Conecta al hub. Llamado desde +layout.svelte cuando creds están listas.
   * Idempotente — si ya está conectado, no-op.
   *
   * Hard gate: sin credenciales Navidrome no hay nada que autenticar contra
   * el backend. Mirror Swift line 82-85.
   */
  connect(): void {
    if (!browser) return;
    if (!credentials.current) return;

    this.shouldReconnect = true;
    this.loginRefused = false;
    this.bindNetworkListeners();
    this.connectNow();
  }

  /** Conecta sin esperar al siguiente reintento. Siempre sobre el mismo socket:
      abrir otro dejaría dos conexiones y los eventos por duplicado. */
  private connectNow(): void {
    if (!this.shouldReconnect || this.loginRefused || this.socket?.connected) return;
    if (navigator.onLine === false) {
      console.log('[Connect] Offline — esperando red antes de conectar');
      return;
    }
    this.clearRetryTimer();
    // Sin el `disconnect`, `connect` no adelanta un reintento ya programado.
    if (this.socket) this.socket.disconnect().connect();
    else this.openSocket();
  }

  /** Cierra la conexión y restaura estado local. */
  disconnect(): void {
    this.shouldReconnect = false;
    this.remoteSourceDeviceId = null;
    this.tearDown();
    if (player.isRemote) this.restoreAfterRemoteDisconnect();
  }

  /** Pide sync inicial al hub — el server responde con el último playback_state
      conocido del usuario (otro device del mismo user). */
  requestSync(): void {
    this.socket?.emit('request_sync');
  }

  /** Cast a un device LAN (Chromecast, AirPlay). El backend hace la pasarela
      vía castingService. */
  castToDevice(device: ConnectDevice): void {
    if (!this.socket?.connected) return;
    if (!player.currentSong) return;

    const url = buildStreamUrl(player.currentSong.id);
    if (!url) return;

    // Mismo criterio que `broadcastPlaybackState`: el receptor LAN espera
    // un id Subsonic, no una URL completa con nuestras credenciales.
    const metadata = {
      title: player.currentSong.title,
      artist: player.currentSong.artist,
      album: player.currentSong.album ?? '',
      coverArt: this.currentSongCoverArtId(),
      duration: player.currentSong.durationSec ?? 0
    };

    this.socket.emit('cast_to_device', {
      deviceId: device.id,
      url,
      metadata
    });
    this.activeDeviceId = device.id;
  }

  stopCasting(): void {
    if (!this.socket?.connected) return;
    this.socket.emit('cast_control', { action: 'stop' });
    this.activeDeviceId = null;
  }

  switchToLocal(): void {
    this.stopCasting();
    this.activeDeviceId = null;
    this.remoteSourceDeviceId = null;

    player.isRemote = false;
    player.isPlaying = audioEngine.isPlaying;
    player.remoteDeviceName = null;
    player.subtitle = null;

    // Restaurar último playback local — mismo mirror que iOS line 171.
    void this.queueManagerLazy().then((qm) => {
      void qm.restoreLastPlayback();
    });
  }

  /** Comando remoto a otro device (puede ser broadcast a todos los del user). */
  sendRemoteCommand(action: string, value?: unknown, targetDeviceId?: string): void {
    if (!this.socket?.connected) return;
    const payload: RemoteCommandPayload = { action };
    if (value !== undefined) payload.value = value;
    if (targetDeviceId) payload.targetDeviceId = targetDeviceId;
    this.socket.emit('remote_command', payload);
  }

  /** Reemplaza la cola del device remoto y arranca playback. */
  sendRemotePlaylist(songs: RemoteSong[], startIndex: number, targetDeviceId?: string): void {
    this.sendRemoteCommand(
      'playPlaylist',
      { queue: songs, startIndex },
      targetDeviceId
    );
  }

  /**
   * Broadcast del estado de playback a otros devices del user. Llamado por
   * QueueManager en cada cambio significativo (song change, play/pause) y
   * en cada progress tick (throttled a 1Hz).
   */
  broadcastPlaybackState(includeQueue: boolean = true): void {
    if (!this.socket?.connected) return;
    if (player.isRemote) return; // no echo de estado remoto
    const cur = player.currentSong;
    if (!cur) return;

    // CRITICO: el broadcast lleva el `coverArt` como id Subsonic crudo (ej.
    // "al-1234"), NO la URL completa. El receptor (iOS / otra pestaña web)
    // construye la URL con sus propias credenciales — mandar la nuestra
    // (con token+salt + dominio Navidrome) leakea auth y rompe en clientes
    // que tienen otro Navidrome configurado. `player.currentSong.coverUrl`
    // ya es la URL final, así que tomamos el id desde el QueueManager
    // (PersistableSong.coverArt). Si el módulo aún no está cargado en cache,
    // fallback a string vacío y el próximo broadcast lo tendrá.
    const coverArtId = this.currentSongCoverArtId();
    const metadata = {
      title: cur.title,
      artist: cur.artist,
      // artistId + artists para que el receptor (otra pestaña / iOS) pinte el
      // nombre del artista como link y soporte multi-artista. Sin esto el
      // estado remoto/restaurado pierde los links (solo texto plano).
      artistId: cur.artistId ?? '',
      artists: cur.artists ?? [],
      album: cur.album ?? '',
      albumId: this.cachedQueueModule?.queueManager.currentSong?.albumId ?? '',
      coverArt: coverArtId,
      duration: cur.durationSec ?? 0
    };

    let queueData: unknown[] = [];
    if (includeQueue) {
      // Lazy import porque QueueManager → ConnectService → QueueManager seria
      // ciclo. La snapshot de la queue solo es necesaria en significant-change
      // broadcasts (no en cada tick), así que la latencia del import no afecta.
      queueData = this.snapshotQueueForBroadcast();
    }

    this.socket.emit('playback_state_update', {
      trackId: cur.id,
      metadata,
      position: player.positionSec,
      startedAt: Date.now(),
      playing: player.isPlaying,
      volume: player.volume,
      queue: queueData,
      currentIndex: this.cachedQueueModule?.queueManager.currentIndex,
      deviceId: this.deviceId,
      contextUri: player.contextUri ?? '',
      // El backend replica este estado a `last-playback` (persistRestSnapshot).
      // Sin `playbackMode`, ese snapshot pisa el PUT de SmartMix y el refresh
      // pierde el DJ Mode (la cola sobrevive, el modo no). Mandarlo aquí cierra
      // ese hueco junto con el fix backend que lo persiste.
      playbackMode: player.playbackMode
    });
  }

  /**
   * Emite un scrobble al hub vía socket. El backend lo escribe en
   * wrapped.db con dedupe 600s (no duplicará con el POST REST que
   * ScrobbleService manda en paralelo si el socket no está conectado).
   * Mirror Swift line 256-274.
   *
   * - `playedAt` se serializa como ISO 8601 (ej. 2026-05-10T14:30:00.000Z).
   * - `contextUri`/`contextName` opcionales — si vienen, el wrapped.db los
   *   usa para alimentar `recentContexts` del home.
   *
   * Llamado por ScrobbleService cuando `hubConnected === true`. Si el
   * socket cae justo al emitir, socket.io-client lo bufferea hasta la
   * reconexión (default 3 reintentos antes de descartar).
   */
  emitScrobble(payload: {
    songId: string;
    title: string;
    artist: string;
    album: string;
    albumId?: string;
    duration: number;
    playedAt: Date;
    contextUri?: string;
    contextName?: string;
  }): void {
    if (!this.socket?.connected) return;
    const out: Record<string, unknown> = {
      songId: payload.songId,
      title: payload.title,
      artist: payload.artist,
      album: payload.album,
      duration: payload.duration,
      playedAt: payload.playedAt.toISOString()
    };
    if (payload.albumId) out.albumId = payload.albumId;
    if (payload.contextUri) out.contextUri = payload.contextUri;
    if (payload.contextName) out.contextName = payload.contextName;
    this.socket.emit('scrobble', out);
  }

  private soonTimer: ReturnType<typeof setTimeout> | null = null;

  /** Varios cambios seguidos en la cola salen juntos. */
  broadcastSoon(): void {
    if (this.soonTimer) clearTimeout(this.soonTimer);
    this.soonTimer = setTimeout(() => this.broadcastStateIfNeeded(true), 400);
  }

  /** Variante throttled. `significantChange=true` siempre emite; los progress
      ticks se cap a 1Hz para no saturar el socket. Mirror Swift line 281-294. */
  broadcastStateIfNeeded(significantChange: boolean = false): void {
    if (!this.socket?.connected) return;
    if (significantChange) {
      this.lastBroadcastTime = Date.now();
      this.broadcastPlaybackState(true);
      return;
    }
    const now = Date.now();
    if (now - this.lastBroadcastTime >= 1000) {
      this.lastBroadcastTime = now;
      this.broadcastPlaybackState(false);
    }
  }

  // ==========================================================================
  // Auth + WebSocket
  // ==========================================================================

  /**
   * Credenciales de CADA handshake, también al reconectar: el token cambia al
   * renovarse la sesión y el anterior deja de valer. Nunca se presenta uno
   * caducado, porque el hub borraría la sesión entera y ya no se podría renovar.
   */
  private async authenticate(send: (auth: { token?: string }) => void): Promise<void> {
    const handshake = ++this.handshake;
    let token: string | undefined;
    try {
      token = await ensureBackendSession(this.rejectedToken);
    } catch (err) {
      console.error('[Connect] Sin sesión para el hub:', err);
      if (handshake === this.handshake && err instanceof NavidromeError) {
        this.loginRefused = err.code === 401 || err.code === 403;
        if (err.retryAfter) this.retryDelay = err.retryAfter * 1000;
      }
    }
    // La conexión se reinició mientras tanto: ya responde el intento nuevo.
    if (handshake !== this.handshake) return;
    this.sentToken = token;
    // Sin token el hub lo rechaza, y el reintento sigue el camino de siempre.
    send(token ? { token } : {});
  }

  private openSocket(): void {
    // baseUrl puede ser cadena vacía en dev (Vite proxy). socket.io-client
    // resuelve `''` a same-origin, que es lo que queremos.
    const base = backendService.baseUrl || (browser ? window.location.origin : '');

    const socket = io(base, {
      auth: (send) => void this.authenticate(send),
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      // Mirror del backoff iOS: 5s → 60s, factor 2.
      reconnectionDelay: 5000,
      reconnectionDelayMax: 60000,
      randomizationFactor: 0.5,
      autoConnect: true,
      withCredentials: false
    });

    this.socket = socket;
    this.bindSocketHandlers(socket);
  }

  private bindSocketHandlers(socket: Socket): void {
    socket.on('connect', () => {
      this.hubConnected = true;
      this.rejectedToken = undefined;
      this.retryDelay = RETRY_MIN_MS;
      console.log(`[Connect] Conectado al hub (sid: ${socket.id})`);

      // 1) Registrar este device.
      socket.emit('register_device', {
        id: this.deviceId,
        name: this.deviceName,
        type: 'hybrid'
      });

      // 2) Pedir estado actual del hub.
      socket.emit('request_sync');
    });

    socket.on('connect_error', (err) => {
      console.warn('[Connect] connect_error:', err.message);
      this.hubConnected = false;
      // Con un fallo de red socket.io reintenta solo; con un rechazo del hub, no.
      if (socket.active) return;
      this.rejectedToken = this.sentToken ?? this.rejectedToken;
      this.scheduleRetry();
    });

    socket.on('disconnect', (reason) => {
      this.hubConnected = false;
      // Casi todos los cortes duran segundos. Vaciarlo todo al momento hacía
      // parpadear el reproductor en cada uno.
      this.clearDropTimer();
      this.dropTimer = setTimeout(() => this.forgetDevices(), DROP_GRACE_MS);
      console.log(`[Connect] Desconectado: ${reason}`);
    });

    // ----- Eventos del backend -----

    socket.on('devices_list', (devices: unknown) => {
      if (!Array.isArray(devices)) return;
      this.clearDropTimer();
      const parsed: ConnectDevice[] = [];
      for (const d of devices) {
        if (!d || typeof d !== 'object') continue;
        const dev = d as Record<string, unknown>;
        const id = typeof dev.id === 'string' ? dev.id : null;
        const name = typeof dev.name === 'string' ? dev.name : null;
        const typeRaw = typeof dev.type === 'string' ? dev.type : 'hybrid';
        if (!id || !name) continue;
        const type: ConnectDeviceType = (
          ['controller', 'receiver', 'hybrid', 'lan_device', 'local'] as const
        ).includes(typeRaw as ConnectDeviceType)
          ? (typeRaw as ConnectDeviceType)
          : 'hybrid';
        this.knownDevices.set(id, name);
        parsed.push({ id, name, type, isThisDevice: id === this.deviceId });
      }
      this.connectedDevices = parsed;

      // Si el device origen del remote desaparece, vuelta a local.
      if (
        this.remoteSourceDeviceId &&
        player.isRemote &&
        !parsed.some((d) => d.id === this.remoteSourceDeviceId)
      ) {
        console.log(
          `[Connect] Source device ${this.remoteSourceDeviceId} desconectado`
        );
        this.remoteSourceDeviceId = null;
        this.restoreAfterRemoteDisconnect();
      }
    });

    socket.on('lan_devices_discovered', (devices: unknown) => {
      if (!Array.isArray(devices)) return;
      const parsed: ConnectDevice[] = [];
      for (const d of devices) {
        if (!d || typeof d !== 'object') continue;
        const dev = d as Record<string, unknown>;
        if (typeof dev.id !== 'string' || typeof dev.name !== 'string') continue;
        parsed.push({ id: dev.id, name: dev.name, type: 'lan_device' });
      }
      this.lanDevices = parsed;
    });

    socket.on('playback_state_update', (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      this.handlePlaybackStateUpdate(data as RemotePlaybackPayload);
    });

    socket.on('remote_command', (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      void this.handleRemoteCommand(data as RemoteCommandPayload);
    });

    socket.on('cast_session_update', () => {
      // No-op por ahora — la UI de cast vendrá con DevicePicker (#8).
    });

    // ─── Diagnostics live events ───────────────────────────────────────
    // El backend emite estos 3 eventos a `user:<id>` tras cada POST/PATCH/
    // DELETE de TransitionRecord. El viewer /housekeeping/diagnostics se
    // suscribe al diagnosticsBus y reacciona en tiempo real — sin polling.
    // El payload se valida con el schema Zod del record para tolerar drift
    // forward/backward del shape sin romper.
    socket.on('diagnostic_transition_created', (data: unknown) => {
      const parsed = TransitionRecordSchema.safeParse(data);
      if (!parsed.success) {
        console.warn('[Connect] diagnostic_transition_created shape inválido', parsed.error);
        return;
      }
      diagnosticsBus.publishCreated(parsed.data);
    });
    socket.on('diagnostic_transition_updated', (data: unknown) => {
      // Backend manda `{ record: ... }` para updated (decisión backend-guardian
      // en el round del 2026-05-10). Tolera también el shape plano por defensa.
      const obj = data as { record?: unknown } | unknown;
      const candidate =
        obj && typeof obj === 'object' && 'record' in obj
          ? (obj as { record: unknown }).record
          : obj;
      const parsed = TransitionRecordSchema.safeParse(candidate);
      if (!parsed.success) {
        console.warn('[Connect] diagnostic_transition_updated shape inválido', parsed.error);
        return;
      }
      diagnosticsBus.publishUpdated(parsed.data);
    });
    socket.on('diagnostic_transition_comment_deleted', (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const d = data as { id?: unknown; deletedAt?: unknown };
      if (typeof d.id !== 'string' || typeof d.deletedAt !== 'string') return;
      diagnosticsBus.publishDeleted({ id: d.id, deletedAt: d.deletedAt });
    });
  }

  // ==========================================================================
  // Inbound: playback_state_update
  // ==========================================================================

  private handlePlaybackStateUpdate(dict: RemotePlaybackPayload): void {
    const remoteDeviceId = dict.deviceId ?? '';
    if (!remoteDeviceId || remoteDeviceId === this.deviceId) return;

    // Ignorar updates de devices que no están en la lista actual — defensivo
    // contra ghost devices (otra pestaña que crasheó sin disconnect limpio).
    if (!this.connectedDevices.some((d) => d.id === remoteDeviceId)) {
      return;
    }

    const trackId = dict.trackId;
    if (!trackId) {
      // El otro device paró completamente (queue vacía). Si estabamos en remote,
      // recuperamos local.
      if (player.isRemote) {
        this.remoteSourceDeviceId = null;
        this.restoreAfterRemoteDisconnect();
      }
      return;
    }

    // No pisar playback local activo. Si el user está reproduciendo aquí, el
    // remote queda en la lista pero no se proyecta al player.
    if (player.currentSong && player.isPlaying && !player.isRemote) {
      return;
    }

    const meta = dict.metadata ?? {};
    const remoteName = this.knownDevices.get(remoteDeviceId) ?? remoteDeviceId;

    // El emisor manda el coverArt como id Subsonic crudo. Lo resolvemos a
    // URL completa con NUESTRAS credenciales — Navidrome es el mismo backend
    // (LAN homelab) pero los tokens son per-user. Si nos llega ya como URL
    // (cliente legacy), la usamos tal cual.
    const coverArtRaw = meta.coverArt ?? '';
    const coverUrl = coverArtRaw
      ? coverArtRaw.includes('://')
        ? coverArtRaw
        : getCoverArtUrl(coverArtRaw, 600)
      : undefined;

    const remoteSong: Song = {
      id: trackId,
      title: meta.title ?? '',
      artist: meta.artist ?? '',
      ...(meta.artistId ? { artistId: meta.artistId } : {}),
      ...(Array.isArray(meta.artists) && meta.artists.length > 0
        ? { artists: meta.artists }
        : {}),
      album: meta.album ?? '',
      coverUrl,
      durationSec: meta.duration ?? 0
    };

    player.currentSong = remoteSong;
    player.positionSec = dict.position ?? 0;
    const dur = remoteSong.durationSec ?? 0;
    player.progress = dur > 0 ? Math.min(1, (dict.position ?? 0) / dur) : 0;
    player.isPlaying = !!dict.playing;
    player.contextUri = dict.contextUri ?? null;
    player.isRemote = true;
    player.remoteDeviceName = remoteName;
    player.subtitle = `Reproduciendo en ${remoteName}`;

    this.remoteSourceDeviceId = remoteDeviceId;
    this.resetStaleRemoteTimer();

    // Cargar la queue remota en QueueManager — pero solo si local no está
    // reproduciendo (mirror Swift line 597-602). Esto deja el device listo
    // para "switchToLocal" sin perder contexto.
    if (Array.isArray(dict.queue) && dict.queue.length > 0) {
      const songs = parseRemoteSongs(dict.queue);
      void this.queueManagerLazy().then((qm) => {
        // En web `isPlaying` vive en el `player` store — el QueueManager iOS
        // tenía la propiedad por sí mismo, en web no. Esta es la divergencia
        // mínima necesaria para mantener la invariante "no pisar playback
        // local activo".
        if (player.isPlaying) return;
        // La posición que manda el otro dispositivo distingue las canciones repetidas.
        const hint = dict.currentIndex ?? -1;
        const targetIndex =
          songs[hint]?.id === trackId
            ? hint
            : Math.max(
                0,
                songs.findIndex((s) => s.id === trackId)
              );
        // QueueManager.loadRemoteQueue espera NavidromeSong[]; pasamos un cast
        // permisivo — los campos extra (genre, etc.) son opcionales en el
        // schema y los que sí necesita (id/title/artist/duration) están.
        qm.loadRemoteQueue(
          songs as unknown as Parameters<typeof qm.loadRemoteQueue>[0],
          targetIndex,
          dict.position ?? 0
        );
      });
    }
  }

  // ==========================================================================
  // Inbound: remote_command — somos el device controlado
  // ==========================================================================

  private async handleRemoteCommand(dict: RemoteCommandPayload): Promise<void> {
    if (!dict.action) return;

    // Si somos los que controlamos a otro, ignoramos echoes — el otro device
    // ejecuta la acción.
    if (player.isRemote) return;

    // Solo si el comando va dirigido a nosotros (o es broadcast).
    if (dict.targetDeviceId && dict.targetDeviceId !== this.deviceId) return;

    const value = dict.value;
    const qm = await this.queueManagerLazy();

    switch (dict.action) {
      case 'play':
        player.play();
        break;
      case 'pause':
        player.pause();
        break;
      case 'togglePlayPause':
        player.toggle();
        break;
      case 'next':
        qm.skipNext();
        break;
      case 'previous':
        qm.skipPrevious();
        break;
      case 'seekTo':
        if (typeof value === 'number') qm.seekTo(value);
        break;
      case 'setVolume':
        if (typeof value === 'number') {
          const v = Math.max(0, Math.min(1, value));
          player.volume = v;
        } else {
          // Algunos clientes mandan setVolume con value en 0..100.
          if (typeof value === 'number') {
            audioEngine.setVolume(Math.max(0, Math.min(1, value / 100)));
          }
        }
        break;
      case 'playFromQueue': {
        if (typeof value !== 'string') break;
        const idx = qm.queue.findIndex((s) => s.id === value);
        if (idx >= 0) qm.jumpTo(idx);
        break;
      }
      case 'playPlaylist': {
        if (!value || typeof value !== 'object') break;
        const v = value as { queue?: unknown; startIndex?: unknown };
        if (!Array.isArray(v.queue)) break;
        const songs = parseRemoteSongs(v.queue);
        if (songs.length === 0) break;
        const startIndex =
          typeof v.startIndex === 'number'
            ? Math.max(0, Math.min(v.startIndex, songs.length - 1))
            : 0;
        qm.play(
          songs as unknown as Parameters<typeof qm.play>[0],
          startIndex
        );
        break;
      }
      case 'insertNext': {
        if (!value || typeof value !== 'object') break;
        const songs = parseRemoteSongs([value]);
        const first = songs[0];
        if (!first) break;
        qm.insertNext(first as unknown as Parameters<typeof qm.insertNext>[0]);
        break;
      }
      case 'addToQueue': {
        if (!value || typeof value !== 'object') break;
        const songs = parseRemoteSongs([value]);
        const first = songs[0];
        if (!first) break;
        qm.addToQueue(
          first as unknown as Parameters<typeof qm.addToQueue>[0]
        );
        break;
      }
      default:
        console.log(`[Connect] Comando remoto desconocido: ${dict.action}`);
    }

    // Confirma al controlador el nuevo estado (mirror Swift line 663-667).
    setTimeout(() => this.broadcastPlaybackState(true), 200);
  }

  // ==========================================================================
  // Stale remote watchdog — restaura local si el remote dejó de mandar updates
  // ==========================================================================

  private resetStaleRemoteTimer(): void {
    this.clearStaleRemoteTimer();
    this.staleRemoteTimer = setTimeout(() => {
      if (!player.isRemote) return;
      console.log('[Connect] Stale remote: 30s sin update — restaurando local');
      this.remoteSourceDeviceId = null;
      this.restoreAfterRemoteDisconnect();
    }, 30_000);
  }

  private clearStaleRemoteTimer(): void {
    if (this.staleRemoteTimer) {
      clearTimeout(this.staleRemoteTimer);
      this.staleRemoteTimer = null;
    }
  }

  private clearDropTimer(): void {
    if (this.dropTimer) clearTimeout(this.dropTimer);
    this.dropTimer = null;
  }

  private forgetDevices(): void {
    this.clearDropTimer();
    this.clearStaleRemoteTimer();
    this.remoteSourceDeviceId = null;
    this.connectedDevices = [];
    this.lanDevices = [];
    if (player.isRemote) this.restoreAfterRemoteDisconnect();
  }

  private restoreAfterRemoteDisconnect(): void {
    this.clearStaleRemoteTimer();

    player.isRemote = false;
    // Lo que sonaba era el otro. Si se quedara en «sonando», el estado remoto se
    // descartaría al volver, como si hubiera reproducción local.
    player.isPlaying = audioEngine.isPlaying;
    player.remoteDeviceName = null;
    player.subtitle = null;

    void this.queueManagerLazy().then((qm) => {
      void qm.restoreLastPlayback();
    });
  }

  // ==========================================================================
  // Reconexión — tras un rechazo, al volver la red y al volver a la pestaña
  // ==========================================================================

  private scheduleRetry(): void {
    this.clearRetryTimer();
    if (!this.shouldReconnect || this.loginRefused) return;
    this.retryTimer = setTimeout(() => this.connectNow(), this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, RETRY_MAX_MS);
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private bindNetworkListeners(): void {
    if (this.networkListenersBound) return;
    if (typeof window === 'undefined') return;
    this.networkListenersBound = true;

    window.addEventListener('online', () => this.connectNow());

    // En segundo plano el navegador frena los temporizadores: al volver, ya.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.connectNow();
    });

    window.addEventListener('offline', () => {
      console.log('[Connect] Offline — el socket pausará reintentos');
    });
  }

  // ==========================================================================
  // Lazy QueueManager — evita ciclo de import (queue → connect → queue)
  // ==========================================================================

  private async queueManagerLazy() {
    const mod = await import('$services/QueueManager.svelte');
    return mod.queueManager;
  }

  /** Snapshot sincrónico de la queue para broadcast. Usa import dinámico
      cacheado en una promesa — el primer broadcast tras connect tarda un
      tick en resolver, después es instantáneo. */
  private cachedQueueModule: typeof import('$services/QueueManager.svelte') | null =
    null;

  /** Lee el coverArt id (Subsonic raw, ej. "al-1234") de la canción actual.
      Si el módulo aún no se cargó, devuelve '' y el próximo broadcast lo
      tendrá. Mismo lifecycle que `snapshotQueueForBroadcast`. */
  private currentSongCoverArtId(): string {
    if (!this.cachedQueueModule) {
      void import('$services/QueueManager.svelte').then((m) => {
        this.cachedQueueModule = m;
      });
      return '';
    }
    return this.cachedQueueModule.queueManager.currentSong?.coverArt ?? '';
  }

  private snapshotQueueForBroadcast(): unknown[] {
    // Si todavía no resolvimos el módulo, kickoff y devolvemos []. El próximo
    // broadcast significant change ya tendrá el módulo listo.
    if (!this.cachedQueueModule) {
      void import('$services/QueueManager.svelte').then((m) => {
        this.cachedQueueModule = m;
      });
      return [];
    }
    const qm = this.cachedQueueModule.queueManager;
    return qm.queue.map((s) => ({
      id: s.id,
      trackId: s.id,
      title: s.title,
      artist: s.artist,
      artistId: s.artistId ?? '',
      artists: s.artists ?? [],
      album: s.album ?? '',
      albumId: s.albumId ?? '',
      coverArt: s.coverArt ?? '',
      duration: s.duration,
      metadata: {
        title: s.title,
        artist: s.artist,
        artistId: s.artistId ?? '',
        artists: s.artists ?? [],
        album: s.album ?? '',
        coverArt: s.coverArt ?? '',
        duration: s.duration
      }
    }));
  }

  // ==========================================================================
  // Cleanup
  // ==========================================================================

  private tearDown(): void {
    this.clearStaleRemoteTimer();
    this.clearDropTimer();
    this.clearRetryTimer();
    this.handshake++; // un handshake a medias ya no debe responder
    this.rejectedToken = undefined;
    this.retryDelay = RETRY_MIN_MS;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.hubConnected = false;
    this.connectedDevices = [];
    this.lanDevices = [];
  }
}

export const connectService = new ConnectService();

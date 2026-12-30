import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Auth = (send: (data: { token?: string }) => void) => void;

/** Lo mínimo de socket.io-client: `active` se pierde cuando rechaza el servidor. */
class FakeSocket {
  connected = false;
  active = true;
  handlers = new Map<string, (arg?: unknown) => void>();
  constructor(private auth: Auth) {}
  on(event: string, fn: (arg?: unknown) => void) {
    this.handlers.set(event, fn);
    return this;
  }
  emit() {}
  removeAllListeners() {
    this.handlers.clear();
  }
  disconnect() {
    this.connected = this.active = false;
    return this;
  }
  connect() {
    this.active = true;
    return this;
  }
  /** Un handshake: devuelve el token presentado. */
  async handshake(): Promise<string | undefined> {
    return new Promise((done) => this.auth((data) => done(data.token)));
  }
  accept() {
    this.connected = true;
    this.handlers.get('connect')?.();
  }
  receive(event: string, data: unknown) {
    this.handlers.get(event)?.(data);
  }
  drop() {
    this.connected = false;
    this.handlers.get('disconnect')?.('transport close');
  }
  reject() {
    this.active = false;
    this.handlers.get('connect_error')?.(new Error('Invalid or expired token'));
  }
}

const sockets: FakeSocket[] = [];
vi.mock('socket.io-client', () => ({
  io: (_url: string, opts: { auth: Auth }) => {
    const s = new FakeSocket(opts.auth);
    sockets.push(s);
    return s;
  }
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$lib/audio/AudioEngine.svelte', () => ({ audioEngine: { isPlaying: false } }));
vi.mock('$stores/player.svelte', () => ({ player: { isRemote: false, isPlaying: false } }));

const HOUR = 3_600_000;
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const tokens = (token: string) => ({ token, refreshToken: `${token}-r`, username: 'demo', isAdmin: false, expiresIn: 86_400 });

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url.endsWith(path)).length;

async function setup(expiresAt = Date.now() + HOUR) {
  const { credentials } = await import('$stores/credentials.svelte');
  const { authToken } = await import('$stores/auth-token.svelte');
  const { connectService } = await import('./ConnectService.svelte');
  credentials.set({ serverUrl: 'http://nd', username: 'demo', salt: 's', token: 't' });
  authToken.set({ sessionToken: 'old', refreshToken: 'old-r', expiresAt, isAdmin: false });
  connectService.connect();
  return { authToken, connectService, socket: sockets[0]! };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  sockets.length = 0;
  fetchMock.mockReset();
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k)
  };
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('window', { location: { origin: 'http://web' }, addEventListener: vi.fn() });
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn() });
  vi.stubGlobal('navigator', { onLine: true, userAgent: '' });
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reconexión con el hub', () => {
  it('cada handshake usa el token vigente, no el de la primera conexión', async () => {
    const { authToken, socket } = await setup();
    expect(await socket.handshake()).toBe('old');
    socket.accept();
    authToken.update({ sessionToken: 'new', refreshToken: 'new-r' });
    socket.drop();
    expect(await socket.handshake()).toBe('new');
  });

  it('nunca presenta un token caducado: lo renueva antes', async () => {
    fetchMock.mockResolvedValue(reply(200, tokens('fresh')));
    const { socket } = await setup(Date.now() - 1);
    expect(await socket.handshake()).toBe('fresh');
    expect(calls('/api/auth/refresh')).toBe(1);
    expect(calls('/api/auth/login')).toBe(0);
  });

  it('si el hub lo rechaza, renueva la sesión y reintenta con el mismo socket', async () => {
    fetchMock.mockResolvedValue(reply(200, tokens('fresh')));
    const { connectService, socket } = await setup();
    await socket.handshake();
    socket.reject();
    await vi.advanceTimersByTimeAsync(1000);
    expect(socket.active).toBe(true);
    expect(await socket.handshake()).toBe('fresh');
    socket.accept();
    expect(connectService.hubConnected).toBe(true);
    expect(sockets).toHaveLength(1);
  });

  it('un token rechazado no se vuelve a usar aunque falle la renovación', async () => {
    fetchMock.mockImplementation(async (url) => reply(url.endsWith('/refresh') ? 401 : 503, {}));
    const { socket } = await setup();
    await socket.handshake();
    socket.reject();
    expect(await socket.handshake()).toBeUndefined();
    socket.reject();
    expect(await socket.handshake()).toBeUndefined();
    expect(calls('/api/auth/login')).toBe(2);
  });

  it('con las credenciales rechazadas no insiste: el login tiene límite', async () => {
    fetchMock.mockResolvedValue(reply(401, {}));
    const { socket } = await setup(Date.now() - 1);
    expect(await socket.handshake()).toBeUndefined();
    socket.reject();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(socket.active).toBe(false);
  });
});

describe('cortes de la conexión', () => {
  const phone = { id: 'phone', name: 'iPhone', type: 'hybrid' };
  const playing = { deviceId: 'phone', trackId: 's1', playing: true, position: 3, metadata: { title: 'Una', duration: 60 } };

  async function watchingPhone() {
    const { connectService, socket } = await setup();
    const { player } = await import('$stores/player.svelte');
    vi.doMock('$services/QueueManager.svelte', () => ({ queueManager: { restoreLastPlayback: vi.fn() } }));
    socket.accept();
    socket.receive('devices_list', [phone]);
    socket.receive('playback_state_update', playing);
    expect(player).toMatchObject({ isRemote: true, isPlaying: true });
    return { connectService, socket, player };
  }

  it('un corte breve no cambia lo que se ve', async () => {
    const { connectService, socket, player } = await watchingPhone();
    socket.drop();
    await vi.advanceTimersByTimeAsync(7500);
    expect(connectService.connectedDevices).toHaveLength(1);
    expect(player.isRemote).toBe(true);
    socket.accept();
    socket.receive('devices_list', [phone]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(connectService.connectedDevices).toHaveLength(1);
  });

  it('si no vuelve, suelta el remoto y deja de decir que suena', async () => {
    const { connectService, socket, player } = await watchingPhone();
    socket.drop();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(connectService.connectedDevices).toHaveLength(0);
    expect(player).toMatchObject({ isRemote: false, isPlaying: false });
    // Y al volver se engancha otra vez.
    socket.accept();
    socket.receive('devices_list', [phone]);
    socket.receive('playback_state_update', playing);
    expect(player.isRemote).toBe(true);
  });
});

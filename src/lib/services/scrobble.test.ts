import { afterEach, expect, it, vi } from 'vitest';
import { authToken } from '$stores/auth-token.svelte';
import { recordScrobble } from './scrobble';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

afterEach(() => vi.unstubAllGlobals());

it('el scrobble por REST va a su ruta y con sesión', async () => {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () => new Response('{"success":true}', { status: 201 })
  );
  vi.stubGlobal('fetch', fetchMock);
  authToken.set({ sessionToken: 'abc', refreshToken: 'r', expiresAt: Date.now() + 1000, isAdmin: false });

  const ok = await recordScrobble({ username: 'demo', songId: '1', title: 'a', artist: 'b', album: 'c', duration: 200, playedAt: '2026-01-01T00:00:00Z' });

  expect(ok).toBe(true);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toMatch(/\/api\/scrobble\/scrobble$/);
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer abc');
});

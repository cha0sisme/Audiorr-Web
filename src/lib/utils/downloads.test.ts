import { describe, expect, it } from 'vitest';
import { DownloadsPageSchema, type Download } from '$types/downloads';
import { clock } from './bots';
import { downloadsSummary, downloadView, pollEvery, previewText } from './downloads';

const now = new Date(2027, 0, 2, 15, 0);
const at = (h: number, day = 2) => new Date(2027, 0, day, h, 40).toISOString();
const item = (over: Partial<Download> = {}): Download => ({
  id: 1, kind: 'song', artist: 'Rosalía', title: 'Despechá', cover: null, wanted: 'mp3', status: 'queued', detail: 'En cola',
  progress: 0, nextAt: at(14), inLibrary: false, source: null, tries: 0, updatedAt: at(14), ...over
});
const label = (over: Partial<Download>) => downloadView(item(over), now).label;
const page = (items: Download[], over = {}) => ({ configured: true, paused: false, total: items.length, items, ...over });

describe('downloadView', () => {
  it('distingue el turno de la espera a otro intento', () => {
    expect(downloadView(item(), now)).toMatchObject({ label: 'En cola', detail: '', actions: ['cancel'] });
    expect(downloadView(item({ nextAt: at(18), tries: 1 }), now)).toMatchObject({ label: 'Reintento: hoy, 18:40', actions: ['now', 'cancel'] });
    expect(label({ nextAt: at(3, 3), tries: 2 })).toBe(`Reintento: mañana, ${clock(at(3, 3))}`);
  });
  it('no dice 100 % hasta que acaba', () => {
    expect(downloadView(item({ status: 'downloading', progress: 0.999 }), now)).toMatchObject({ label: 'Descargando 99 %', percent: 99 });
  });
  it('redondea el porcentaje', () => {
    expect(label({ status: 'downloading', progress: 0.58 })).toBe('Descargando 58 %');
  });
  it('descargado no es lo mismo que en la biblioteca', () => {
    expect(downloadView(item({ status: 'done', detail: 'MP3 320' }), now)).toMatchObject({ label: 'Descargada', detail: 'MP3 320. Falta pasarla a la biblioteca.' });
    expect(downloadView(item({ status: 'done', detail: 'MP3 320', inLibrary: null }), now).detail).toBe('MP3 320.');
    expect(label({ status: 'done', inLibrary: true })).toBe('En tu biblioteca');
    expect(label({ status: 'done', kind: 'album' })).toBe('Descargado');
  });
  it('ofrece la salida de cada final', () => {
    expect(downloadView(item({ status: 'owned' }), now).actions).toEqual(['again']);
    expect(downloadView(item({ status: 'not_found' }), now)).toMatchObject({ tone: 'warn', actions: ['retry'] });
    expect(downloadView(item({ status: 'canceled' }), now).actions).toEqual(['retry']);
  });
});

describe('pollEvery', () => {
  it('solo pregunta mientras hay algo en marcha', () => {
    expect(pollEvery([item({ status: 'done' }), null], now)).toBe(false);
    expect(pollEvery([item({ status: 'downloading' })], now)).toBe(10_000);
    expect(pollEvery([item()], now)).toBe(10_000);
    expect(pollEvery([item({ nextAt: at(18), tries: 1 })], now)).toBe(60_000);
  });
});

describe('downloadsSummary', () => {
  it('cuenta lo que baja aunque esté en pausa', () => {
    const items = [item({ status: 'downloading' }), item({ status: 'downloading' }), item()];
    expect(downloadsSummary(page(items, { paused: true }))).toEqual({ tone: 'running', label: 'Descargando 2', detail: '1 en cola.' });
    expect(downloadsSummary(page([item()], { paused: true })).label).toBe('En pausa');
    expect(downloadsSummary(page([])).label).toBe('En espera');
    expect(downloadsSummary(page([], { configured: false })).label).toBe('Sin configurar');
  });
});

describe('previewText', () => {
  const p = { kind: 'song' as const, artist: '', title: '', cover: null, wanted: 'mp3' as const, owned: false, found: 0, nearest: null, candidates: [] };
  it('explica lo mejor o lo que falta', () => {
    expect(previewText({ ...p, found: 1, candidates: [{ quality: 'MP3 320', edition: 'Single', tracks: 1 }] })).toBe('MP3 320, versión single. 1 copia encontrada.');
    expect(previewText({ ...p, kind: 'album', nearest: { have: 9, total: 12 } })).toContain('9 de 12');
    expect(previewText(p)).toBe('Nadie conectado lo comparte en MP3 ahora mismo.');
  });
});

it('acepta la respuesta del backend, con sus campos de más', () => {
  const raw = { ...item({ status: 'downloading' }), confirmedBy: ['deezer'], by: 'admin', createdAt: at(14), source: { username: 'u', folder: 'f', quality: 'MP3 320', edition: 'Single', tracks: 1, size: 9, startedAt: 1, bytes: 2 } };
  expect(DownloadsPageSchema.parse(page([raw])).items[0]).not.toHaveProperty('by');
});

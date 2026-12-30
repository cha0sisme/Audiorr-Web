import { describe, expect, it } from 'vitest';
import {
  botReason,
  botsLoadError,
  botView,
  changedFields,
  correctionProblem,
  duoProblem,
  fixResult,
  groupLog,
  inWindow,
  looksSame,
  lastRunText,
  settingsProblem
} from './bots';
import type { BotStatus, LogEntry } from '$types/bots';

const noon = new Date('2026-12-30T11:00:00Z');
const bot = (over: Partial<BotStatus> = {}): BotStatus => ({
  id: 'artists',
  label: 'Artistas',
  state: 'idle',
  config: { enabled: true, activeWindow: { start: '08:00', end: '23:30', tz: 'Europe/Madrid' }, maxPerRun: 50 },
  lastRun: null,
  breaker: { open: false, openedUntil: null, consecutiveFailures: 0 },
  ...over
});
const off = { ...bot().config, enabled: false };
const run = { startedAt: null, finishedAt: null, processed: 0, computed: 0, skipped: 0, errors: 0, capReached: false };
const view = (b: BotStatus, killAll = false, others: BotStatus[] = []) => botView(b, { killAll, bots: [b, ...others] }, noon);

describe('estado de un bot', () => {
  it('lo que pasa ahora manda sobre lo demás', () => {
    expect(view(bot({ state: 'running', config: off }), true).label).toBe('Trabajando');
    expect(view(bot({ state: 'running', waitingFor: 'cpu_busy' }))).toMatchObject({ label: 'Esperando', tone: 'idle' });
    expect(view(bot({ config: off }), true).label).toBe('Apagado');
    expect(view(bot(), true)).toMatchObject({ label: 'Frenado', canRun: false });
  });
  it('fuera de horario dice cuándo empieza', () => {
    const night = new Date('2026-12-30T02:00:00Z');
    expect(botView(bot(), { killAll: false, bots: [] }, night)).toMatchObject({ label: 'Fuera de horario', detail: 'Empieza a las 08:00.' });
  });
  it('de uno en uno: con otro trabajando no se puede lanzar', () => {
    const v = view(bot(), false, [bot({ id: 'playlist-analysis', state: 'running' })]);
    expect(v).toMatchObject({ canRun: false });
    expect(v.detail).toContain('Análisis');
    expect(view(bot()).canRun).toBe(true);
  });
  it('un horario puede cruzar la medianoche', () => {
    const w = { start: '22:00', end: '06:00', tz: 'Europe/Madrid' };
    expect(inWindow(w, new Date('2026-12-30T23:30:00Z'))).toBe(true);
    expect(inWindow(w, noon)).toBe(false);
  });
});

describe('códigos', () => {
  it('nunca salen crudos', () => {
    expect(botReason('other_bot_running:explicit')).toBe('Está trabajando Explícitas.');
    expect(botReason('server_busy:hot')).toContain('caliente');
    expect(botReason('server_busy:nuevo')).not.toContain('nuevo');
    expect(botReason('codigo_nuevo')).toBe('No ha podido seguir.');
  });
  it('última pasada', () => {
    expect(lastRunText(bot())).toContain('ninguna pasada');
    expect(lastRunText(bot({ lastRun: run }))).toBe('Nada que hacer.');
    expect(lastRunText(bot({ lastRun: { ...run, computed: 1, errors: 2, stoppedReason: 'cap_reached', capReached: true } }))).toBe(
      '1 canción cambiada y 2 fallos. Llegó a su tope. Sigue en la próxima.'
    );
  });
  it('un 404 es un backend sin actualizar', () => {
    expect(botsLoadError({ status: 404 }, 'x')).toContain('todavía no incluye');
    expect(botsLoadError({ status: 500 }, 'x')).toBe('x');
  });
});

it('los ajustes se validan aquí', () => {
  const ok = { start: '08:00', end: '23:30', max: '25', capped: true };
  expect(settingsProblem(ok)).toBeNull();
  for (const max of ['0', '', '-3', '2.5', 'x']) expect(settingsProblem({ ...ok, max })).toContain('tope');
  expect(settingsProblem({ ...ok, max: '0', capped: false })).toBeNull();
  expect(settingsProblem({ ...ok, end: '08:00' })).toContain('misma hora');
});

describe('registro', () => {
  const entry = (id: number, over: Partial<LogEntry> = {}): LogEntry => ({
    id,
    at: '2026-12-30T12:00:00',
    bot: 'artists',
    kind: 'change',
    song: null,
    fields: [],
    text: 'Motivo',
    ok: true,
    canUndo: true,
    undoneAt: null,
    ...over
  });
  const sizes = (list: LogEntry[]) => groupLog(list).map((d) => d.blocks.map((b) => b.entries.length));

  it('junta las seguidas que cuentan lo mismo, desde tres', () => {
    expect(sizes([entry(5), entry(4), entry(3)])).toEqual([[3]]);
    expect(sizes([entry(5), entry(4), entry(3, { text: 'Otro' })])).toEqual([[1, 1, 1]]);
    expect(sizes([entry(5), entry(4), entry(3), entry(2, { ok: false })])).toEqual([[3, 1]]);
  });
  it('no mezcla días ni repite las de dos páginas', () => {
    const before = { at: '2026-12-29T12:00:00' };
    expect(sizes([entry(5), entry(4), entry(4), entry(3, before), entry(2, before)])).toEqual([[1, 1], [1, 1]]);
  });
  it('solo enseña lo que cambió, y aparta lo técnico', () => {
    const f = (field: string, before: string[] | null, after: string[], technical = false) => ({ field, label: field, before, after, technical });
    const r = changedFields(entry(1, { fields: [f('a', ['x'], ['x']), f('b', [], ['y']), f('c', null, ['id'], true)] }));
    expect(r.shown.map((x) => x.field)).toEqual(['b']);
    expect(r.technical.map((x) => x.field)).toEqual(['c']);
  });
});

describe('artistas', () => {
  it('señala a quién se añade', () => {
    expect(fixResult({ before: ['Rosalía'], after: ['Rosalía', 'Travis Scott'] })).toEqual([
      { name: 'Rosalía', added: false },
      { name: 'Travis Scott', added: true }
    ]);
  });
  it('no deja aceptar una corrección vacía, repetida o igual que ahora', () => {
    const fix = { before: ['AC/DC'] };
    expect(correctionProblem(fix, ['AC', 'DC'])).toBeNull();
    expect(correctionProblem(fix, ['AC', ' '])).toContain('Escribe');
    expect(correctionProblem(fix, ['AC', 'AC '])).toContain('repetido');
    expect(correctionProblem(fix, [' AC/DC'])).toContain('igual');
  });
  it('avisa de las grafías que se ven iguales', () => {
    expect(looksSame('JAY\u2010Z', 'JAY-Z')).toBe(true);
    expect(looksSame('Beyonce', 'Beyoncé')).toBe(false);
    expect(looksSame('JAY-Z', 'JAY-Z')).toBe(false);
  });
  it('un dúo son dos', () => {
    expect(duoProblem('Ca7riel & Paco Amoroso', ['Ca7riel', 'Paco Amoroso'])).toBeNull();
    expect(duoProblem('X', ['Ca7riel', ''])).toContain('dos');
    expect(duoProblem(' ', ['a', 'b'])).toContain('nombre');
  });
});

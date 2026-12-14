import { describe, expect, it, vi } from 'vitest';
import { claimExclusiveOverlay } from './exclusive-overlay';

describe('claimExclusiveOverlay', () => {
  it('cierra el overlay anterior al abrir uno nuevo', () => {
    const a = vi.fn();
    const b = vi.fn();
    const releaseA = claimExclusiveOverlay(a);
    claimExclusiveOverlay(b);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
    // Liberar A cuando ya no es el activo no debe desregistrar a B.
    releaseA();
    const c = vi.fn();
    claimExclusiveOverlay(c);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('tras liberar, el siguiente no cierra a nadie', () => {
    const a = vi.fn();
    const release = claimExclusiveOverlay(a);
    release();
    claimExclusiveOverlay(vi.fn());
    expect(a).not.toHaveBeenCalled();
  });
});

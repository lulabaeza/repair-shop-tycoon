import { describe, expect, it, vi } from 'vitest';
import { Tweener } from '../src/render/tween';

describe('Tweener', () => {
  it('drops a tween that throws and keeps the others running', async () => {
    const tw = new Tweener();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let ok = 0;
    const bad = tw.to({ duration: 100, update: () => {
      throw new Error('destroyed sprite');
    } });
    const good = tw.to({ duration: 100, update: (t) => (ok = t) });
    tw.tick(50);
    tw.tick(60);
    await bad;
    await good;
    expect(ok).toBe(1);
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
});

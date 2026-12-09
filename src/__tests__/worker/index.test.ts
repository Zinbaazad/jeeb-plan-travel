import { describe, expect, it, vi } from 'vitest';
import { createWorker, runWorker } from '@/worker/index';

describe('worker queue lifecycle', () => {
  it('refuses to install a missing queue schema', async () => {
    const queries: string[] = [];
    const boss = createWorker({
      async executeSql(text) {
        queries.push(text);
        return { rows: [{ name: null }] };
      },
    });

    await expect(boss.start()).rejects.toThrow('pg-boss is not installed');
    await boss.stop({ graceful: false });
    expect(queries.length).toBeGreaterThan(0);
    expect(queries.every((query) => query.trimStart().startsWith('SELECT'))).toBe(true);
  });

  it('drains once after shutdown is requested', async () => {
    const boss = createWorker({ executeSql: async () => ({ rows: [] }) });
    const start = vi.spyOn(boss, 'start').mockResolvedValue(boss);
    const stop = vi.spyOn(boss, 'stop').mockResolvedValue();
    const shutdown = new AbortController();
    const ready = Promise.withResolvers<void>();

    const running = runWorker(boss, shutdown.signal, ready.resolve);
    await ready.promise;
    expect(start).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();

    shutdown.abort();
    shutdown.abort();
    await running;

    expect(stop).toHaveBeenCalledExactlyOnceWith({ graceful: true, timeout: 10_000 });
  });

  it('cleans up after failed startup and never reports ready', async () => {
    const boss = createWorker({ executeSql: async () => ({ rows: [] }) });
    const startupError = new Error('test startup failure');
    vi.spyOn(boss, 'start').mockRejectedValue(startupError);
    const stop = vi.spyOn(boss, 'stop').mockResolvedValue();
    const ready = vi.fn();

    await expect(runWorker(boss, new AbortController().signal, ready)).rejects.toBe(startupError);

    expect(ready).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledOnce();
  });
});

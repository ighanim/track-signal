import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConnectivityService } from './ConnectivityService';

describe('ConnectivityService', () => {
  let service: ConnectivityService;
  let eventListeners: Record<string, Set<EventListener>>;

  beforeEach(() => {
    vi.useFakeTimers();

    // Mock navigator.onLine
    vi.stubGlobal('navigator', { onLine: true });

    // Mock window event listeners
    eventListeners = { online: new Set(), offline: new Set() };

    vi.stubGlobal('window', {
      addEventListener: (event: string, handler: EventListener) => {
        if (eventListeners[event]) eventListeners[event].add(handler);
      },
      removeEventListener: (event: string, handler: EventListener) => {
        if (eventListeners[event]) eventListeners[event].delete(handler);
      },
      dispatchEvent: (event: { type: string }) => {
        const handlers = eventListeners[event.type];
        if (handlers) handlers.forEach((h) => h(event as unknown as Event));
      },
    });

    service = new ConnectivityService();
  });

  afterEach(() => {
    service.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function dispatchEvent(type: 'online' | 'offline') {
    const handlers = eventListeners[type];
    if (handlers) handlers.forEach((h) => h({ type } as unknown as Event));
  }

  it('should return true for isOnline by default', () => {
    expect(service.isOnline()).toBe(true);
  });

  it('should notify callbacks when going offline', () => {
    const callback = vi.fn();
    service.onStatusChange(callback);
    service.startMonitoring();

    dispatchEvent('offline');

    expect(callback).toHaveBeenCalledWith(false);
    expect(service.isOnline()).toBe(false);
  });

  it('should notify callbacks when coming back online', () => {
    const callback = vi.fn();
    service.onStatusChange(callback);
    service.startMonitoring();

    dispatchEvent('offline');
    dispatchEvent('online');

    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenLastCalledWith(true);
    expect(service.isOnline()).toBe(true);
  });

  it('should not notify if status does not change', () => {
    const callback = vi.fn();
    service.onStatusChange(callback);
    service.startMonitoring();

    // Already online, dispatching online again should not trigger
    dispatchEvent('online');

    expect(callback).not.toHaveBeenCalled();
  });

  it('should stop listening to events after stopMonitoring', () => {
    const callback = vi.fn();
    service.onStatusChange(callback);
    service.startMonitoring();
    service.stopMonitoring();

    dispatchEvent('offline');

    expect(callback).not.toHaveBeenCalled();
  });

  it('should clear callbacks on destroy', () => {
    const callback = vi.fn();
    service.onStatusChange(callback);
    service.destroy();

    // Re-start monitoring to verify callbacks are gone
    service.startMonitoring();
    dispatchEvent('offline');

    expect(callback).not.toHaveBeenCalled();
  });

  it('should perform health check on interval and set offline on fetch failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    service.startMonitoring();

    await vi.advanceTimersByTimeAsync(30000);

    expect(service.isOnline()).toBe(false);
  });

  it('should set online to true when health check succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));

    service.startMonitoring();
    // Go offline first
    dispatchEvent('offline');
    expect(service.isOnline()).toBe(false);

    // Advance past the health check interval
    await vi.advanceTimersByTimeAsync(30000);

    expect(service.isOnline()).toBe(true);
  });

  it('should set online to false when health check returns non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));

    service.startMonitoring();

    await vi.advanceTimersByTimeAsync(30000);

    expect(service.isOnline()).toBe(false);
  });

  it('should use HEAD method and abort signal for health check', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', mockFetch);

    service.startMonitoring();
    dispatchEvent('offline');

    await vi.advanceTimersByTimeAsync(30000);

    expect(mockFetch).toHaveBeenCalledWith('/api/health', expect.objectContaining({
      method: 'HEAD',
      signal: expect.any(AbortSignal),
    }));
  });
});

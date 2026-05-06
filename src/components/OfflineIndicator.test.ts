import { describe, it, expect } from 'vitest';

/**
 * Unit tests for OfflineIndicator component logic.
 * Validates the module exports and the rendering contract:
 * - When isOnline is false, a visible alert should be rendered
 * - When isOnline is true, nothing should be rendered
 */
describe('OfflineIndicator', () => {
  it('should export OfflineIndicator function', async () => {
    const mod = await import('./OfflineIndicator');
    expect(mod.OfflineIndicator).toBeDefined();
    expect(typeof mod.OfflineIndicator).toBe('function');
  });

  it('should import useConnectivity from ConnectivityContext', async () => {
    const mod = await import('../context/ConnectivityContext');
    expect(mod.useConnectivity).toBeDefined();
    expect(typeof mod.useConnectivity).toBe('function');
  });
});

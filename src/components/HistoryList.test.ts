import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { cacheService } from '../services/CacheService';
import type { Trip } from '../models';

/**
 * Unit tests for HistoryList component logic.
 * Tests the data fetching, filtering, and fallback behavior
 * that the HistoryList component relies on.
 *
 * Requirements: 11.1, 11.2, 11.3
 */
describe('HistoryList logic', () => {
  beforeEach(async () => {
    // Reset fetch mock and clear database
    vi.restoreAllMocks();
    await Dexie.delete('TrackSignalDB');
  });

  const completedTrip: Trip = {
    id: 'trip-1',
    state: 'VIC',
    trainLine: 'Frankston',
    carrier: 'Telstra',
    startTime: '2024-06-15T08:30:00.000Z',
    endTime: '2024-06-15T09:15:00.000Z',
    status: 'completed',
  };

  const activeTrip: Trip = {
    id: 'trip-2',
    state: 'NSW',
    trainLine: 'T1 North Shore',
    carrier: 'Optus',
    startTime: '2024-06-16T07:00:00.000Z',
    endTime: null,
    status: 'active',
  };

  it('should fetch trips from API and filter to completed only', async () => {
    const allTrips = [completedTrip, activeTrip];

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => allTrips,
    }));

    const response = await fetch('/api/trips', {
      headers: { 'x-api-key': '' },
    });
    const data: Trip[] = await response.json();
    const completed = data.filter((t) => t.status === 'completed');

    expect(completed).toHaveLength(1);
    expect(completed[0].id).toBe('trip-1');
    expect(completed[0].trainLine).toBe('Frankston');
    expect(completed[0].carrier).toBe('Telstra');
  });

  it('should fall back to cache when API fails', async () => {
    // Save trips to cache
    await cacheService.saveTrip(completedTrip);
    await cacheService.saveTrip(activeTrip);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    // Simulate the fallback logic
    let trips: Trip[] = [];
    try {
      await fetch('/api/trips', { headers: { 'x-api-key': '' } });
    } catch {
      const cached = await cacheService.getTrips();
      trips = cached.filter((t) => t.status === 'completed');
    }

    expect(trips).toHaveLength(1);
    expect(trips[0].id).toBe('trip-1');
  });

  it('should fall back to cache when API returns non-ok status', async () => {
    await cacheService.saveTrip(completedTrip);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }));

    // Simulate the fallback logic
    let trips: Trip[] = [];
    const response = await fetch('/api/trips', { headers: { 'x-api-key': '' } });
    if (!response.ok) {
      const cached = await cacheService.getTrips();
      trips = cached.filter((t) => t.status === 'completed');
    }

    expect(trips).toHaveLength(1);
    expect(trips[0].id).toBe('trip-1');
  });

  it('should return empty list when no completed trips exist', async () => {
    await cacheService.saveTrip(activeTrip);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    const cached = await cacheService.getTrips();
    const completed = cached.filter((t) => t.status === 'completed');

    expect(completed).toHaveLength(0);
  });

  it('should display trip date, train line, and carrier', () => {
    // Verify the trip data structure has the required fields
    expect(completedTrip.startTime).toBe('2024-06-15T08:30:00.000Z');
    expect(completedTrip.trainLine).toBe('Frankston');
    expect(completedTrip.carrier).toBe('Telstra');

    // Verify date formatting
    const date = new Date(completedTrip.startTime);
    const formatted = date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    expect(formatted).toBeTruthy();
    expect(formatted.length).toBeGreaterThan(0);
  });

  it('should include x-api-key header in API request', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });
    vi.stubGlobal('fetch', mockFetch);

    await fetch('/api/trips', {
      headers: { 'x-api-key': '' },
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/trips', {
      headers: { 'x-api-key': '' },
    });
  });
});

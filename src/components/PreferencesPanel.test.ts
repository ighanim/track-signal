import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { preferencesService, AUSTRALIAN_STATES, CARRIERS } from '../services/PreferencesService';
import type { Preferences } from '../models';

/**
 * Unit tests for PreferencesPanel logic.
 * These test the service interactions that the component relies on,
 * verifying the data flow that the PreferencesPanel component orchestrates.
 */
describe('PreferencesPanel logic', () => {
  beforeEach(async () => {
    // Clear preferences before each test
    await preferencesService.savePreferences({ state: null, trainLine: null, carrier: null });
  });

  it('should have all Australian states available', () => {
    expect(AUSTRALIAN_STATES).toContain('VIC');
    expect(AUSTRALIAN_STATES).toContain('NSW');
    expect(AUSTRALIAN_STATES).toContain('QLD');
    expect(AUSTRALIAN_STATES).toContain('SA');
    expect(AUSTRALIAN_STATES).toContain('WA');
    expect(AUSTRALIAN_STATES).toContain('TAS');
    expect(AUSTRALIAN_STATES).toContain('NT');
    expect(AUSTRALIAN_STATES).toContain('ACT');
  });

  it('should have all carriers available', () => {
    expect(CARRIERS).toContain('Telstra');
    expect(CARRIERS).toContain('Optus');
    expect(CARRIERS).toContain('Vodafone');
    expect(CARRIERS).toContain('TPG');
  });

  it('should return train lines for a state with lines', () => {
    const lines = preferencesService.getTrainLinesForState('VIC');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines).toContain('Frankston');
  });

  it('should return empty array for states with no train lines', () => {
    const tasLines = preferencesService.getTrainLinesForState('TAS');
    expect(tasLines).toEqual([]);

    const ntLines = preferencesService.getTrainLinesForState('NT');
    expect(ntLines).toEqual([]);

    const actLines = preferencesService.getTrainLinesForState('ACT');
    expect(actLines).toEqual([]);
  });

  it('should return empty array for unknown state', () => {
    const lines = preferencesService.getTrainLinesForState('UNKNOWN');
    expect(lines).toEqual([]);
  });

  it('should persist and restore preferences', async () => {
    const prefs: Preferences = { state: 'VIC', trainLine: 'Frankston', carrier: 'Telstra' };
    await preferencesService.savePreferences(prefs);

    const loaded = await preferencesService.loadPreferences();
    expect(loaded).toEqual(prefs);
  });

  it('should handle state change clearing invalid train line', async () => {
    // Simulate: user selects VIC + Frankston, then switches to NSW
    const prefs: Preferences = { state: 'VIC', trainLine: 'Frankston', carrier: 'Telstra' };
    await preferencesService.savePreferences(prefs);

    // When state changes to NSW, Frankston is not in NSW lines
    const nswLines = preferencesService.getTrainLinesForState('NSW');
    expect(nswLines).not.toContain('Frankston');

    // Component logic: if trainLine not in new lines, clear it
    const newTrainLine = nswLines.includes(prefs.trainLine!) ? prefs.trainLine : null;
    expect(newTrainLine).toBeNull();
  });

  it('should filter train lines by selected state', () => {
    const vicLines = preferencesService.getTrainLinesForState('VIC');
    const nswLines = preferencesService.getTrainLinesForState('NSW');

    // VIC and NSW should have different train lines
    expect(vicLines).not.toEqual(nswLines);

    // NSW lines should start with T prefix
    expect(nswLines.every(line => line.startsWith('T'))).toBe(true);
  });

  it('should persist preferences with null values', async () => {
    const prefs: Preferences = { state: 'VIC', trainLine: null, carrier: null };
    await preferencesService.savePreferences(prefs);

    const loaded = await preferencesService.loadPreferences();
    expect(loaded).toEqual(prefs);
  });
});

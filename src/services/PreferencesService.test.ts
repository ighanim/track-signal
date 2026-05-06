import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {
  PreferencesService,
  AUSTRALIAN_STATES,
  CARRIERS,
  TRAIN_LINES,
  preferencesService,
} from './PreferencesService';

describe('PreferencesService', () => {
  let service: PreferencesService;

  beforeEach(async () => {
    await Dexie.delete('TrackSignalDB');
    service = new PreferencesService();
  });

  describe('AUSTRALIAN_STATES', () => {
    it('should contain all 8 Australian states and territories', () => {
      expect(AUSTRALIAN_STATES).toHaveLength(8);
      expect(AUSTRALIAN_STATES).toContain('VIC');
      expect(AUSTRALIAN_STATES).toContain('NSW');
      expect(AUSTRALIAN_STATES).toContain('QLD');
      expect(AUSTRALIAN_STATES).toContain('SA');
      expect(AUSTRALIAN_STATES).toContain('WA');
      expect(AUSTRALIAN_STATES).toContain('TAS');
      expect(AUSTRALIAN_STATES).toContain('NT');
      expect(AUSTRALIAN_STATES).toContain('ACT');
    });
  });

  describe('CARRIERS', () => {
    it('should contain Telstra, Optus, Vodafone, and TPG', () => {
      expect(CARRIERS).toHaveLength(4);
      expect(CARRIERS).toContain('Telstra');
      expect(CARRIERS).toContain('Optus');
      expect(CARRIERS).toContain('Vodafone');
      expect(CARRIERS).toContain('TPG');
    });
  });

  describe('TRAIN_LINES', () => {
    it('should have entries for all states', () => {
      for (const state of AUSTRALIAN_STATES) {
        expect(TRAIN_LINES).toHaveProperty(state);
      }
    });

    it('should have train lines for VIC', () => {
      expect(TRAIN_LINES.VIC.length).toBeGreaterThan(0);
      expect(TRAIN_LINES.VIC).toContain('Frankston');
      expect(TRAIN_LINES.VIC).toContain('Cranbourne');
    });

    it('should have train lines for NSW', () => {
      expect(TRAIN_LINES.NSW.length).toBeGreaterThan(0);
      expect(TRAIN_LINES.NSW).toContain('T1 North Shore');
    });

    it('should have empty arrays for TAS, NT, and ACT', () => {
      expect(TRAIN_LINES.TAS).toEqual([]);
      expect(TRAIN_LINES.NT).toEqual([]);
      expect(TRAIN_LINES.ACT).toEqual([]);
    });
  });

  describe('getTrainLinesForState', () => {
    it('should return train lines for a valid state', () => {
      const lines = service.getTrainLinesForState('VIC');
      expect(lines).toEqual(TRAIN_LINES.VIC);
    });

    it('should return empty array for states with no train lines', () => {
      expect(service.getTrainLinesForState('TAS')).toEqual([]);
      expect(service.getTrainLinesForState('NT')).toEqual([]);
      expect(service.getTrainLinesForState('ACT')).toEqual([]);
    });

    it('should return empty array for unknown state', () => {
      expect(service.getTrainLinesForState('UNKNOWN')).toEqual([]);
    });
  });

  describe('savePreferences and loadPreferences', () => {
    it('should save and load preferences', async () => {
      const prefs = { state: 'VIC', trainLine: 'Frankston', carrier: 'Telstra' };
      await service.savePreferences(prefs);
      const loaded = await service.loadPreferences();
      expect(loaded).toEqual(prefs);
    });

    it('should return undefined when no preferences saved', async () => {
      const loaded = await service.loadPreferences();
      expect(loaded).toBeUndefined();
    });

    it('should overwrite previous preferences', async () => {
      await service.savePreferences({ state: 'VIC', trainLine: 'Frankston', carrier: 'Telstra' });
      await service.savePreferences({ state: 'NSW', trainLine: 'T1 North Shore', carrier: 'Optus' });
      const loaded = await service.loadPreferences();
      expect(loaded).toEqual({ state: 'NSW', trainLine: 'T1 North Shore', carrier: 'Optus' });
    });
  });

  describe('singleton export', () => {
    it('should export a singleton instance', () => {
      expect(preferencesService).toBeInstanceOf(PreferencesService);
    });
  });
});

import type { Preferences } from '../models';
import { cacheService } from './CacheService';

export const AUSTRALIAN_STATES = [
  'VIC',
  'NSW',
  'QLD',
  'SA',
  'WA',
  'TAS',
  'NT',
  'ACT',
] as const;

export const CARRIERS = ['Telstra', 'Optus', 'Vodafone', 'TPG'] as const;

export const TRAIN_LINES: Record<string, string[]> = {
  VIC: [
    'Frankston',
    'Cranbourne',
    'Pakenham',
    'Sandringham',
    'Werribee',
    'Williamstown',
    'Sunbury',
    'Craigieburn',
    'Upfield',
    'Mernda',
    'Hurstbridge',
    'Alamein',
    'Belgrave',
    'Lilydale',
    'Glen Waverley',
  ],
  NSW: [
    'T1 North Shore',
    'T2 Inner West',
    'T3 Bankstown',
    'T4 Eastern Suburbs',
    'T5 Cumberland',
    'T7 Olympic Park',
    'T8 Airport',
    'T9 Northern',
  ],
  QLD: [
    'Ferny Grove',
    'Beenleigh',
    'Gold Coast',
    'Caboolture',
    'Sunshine Coast',
    'Redcliffe Peninsula',
    'Springfield',
  ],
  SA: ['Seaford', 'Flinders', 'Tonsley', 'Belair', 'Gawler', 'Outer Harbor'],
  WA: [
    'Joondalup',
    'Mandurah',
    'Armadale',
    'Midland',
    'Fremantle',
    'Ellenbrook',
  ],
  TAS: [],
  NT: [],
  ACT: [],
};

export class PreferencesService {
  async savePreferences(prefs: Preferences): Promise<void> {
    await cacheService.savePreferences(prefs);
  }

  async loadPreferences(): Promise<Preferences | undefined> {
    return cacheService.loadPreferences();
  }

  getTrainLinesForState(state: string): string[] {
    return TRAIN_LINES[state] ?? [];
  }
}

export const preferencesService = new PreferencesService();

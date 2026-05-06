import { SignalMeasurement } from './SignalMeasurement';

export interface CachedMeasurement extends SignalMeasurement {
  synced: boolean;
}

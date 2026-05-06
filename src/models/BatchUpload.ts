import { SignalMeasurement } from './SignalMeasurement';
import { Trip } from './Trip';

export interface BatchUploadRequest {
  tripId: string;
  tripMetadata: Trip;
  measurements: SignalMeasurement[];
}

export interface BatchUploadResponse {
  success: boolean;
  syncedCount: number;
  errors?: string[];
}

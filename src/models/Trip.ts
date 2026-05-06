export interface Trip {
  id: string;               // UUID
  state: string;
  trainLine: string;
  carrier: string;
  startTime: string;        // ISO 8601
  endTime: string | null;   // ISO 8601, null while active
  status: 'active' | 'completed';
}

import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';

// Inline types (Lambda doesn't share frontend models)
interface SignalMeasurement {
  id: string;
  tripId: string;
  timestamp: string;
  latitude: number | null;
  longitude: number | null;
  locationUnavailable: boolean;
  uploadSpeed: number;
  downloadSpeed: number;
  latency: number;
  signalStrength: number;
  aggregateScore: number;
  isBlindSpot: boolean;
}

interface TripMetadata {
  id: string;
  state: string;
  trainLine: string;
  carrier: string;
  startTime: string;
  endTime: string | null;
  status: 'active' | 'completed';
}

interface BatchUploadRequest {
  tripId: string;
  tripMetadata: TripMetadata;
  measurements: SignalMeasurement[];
}

interface BatchUploadResponse {
  success: boolean;
  syncedCount?: number;
  errors?: string[];
}

const MAX_BATCH_SIZE = 50;
const DYNAMO_BATCH_LIMIT = 25;

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

function response(statusCode: number, body: BatchUploadResponse): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,X-Api-Key,x-api-key',
    },
    body: JSON.stringify(body),
  };
}

function validatePayload(payload: unknown): payload is BatchUploadRequest {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;

  if (typeof p.tripId !== 'string' || !p.tripId) return false;
  if (!p.tripMetadata || typeof p.tripMetadata !== 'object') return false;
  if (!Array.isArray(p.measurements)) return false;

  const meta = p.tripMetadata as Record<string, unknown>;
  if (typeof meta.id !== 'string') return false;
  if (typeof meta.state !== 'string') return false;
  if (typeof meta.trainLine !== 'string') return false;
  if (typeof meta.carrier !== 'string') return false;
  if (typeof meta.startTime !== 'string') return false;

  return true;
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const tableName = process.env.TABLE_NAME;
  if (!tableName) {
    console.error('TABLE_NAME environment variable not set');
    return response(503, { success: false, errors: ['Service temporarily unavailable'] });
  }

  // Defense-in-depth API key check (API Gateway handles primary auth)
  const apiKey = event.headers?.['x-api-key'] || event.headers?.['X-Api-Key'];
  if (!apiKey) {
    return response(401, { success: false, errors: ['Missing API key'] });
  }

  // Parse request body
  let payload: unknown;
  try {
    payload = JSON.parse(event.body || '');
  } catch {
    return response(400, { success: false, errors: ['Invalid payload'] });
  }

  // Validate payload structure
  if (!validatePayload(payload)) {
    return response(400, { success: false, errors: ['Invalid payload'] });
  }

  // Check batch size limit
  if (payload.measurements.length > MAX_BATCH_SIZE) {
    return response(413, { success: false, errors: ['Payload too large'] });
  }

  // Build DynamoDB items
  const { tripId, tripMetadata, measurements } = payload;

  const tripItem = {
    PK: `TRIP#${tripId}`,
    SK: 'META',
    GSI1PK: 'TRIPS',
    GSI1SK: tripMetadata.startTime,
    state: tripMetadata.state,
    trainLine: tripMetadata.trainLine,
    carrier: tripMetadata.carrier,
    startTime: tripMetadata.startTime,
    endTime: tripMetadata.endTime,
    status: tripMetadata.status,
    tripId: tripMetadata.id,
  };

  const measurementItems = measurements.map((m) => ({
    PK: `TRIP#${tripId}`,
    SK: `MEAS#${m.timestamp}#${m.id}`,
    measurementId: m.id,
    tripId: m.tripId,
    timestamp: m.timestamp,
    latitude: m.latitude,
    longitude: m.longitude,
    locationUnavailable: m.locationUnavailable,
    uploadSpeed: m.uploadSpeed,
    downloadSpeed: m.downloadSpeed,
    latency: m.latency,
    signalStrength: m.signalStrength,
    aggregateScore: m.aggregateScore,
    isBlindSpot: m.isBlindSpot,
  }));

  // Combine trip metadata + measurements into write requests
  const allItems = [tripItem, ...measurementItems];
  const writeRequests = allItems.map((item) => ({
    PutRequest: { Item: item },
  }));

  // Split into batches of 25 (DynamoDB BatchWriteItem limit)
  const batches: typeof writeRequests[] = [];
  for (let i = 0; i < writeRequests.length; i += DYNAMO_BATCH_LIMIT) {
    batches.push(writeRequests.slice(i, i + DYNAMO_BATCH_LIMIT));
  }

  // Write all batches to DynamoDB
  try {
    for (const batch of batches) {
      let unprocessed = batch;
      let retries = 0;
      const maxRetries = 3;

      while (unprocessed.length > 0 && retries < maxRetries) {
        const command = new BatchWriteCommand({
          RequestItems: {
            [tableName]: unprocessed,
          },
        });

        const result = await docClient.send(command);

        // Check for unprocessed items (throttling)
        const unprocessedItems = result.UnprocessedItems?.[tableName];
        if (unprocessedItems && unprocessedItems.length > 0) {
          unprocessed = unprocessedItems as typeof batch;
          retries++;
          // Exponential backoff
          await new Promise((resolve) => setTimeout(resolve, Math.pow(2, retries) * 100));
        } else {
          unprocessed = [];
        }
      }

      if (unprocessed.length > 0) {
        // Exhausted retries — DynamoDB throttling
        return response(503, { success: false, errors: ['Service temporarily unavailable'] });
      }
    }
  } catch (error: unknown) {
    console.error('DynamoDB write error:', error);

    // Check for throttling-related errors
    const errorName = (error as { name?: string })?.name;
    if (
      errorName === 'ProvisionedThroughputExceededException' ||
      errorName === 'ThrottlingException'
    ) {
      return response(503, { success: false, errors: ['Service temporarily unavailable'] });
    }

    return response(503, { success: false, errors: ['Service temporarily unavailable'] });
  }

  return response(200, { success: true, syncedCount: measurements.length });
};

import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,X-Api-Key,x-api-key',
};

function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const tableName = process.env.TABLE_NAME;
  if (!tableName) {
    console.error('TABLE_NAME environment variable not set');
    return response(503, { error: 'Service temporarily unavailable' });
  }

  // Defense-in-depth API key check (API Gateway handles primary auth)
  const apiKey = event.headers?.['x-api-key'] || event.headers?.['X-Api-Key'];
  if (!apiKey) {
    return response(401, { error: 'Missing API key' });
  }

  const httpMethod = event.httpMethod;
  const resource = event.resource;

  // GET /trips — list all trips sorted by date (descending)
  if (httpMethod === 'GET' && resource === '/trips') {
    try {
      const command = new QueryCommand({
        TableName: tableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: {
          ':pk': 'TRIPS',
        },
        ScanIndexForward: false, // descending order (newest first)
      });

      const result = await docClient.send(command);
      const trips = (result.Items || []).map((item) => ({
        tripId: item.tripId,
        state: item.state,
        trainLine: item.trainLine,
        carrier: item.carrier,
        startTime: item.startTime,
        endTime: item.endTime,
        status: item.status,
      }));

      return response(200, { trips });
    } catch (error: unknown) {
      console.error('DynamoDB query error (GET /trips):', error);
      return response(503, { error: 'Service temporarily unavailable' });
    }
  }

  // GET /trips/{tripId}/measurements — get measurements for a trip
  if (httpMethod === 'GET' && resource === '/trips/{tripId}/measurements') {
    const tripId = event.pathParameters?.tripId;
    if (!tripId) {
      return response(400, { error: 'Missing tripId path parameter' });
    }

    try {
      const command = new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: {
          ':pk': `TRIP#${tripId}`,
          ':skPrefix': 'MEAS#',
        },
      });

      const result = await docClient.send(command);
      const measurements = (result.Items || []).map((item) => ({
        id: item.measurementId,
        tripId: item.tripId,
        timestamp: item.timestamp,
        latitude: item.latitude,
        longitude: item.longitude,
        locationUnavailable: item.locationUnavailable,
        uploadSpeed: item.uploadSpeed,
        downloadSpeed: item.downloadSpeed,
        latency: item.latency,
        signalStrength: item.signalStrength,
        aggregateScore: item.aggregateScore,
        isBlindSpot: item.isBlindSpot,
      }));

      return response(200, { measurements });
    } catch (error: unknown) {
      console.error('DynamoDB query error (GET /trips/{tripId}/measurements):', error);
      return response(503, { error: 'Service temporarily unavailable' });
    }
  }

  // Unknown route
  return response(404, { error: 'Not found' });
};

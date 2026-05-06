import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,X-Api-Key,x-api-key',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

/**
 * Speed Test Lambda — provides endpoints for measuring real network throughput.
 *
 * GET /speedtest/ping — Returns a tiny response for latency measurement
 * GET /speedtest/download?size=100000 — Returns random payload of specified size (bytes)
 * POST /speedtest/upload — Accepts a payload and returns the received size + timing
 */
export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  // Handle CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  const path = event.path;
  const method = event.httpMethod;

  // GET /speedtest/ping — minimal response for latency measurement
  if (method === 'GET' && path.endsWith('/ping')) {
    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
      body: JSON.stringify({ ts: Date.now() }),
    };
  }

  // GET /speedtest/download — returns random data of specified size
  if (method === 'GET' && path.endsWith('/download')) {
    const sizeParam = event.queryStringParameters?.size;
    // Default 100KB, max 1MB (Lambda response limit is 6MB but keep it reasonable)
    let size = 100_000;
    if (sizeParam) {
      size = Math.min(Math.max(parseInt(sizeParam, 10) || 100_000, 1000), 1_000_000);
    }

    // Generate random-ish payload (repeating pattern is fine — we just need bytes)
    const chunk = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const repeats = Math.ceil(size / chunk.length);
    const payload = chunk.repeat(repeats).slice(0, size);

    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(size),
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
      body: payload,
    };
  }

  // POST /speedtest/upload — receives payload, returns size and server timestamp
  if (method === 'POST' && path.endsWith('/upload')) {
    const bodyLength = event.body ? Buffer.byteLength(event.body, event.isBase64Encoded ? 'base64' : 'utf8') : 0;

    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({
        receivedBytes: bodyLength,
        serverTimestamp: Date.now(),
      }),
    };
  }

  return {
    statusCode: 404,
    headers: CORS_HEADERS,
    body: JSON.stringify({ error: 'Not found' }),
  };
};

import type { IncomingMessage, Server } from 'node:http';
import { Rejected, requireInput } from './http';

export const TOTAL_MS = 60_000;
export const IDLE_MS = 15_000;

export type Body = Record<string, unknown>;

// A body must arrive within TOTAL_MS and never pause for IDLE_MS, read or not.
// Watching the socket's byte count leaves the request stream untouched.
function watch(request: IncomingMessage) {
  if (!request.headers['content-length'] && !request.headers['transfer-encoding']) return;
  const socket = request.socket;
  const started = performance.now();
  let received = socket.bytesRead;
  let moved = started;
  const timer = setInterval(() => {
    if (request.complete || socket.destroyed) return clearInterval(timer);
    const time = performance.now();
    if (socket.bytesRead !== received) {
      received = socket.bytesRead;
      moved = time;
    }
    if (time - moved >= IDLE_MS || time - started >= TOTAL_MS) {
      clearInterval(timer);
      socket.destroy();
    }
  }, 500);
  timer.unref();
}

export function limitRequestTime(server: Server & { connectionsCheckingInterval?: number }) {
  // Node's own checks cover the headers. Its default interval of 30 s is too coarse.
  server.headersTimeout = IDLE_MS;
  server.requestTimeout = TOTAL_MS;
  server.connectionsCheckingInterval = 1_000;
  server.prependListener('request', watch);
}

export async function readBytes(request: IncomingMessage, maximum: number) {
  const length = request.headers['content-length'];
  requireInput(length === undefined || Number(length) <= maximum, 413, 'SIZE');
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += bytes.length;
      if (size > maximum) {
        request.resume();
        throw new Rejected(413, 'SIZE');
      }
      chunks.push(bytes);
    }
  } catch (error) {
    // The only other failure is a connection that closed before the body was complete.
    throw error instanceof Rejected ? error : new Rejected(408, 'TIMEOUT');
  }
  requireInput(size > 0);
  return Buffer.concat(chunks, size);
}

export async function readJson(request: IncomingMessage, limit = 16_384): Promise<Body> {
  const type = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
  requireInput(type === 'application/json', 415, 'TYPE');
  const bytes = await readBytes(request, limit);
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Rejected(400, 'INVALID');
  }
  requireInput(data !== null && typeof data === 'object' && !Array.isArray(data));
  return data as Body;
}

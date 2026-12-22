import { createWriteStream } from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  Agent,
  type Dispatcher,
  fetch as undiciFetch,
  type RequestInfo,
  type RequestInit as UndiciRequestInit,
} from 'undici';
import { PLUS_DOWNLOAD_TIMEOUT_MS } from '@/constants/limits';
import { currentLimits } from '@/plus/plan-context';
import { assertPublicHttpUrl } from './public-url';

const agent = new Agent({
  bodyTimeout: PLUS_DOWNLOAD_TIMEOUT_MS,
  connectTimeout: 30_000,
  headersTimeout: 60_000,
  connect: {
    maxCachedSessions: 0,
  },
});

const MAX_REDIRECTS = 8;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);

function requestUrl(input: RequestInfo): string {
  if (typeof input === 'string') {
    return input;
  }

  if (input instanceof URL) {
    return input.href;
  }

  return String(input.url);
}

function dropSensitiveHeaders(headers: UndiciRequestInit['headers']): Headers {
  const next = new Headers(headers as HeadersInit);

  next.delete('authorization');
  next.delete('cookie');

  return next;
}

async function fetchPublic(
  input: RequestInfo,
  init: UndiciRequestInit | undefined,
  dispatcher: Dispatcher,
): Promise<Response> {
  let current = requestUrl(input);
  let method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  let body = init?.body ?? (input instanceof Request ? input.body : undefined);
  let headers = init?.headers ?? (input instanceof Request ? input.headers : undefined);
  const shouldFollowRedirects = init?.redirect !== 'manual';

  for (let hop = 0; hop <= MAX_REDIRECTS; hop = hop + 1) {
    const parsed = await assertPublicHttpUrl(current);
    const response = await undiciFetch(current, {
      ...init,
      body,
      dispatcher,
      headers,
      method,
      redirect: 'manual',
    });

    if (!redirectStatuses.has(response.status)) {
      return response as unknown as Response;
    }

    const location = response.headers.get('location');

    if (!location || !shouldFollowRedirects) {
      return response as unknown as Response;
    }

    const next = new URL(location, current);

    if (next.origin !== parsed.origin) {
      headers = dropSensitiveHeaders(headers);
    }

    current = next.href;

    if (
      response.status === 303 ||
      ((response.status === 301 || response.status === 302) && method !== 'GET' && method !== 'HEAD')
    ) {
      method = 'GET';
      body = undefined;
    }
  }

  throw new Error('download failed: too many redirects');
}

export async function mediaFetch(input: RequestInfo, init?: UndiciRequestInit): Promise<Response> {
  return fetchPublic(input, init, agent);
}

function sizeLimitError(maxBytes: number): Error {
  return new Error(`download failed: exceeds ${String(maxBytes)} bytes`);
}

export async function readResponseBuffer(
  response: Response,
  maxBytes = currentLimits().maxBytes,
): Promise<Buffer> {
  const contentLength = Number(response.headers.get('content-length'));

  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`download failed: exceeds ${String(maxBytes)} bytes`);
  }

  if (!response.body) {
    throw new Error('download failed: empty body');
  }

  const chunks: Uint8Array[] = [];
  let bytes = 0;

  for await (const chunk of Readable.fromWeb(response.body as never)) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);

    bytes = bytes + buffer.length;

    if (bytes > maxBytes) {
      throw new Error(`download failed: exceeds ${String(maxBytes)} bytes`);
    }

    chunks.push(buffer);
  }

  return Buffer.concat(chunks);
}

export async function downloadUrlToFile(
  url: string,
  filePath: string,
  headers: Record<string, string>,
  timeoutMs: number,
  dispatcher: Dispatcher = agent,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const fetchResponse = await fetchPublic(
      url,
      {
        headers,
        signal: controller.signal,
      },
      dispatcher,
    );

    if (!fetchResponse.ok) {
      throw new Error(`download failed: ${String(fetchResponse.status)}`);
    }

    if (!fetchResponse.body) {
      throw new Error('download failed: empty body');
    }

    const { maxBytes } = currentLimits();
    const contentLength = Number(fetchResponse.headers.get('content-length'));

    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw sizeLimitError(maxBytes);
    }

    let bytes = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, encoding, callback) {
        bytes = bytes + chunk.length;

        if (bytes > maxBytes) {
          callback(sizeLimitError(maxBytes));

          return;
        }

        callback(null, chunk);
      },
    });

    await pipeline(
      Readable.fromWeb(fetchResponse.body as never),
      limiter,
      createWriteStream(filePath),
    );
  } finally {
    clearTimeout(timer);
  }
}

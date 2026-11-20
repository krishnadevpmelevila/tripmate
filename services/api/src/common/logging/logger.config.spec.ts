import { Writable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pino } from 'pino';
import { REDACT_PATHS, resolveRequestId, safeUrl } from './logger.config.js';

function capture() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      lines.push(String(chunk));
      cb();
    },
  });
  return { logger: pino({ redact: { paths: REDACT_PATHS, censor: '[REDACTED]' } }, stream), lines };
}

describe('log redaction', () => {
  it('never writes OTPs, tokens or passwords', () => {
    const { logger, lines } = capture();
    logger.info({
      body: { otp: '482913', password: 'hunter2', refreshToken: 'rt_abc', accessToken: 'at_xyz' },
      req: { headers: { authorization: 'Bearer secret-token', cookie: 'sid=abc' } },
    });
    const out = lines.join('');
    for (const secret of ['482913', 'hunter2', 'rt_abc', 'at_xyz', 'secret-token', 'sid=abc']) {
      expect(out).not.toContain(secret);
    }
    expect(out).toContain('[REDACTED]');
  });
});

describe('safeUrl', () => {
  it('drops query strings that may contain coordinates', () => {
    expect(safeUrl('/api/v1/search?originLat=10.1&originLng=76.3')).toBe('/api/v1/search');
    expect(safeUrl('/api/v1/cities')).toBe('/api/v1/cities');
  });
});

describe('resolveRequestId', () => {
  const res = () => {
    const headers: Record<string, string> = {};
    return {
      headers,
      setHeader: (k: string, v: string) => (headers[k] = v),
    } as unknown as ServerResponse & {
      headers: Record<string, string>;
    };
  };

  it('reuses a well-formed incoming id', () => {
    const r = res();
    const id = resolveRequestId(
      { headers: { 'x-request-id': 'abc12345-req' } } as unknown as IncomingMessage,
      r,
    );
    expect(id).toBe('abc12345-req');
  });

  it('replaces malformed ids to prevent log injection', () => {
    const r = res();
    const id = resolveRequestId(
      { headers: { 'x-request-id': 'bad\nid' } } as unknown as IncomingMessage,
      r,
    );
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

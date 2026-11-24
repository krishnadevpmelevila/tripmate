import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import type { ServerOptions } from 'socket.io';
import { AppConfig } from '../config/app-config.js';

/** Socket.IO across API instances: rooms and broadcasts go through Redis pub/sub. */
export class RedisIoAdapter extends IoAdapter {
  private adapter?: ReturnType<typeof createAdapter>;

  constructor(private readonly nest: INestApplication) {
    super(nest);
  }

  connect(): void {
    const url = this.nest.get(AppConfig).get('REDIS_URL');
    const pub = new Redis(url, { lazyConnect: false });
    const sub = pub.duplicate();
    this.adapter = createAdapter(pub, sub);
  }

  override createIOServer(port: number, options?: Partial<ServerOptions>) {
    const config = this.nest.get(AppConfig);
    const server = super.createIOServer(port, {
      ...(options as ServerOptions),
      cors: { origin: config.get('CORS_ORIGINS'), credentials: true },
      // Small payloads only (locations, chat); reject anything large.
      maxHttpBufferSize: 64 * 1024,
    });
    if (this.adapter) server.adapter(this.adapter);
    return server;
  }
}

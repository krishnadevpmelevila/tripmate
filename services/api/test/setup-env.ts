// Safe defaults so the app module can boot in tests without real infrastructure.
process.env['NODE_ENV'] ??= 'test';
process.env['LOG_LEVEL'] ??= 'silent';
process.env['DATABASE_URL'] ??= 'postgresql://test:test@127.0.0.1:1/test';
process.env['REDIS_URL'] ??= 'redis://127.0.0.1:1';

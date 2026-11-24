// Points the app at dedicated test infrastructure. Runs before any app module is imported.
const db = process.env['TEST_DATABASE_URL'];
if (db) {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: process.env['TEST_LOG_LEVEL'] ?? 'silent',
    DATABASE_URL: db,
    // Database 15 is reserved for tests and flushed between them.
    REDIS_URL: process.env['TEST_REDIS_URL'] ?? 'redis://127.0.0.1:6379/15',
    // RustFS (local S3) only accepts its own region.
    S3_REGION: 'us-east-1',
    S3_ENDPOINT: process.env['TEST_S3_ENDPOINT'] ?? 'http://127.0.0.1:9000',
    // Set (not deleted) so a dev .env pointing presigned URLs at the emulator's 10.0.2.2 can't leak in.
    S3_PUBLIC_ENDPOINT: process.env['TEST_S3_ENDPOINT'] ?? 'http://127.0.0.1:9000',
    S3_ACCESS_KEY_ID: 'tripmate-dev',
    S3_SECRET_ACCESS_KEY: 'tripmate-dev-secret',
    S3_FORCE_PATH_STYLE: 'true',
    S3_PRIVATE_BUCKET: 'tripmate-test',
    S3_AUTO_CREATE_BUCKET: 'true',
    SMS_PROVIDER: 'noop',
    EMAIL_PROVIDER: 'noop',
  });
  delete process.env['DEV_TEST_PHONES'];
  delete process.env['DEV_TEST_OTP'];
}

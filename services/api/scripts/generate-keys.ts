// Prints fresh secrets for services/api/.env. Never commit the output.
import { randomBytes } from 'node:crypto';
import { generateSigningKeyPem } from '../src/modules/sessions/token.service.js';

const { privateKey } = await generateSigningKeyPem();
const kid = `k${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
console.log(`JWT_KEY_ID=${kid}`);
console.log(`JWT_PRIVATE_KEY="${privateKey.trim().replace(/\n/g, '\\n')}"`);
console.log(`TOKEN_HASH_SECRET=${randomBytes(48).toString('base64url')}`);
console.log(`DATA_ENCRYPTION_KEY=${randomBytes(32).toString('base64')}`);

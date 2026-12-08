import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const SCRYPT_PREFIX = 'scrypt';
const KEY_LENGTH = 64;

/**
 * Hashes a plaintext password using a random 16-byte salt and Node's scrypt KDF.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${SCRYPT_PREFIX}$${salt}$${derivedKey}`;
}

/**
 * Verifies a plaintext password against either a scrypt hash or a legacy unhashed value.
 * Returns `{ valid, needsRehash }` so legacy rows can be upgraded transparently on login.
 */
export function verifyPassword(
  password: string,
  storedValue: string,
): { valid: boolean; needsRehash: boolean } {
  if (!storedValue) {
    return { valid: false, needsRehash: false };
  }

  if (storedValue.startsWith(`${SCRYPT_PREFIX}$`)) {
    const parts = storedValue.split('$');
    if (parts.length !== 3) {
      return { valid: false, needsRehash: false };
    }
    const [, salt, storedHashHex] = parts;
    if (!salt || !storedHashHex) {
      return { valid: false, needsRehash: false };
    }
    const derived = scryptSync(password, salt, KEY_LENGTH);
    const storedBuf = Buffer.from(storedHashHex, 'hex');
    if (derived.length !== storedBuf.length) {
      return { valid: false, needsRehash: false };
    }
    return {
      valid: timingSafeEqual(derived, storedBuf),
      needsRehash: false,
    };
  }

  // Constant-time comparison for legacy plaintext rows prior to scrypt migration.
  const inputBuf = Buffer.from(password, 'utf8');
  const storedBuf = Buffer.from(storedValue, 'utf8');
  if (inputBuf.length !== storedBuf.length) {
    return { valid: false, needsRehash: false };
  }
  const valid = timingSafeEqual(inputBuf, storedBuf);
  return { valid, needsRehash: valid };
}

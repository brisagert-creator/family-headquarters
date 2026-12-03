import { randomBytes, scrypt as scryptCb, type ScryptOptions, timingSafeEqual } from 'node:crypto';

/** scrypt parameters. N=2^15, r=8 needs 32 MiB, so maxmem must allow it. */
export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}
export const DEFAULT_SCRYPT: ScryptParams = { N: 2 ** 15, r: 8, p: 1 };
const KEY_LEN = 64;

function scrypt(secret: string, salt: Buffer, params: ScryptParams): Promise<Buffer> {
  const opts: ScryptOptions = { ...params, maxmem: 128 * params.N * params.r * 2 };
  return new Promise((resolve, reject) =>
    scryptCb(secret.normalize('NFKC'), salt, KEY_LEN, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** A 6-12 digit PIN, or a password of 8-128 characters (R7.1). */
export function credentialProblem(secret: unknown): string | null {
  if (typeof secret !== 'string') return 'Enter a PIN or password.';
  if (/^\d+$/.test(secret)) return secret.length >= 6 && secret.length <= 12 ? null : 'A PIN needs 6 to 12 digits.';
  return secret.length >= 8 && secret.length <= 128 ? null : 'A password needs 8 to 128 characters.';
}

/** Encoded as scrypt$N$r$p$salt$hash (base64). Never store or log the secret itself. */
export async function hashSecret(secret: string, params: ScryptParams = DEFAULT_SCRYPT): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(secret, salt, params);
  return ['scrypt', params.N, params.r, params.p, salt.toString('base64'), key.toString('base64')].join('$');
}

/** Constant-time comparison. Malformed stored values verify as false. */
export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, salt, hash] = parts;
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  if (![params.N, params.r, params.p].every((x) => Number.isInteger(x) && x > 0) || params.N > 2 ** 20) return false;
  const expected = Buffer.from(hash ?? '', 'base64');
  if (expected.length !== KEY_LEN) return false;
  const actual = await scrypt(secret, Buffer.from(salt ?? '', 'base64'), params);
  return timingSafeEqual(actual, expected);
}

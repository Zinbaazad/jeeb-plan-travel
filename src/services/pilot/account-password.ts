import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const parameters = { N: 2 ** 15, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };
const prefix = 'scrypt$32768$8$3$';
const hashPattern = /^scrypt\$32768\$8\$3\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/;
const dummySalt = randomBytes(16);
const dummyKey = randomBytes(32);

function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, parameters, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPilotPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePassword(password, salt);
  return `${prefix}${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPilotPassword(password: string, encoded?: string): Promise<boolean> {
  const hash = hashPattern.exec(encoded ?? '');
  const salt = hash ? Buffer.from(hash[1], 'base64url') : dummySalt;
  const expected = hash ? Buffer.from(hash[2], 'base64url') : dummyKey;
  const matches = timingSafeEqual(await derivePassword(password, salt), expected);
  return hash !== null && matches;
}

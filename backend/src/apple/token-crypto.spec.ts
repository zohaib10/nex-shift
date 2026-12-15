import { randomBytes } from 'crypto';
import { decryptToken, encryptToken, parseEncryptionKey } from './token-crypto';

describe('Apple token encryption', () => {
  const key = randomBytes(32);

  it('round-trips and never stores the plain token', () => {
    const stored = encryptToken('r.refresh-token', key);
    expect(stored.startsWith('v1:')).toBe(true);
    expect(stored).not.toContain('refresh-token');
    expect(decryptToken(stored, key)).toBe('r.refresh-token');
  });

  it('uses a fresh IV each time', () => {
    expect(encryptToken('same', key)).not.toBe(encryptToken('same', key));
  });

  it('rejects tampering and the wrong key', () => {
    const stored = encryptToken('secret', key);
    const parts = stored.split(':');
    parts[3] = Buffer.from('tampered').toString('base64');
    expect(() => decryptToken(parts.join(':'), key)).toThrow();
    expect(() => decryptToken(stored, randomBytes(32))).toThrow();
  });

  it('accepts only a 32-byte base64 key', () => {
    expect(parseEncryptionKey(undefined)).toBeNull();
    expect(parseEncryptionKey(randomBytes(16).toString('base64'))).toBeNull();
    expect(parseEncryptionKey(key.toString('base64'))?.equals(key)).toBe(true);
  });
});

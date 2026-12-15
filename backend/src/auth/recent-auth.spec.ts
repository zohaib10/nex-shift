import { ForbiddenException } from '@nestjs/common';
import { tokenSignedIn } from '../test-utils/tokens';
import { assertRecentSignIn, isRecentSignIn, signedInAt } from './recent-auth';

describe('recent sign-in', () => {
  it('reads the newest amr timestamp', () => {
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString('base64url');
    const token = `${b64({})}.${b64({ amr: [{ timestamp: 100 }, { timestamp: 300 }, { timestamp: 200 }] })}.s`;
    expect(signedInAt(token)).toBe(300);
  });

  it('treats a malformed token or missing amr as not recent', () => {
    expect(signedInAt('nonsense')).toBeNull();
    expect(isRecentSignIn('a.b.c')).toBe(false);
  });

  it('accepts a sign-in within ten minutes and rejects an older one', () => {
    expect(isRecentSignIn(tokenSignedIn(60))).toBe(true);
    expect(isRecentSignIn(tokenSignedIn(11 * 60))).toBe(false);
  });

  it('throws 403 REAUTH_REQUIRED (not 401, which signs the web app out)', () => {
    try {
      assertRecentSignIn(tokenSignedIn(3600));
      fail('expected to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(ForbiddenException);
      expect((e as ForbiddenException).getResponse()).toMatchObject({
        code: 'REAUTH_REQUIRED',
      });
    }
  });
});

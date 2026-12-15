/** An unsigned access-token lookalike whose session signed in `secondsAgo` (only for code that reads claims). */
export function tokenSignedIn(secondsAgo: number, now = Date.now()): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64url');
  const timestamp = Math.floor(now / 1000) - secondsAgo;
  return `${b64({ alg: 'HS256' })}.${b64({ sub: 'x', amr: [{ method: 'password', timestamp }] })}.sig`;
}

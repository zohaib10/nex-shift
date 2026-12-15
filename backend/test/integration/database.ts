import { userInfo } from 'os';

/**
 * The disposable database the integration tests use. Everything that
 * connects or drops goes through `assertDisposable` first, so a mistake can't
 * reach `rosta` or a remote server.
 */
export const DB_PREFIX = 'rosta_inttest_';
/** The last commit before account deletion: production's current schema. */
export const BASE_COMMIT = '31e5f97';

export function databaseUrl(name: string): string {
  return `postgresql://${userInfo().username}@localhost:5432/${name}`;
}

export function assertDisposable(url: string | undefined): string {
  if (!url)
    throw new Error(
      'INTEGRATION_DATABASE_URL is not set: run with test/jest-integration.json',
    );
  const u = new URL(url);
  const name = u.pathname.replace(/^\//, '');
  if (u.hostname !== 'localhost' || !name.startsWith(DB_PREFIX)) {
    throw new Error(
      `Refusing to use ${u.hostname}/${name}: integration tests only run on localhost/${DB_PREFIX}*`,
    );
  }
  return name;
}

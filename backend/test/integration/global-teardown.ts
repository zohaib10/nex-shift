import { execFileSync } from 'child_process';
import { assertDisposable } from './database';

/** Drops the disposable database, even if a test left a connection open. */
export default function globalTeardown() {
  const url = process.env.INTEGRATION_DATABASE_URL;
  if (!url) return;
  const name = assertDisposable(url);
  execFileSync('dropdb', ['--if-exists', '--force', name]);
}

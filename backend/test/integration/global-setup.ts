import { execFileSync } from 'child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  BASE_COMMIT,
  DB_PREFIX,
  assertDisposable,
  databaseUrl,
} from './database';

/**
 * Creates a fresh local database the way production will get there: the
 * schema from before account deletion, then every reviewed production
 * migration in prisma/sql/, oldest first. Fails if the result doesn't
 * match prisma/schema.prisma.
 */
export default function globalSetup() {
  const name = `${DB_PREFIX}${process.pid}_${Date.now()}`;
  const url = databaseUrl(name);
  assertDisposable(url);
  const backend = join(__dirname, '..', '..');
  const tmp = mkdtempSync(join(tmpdir(), 'rosta-inttest-'));
  const env = { ...process.env, DATABASE_URL: url };

  execFileSync('createdb', [name]);
  process.env.INTEGRATION_DATABASE_URL = url;

  const before = join(tmp, 'schema.before.prisma');
  writeFileSync(
    before,
    execFileSync('git', [
      '-C',
      backend,
      'show',
      `${BASE_COMMIT}:backend/prisma/schema.prisma`,
    ]),
  );
  const beforeSql = join(tmp, 'before.sql');
  writeFileSync(
    beforeSql,
    execFileSync(
      'npx',
      [
        'prisma',
        'migrate',
        'diff',
        '--from-empty',
        '--to-schema-datamodel',
        before,
        '--script',
      ],
      {
        cwd: backend,
        env,
      },
    ),
  );
  const psql = (file: string) =>
    execFileSync(
      'psql',
      ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', name, '-f', file],
      { stdio: 'pipe' },
    );
  psql(beforeSql);
  // Every reviewed production migration, oldest first (they're named by date).
  const sqlDir = join(backend, 'prisma', 'sql');
  for (const file of readdirSync(sqlDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    psql(join(sqlDir, file));
  }

  // Exit code 0 = no difference from the schema the code is built against.
  execFileSync(
    'npx',
    [
      'prisma',
      'migrate',
      'diff',
      '--from-url',
      url,
      '--to-schema-datamodel',
      join(backend, 'prisma', 'schema.prisma'),
      '--exit-code',
    ],
    { cwd: backend, env, stdio: 'pipe' },
  );
}

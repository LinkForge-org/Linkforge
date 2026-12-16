import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

function usage() {
  console.log(`Usage: node infrastructure/scripts/backup.mjs [--out <directory>]

Creates a custom-format PostgreSQL backup with pg_dump and a SHA-256 checksum.
Reads DATABASE_URL from the environment. Example:
  node --env-file=.env infrastructure/scripts/backup.mjs --out backups`);
}

function parseOutDirectory(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--help' || argument === '-h') {
      usage();
      process.exit(0);
    }

    if (argument === '--out') {
      const value = argv[index + 1];

      if (!value) {
        throw new Error('--out requires a directory path');
      }

      return value;
    }

    if (argument.startsWith('--out=')) {
      const value = argument.slice('--out='.length);

      if (!value) {
        throw new Error('--out requires a directory path');
      }

      return value;
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return process.env.BACKUP_DIR || 'backups';
}

try {
  const outDirectory = resolve(parseOutDirectory(process.argv.slice(2)));
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required (for example: node --env-file=.env ...)');
  }

  mkdirSync(outDirectory, { recursive: true });

  const timestamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  const file = join(outDirectory, `linkforge-${timestamp}.dump`);
  const result = spawnSync(
    'pg_dump',
    ['--format=custom', '--no-owner', '--no-privileges', '--file', file, databaseUrl],
    { stdio: 'inherit' },
  );

  if (result.error) {
    if (result.error.code === 'ENOENT') {
      throw new Error('pg_dump was not found. Install PostgreSQL client tools and retry.');
    }

    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`pg_dump exited with status ${result.status ?? 'unknown'}`);
  }

  if (!existsSync(file) || statSync(file).size === 0) {
    throw new Error('pg_dump did not produce a non-empty backup file');
  }

  const bytes = statSync(file).size;
  const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
  const checksumFile = `${file}.sha256`;

  writeFileSync(checksumFile, `${sha256}  ${basename(file)}\n`, 'utf8');
  console.log(
    JSON.stringify({
      event: 'backup.completed',
      createdAt: new Date().toISOString(),
      file,
      checksumFile,
      bytes,
      sha256,
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      event: 'backup.failed',
      error: error instanceof Error ? error.message : 'unknown error',
    }),
  );
  process.exitCode = 1;
}

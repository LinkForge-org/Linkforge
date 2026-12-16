import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

function usage() {
  console.log(`Usage: RESTORE_DATABASE_URL=postgresql://... node infrastructure/scripts/restore.mjs --file <backup.dump> --confirm

Restores a custom-format PostgreSQL backup into RESTORE_DATABASE_URL. This is destructive:
objects in the target database are replaced. RESTORE_DATABASE_URL is required and never
falls back to DATABASE_URL so production restores are deliberate.
Pause API and worker traffic before restoring. The script verifies the sibling .sha256
checksum when present.`);
}

function parseArguments(argv) {
  let file;
  let confirmed = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--help' || argument === '-h') {
      usage();
      process.exit(0);
    }

    if (argument === '--confirm') {
      confirmed = true;
      continue;
    }

    if (argument === '--file') {
      file = argv[index + 1];
      index += 1;
      continue;
    }

    if (argument.startsWith('--file=')) {
      file = argument.slice('--file='.length);
      continue;
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return { file, confirmed };
}

function describeTarget(databaseUrl) {
  try {
    const url = new URL(databaseUrl);

    if (url.password) {
      url.password = '***';
    }

    return url.toString();
  } catch {
    return 'configured target database';
  }
}

try {
  const { file: rawFile, confirmed } = parseArguments(process.argv.slice(2));
  const targetUrl = process.env.RESTORE_DATABASE_URL;
  const sourceUrl = process.env.DATABASE_URL;

  if (!targetUrl) {
    throw new Error('RESTORE_DATABASE_URL is required; it never defaults to DATABASE_URL');
  }

  if (!confirmed) {
    throw new Error('Pass --confirm to acknowledge that target objects will be replaced');
  }

  if (!rawFile) {
    throw new Error('--file <backup.dump> is required');
  }

  const file = resolve(rawFile);

  if (!existsSync(file)) {
    throw new Error(`Backup file not found: ${file}`);
  }

  if (sourceUrl && sourceUrl === targetUrl) {
    throw new Error(
      'RESTORE_DATABASE_URL equals DATABASE_URL. Unset DATABASE_URL for this command or target a different database.',
    );
  }

  const checksumFile = `${file}.sha256`;

  if (existsSync(checksumFile)) {
    const expected = readFileSync(checksumFile, 'utf8').trim().split(/\s+/)[0];
    const actual = createHash('sha256').update(readFileSync(file)).digest('hex');

    if (!expected || expected !== actual) {
      throw new Error('Backup checksum verification failed; refusing to restore');
    }
  } else {
    console.warn(
      JSON.stringify({
        event: 'restore.checksum_missing',
        message: 'No sibling .sha256 file found; continuing without checksum verification',
      }),
    );
  }

  const result = spawnSync(
    'pg_restore',
    [
      '--clean',
      '--if-exists',
      '--no-owner',
      '--no-privileges',
      '--exit-on-error',
      '--dbname',
      targetUrl,
      file,
    ],
    { stdio: 'inherit' },
  );

  if (result.error) {
    if (result.error.code === 'ENOENT') {
      throw new Error('pg_restore was not found. Install PostgreSQL client tools and retry.');
    }

    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`pg_restore exited with status ${result.status ?? 'unknown'}`);
  }

  console.log(
    JSON.stringify({
      event: 'restore.completed',
      restoredAt: new Date().toISOString(),
      file,
      checksumVerified: existsSync(checksumFile),
      target: describeTarget(targetUrl),
      nextSteps: [
        'Verify pnpm db:check against the restored database',
        'Start API and worker and check GET /v1/health/ready',
        'Verify redirects, recent audit events, and workspace counts before opening traffic',
      ],
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      event: 'restore.failed',
      file: basename(process.argv[process.argv.indexOf('--file') + 1] ?? ''),
      error: error instanceof Error ? error.message : 'unknown error',
    }),
  );
  process.exitCode = 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function hasPostgresErrorCode(error: unknown, code: string): boolean {
  let current: unknown = error;

  for (let depth = 0; depth < 6; depth += 1) {
    if (!isRecord(current)) {
      return false;
    }

    if (current.code === code) {
      return true;
    }

    current = current.cause;
  }

  return false;
}

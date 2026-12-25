/** An error's code, its cause's included (Drizzle wraps the database's). */
export function errorCode(err: unknown): string | undefined {
  for (let e = err, i = 0; e instanceof Error && i < 5; e = e.cause, i++) {
    const { code } = e as { code?: unknown };
    if (typeof code === 'string') return code;
  }
  return undefined;
}

/** An error's kind and code only: its message can quote what was written
 * (Drizzle's holds every value of the query). */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error';
  const code = errorCode(err);
  return code ? `${err.name} ${code}` : err.name;
}

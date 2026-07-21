export interface CliArguments {
  values: Map<string, string | boolean>;
  positionals: string[];
}

export function parseArgs(argv: string[]): CliArguments {
  const values = new Map<string, string | boolean>();
  const positionals: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const withoutPrefix = token.slice(2);
    const equals = withoutPrefix.indexOf('=');
    if (equals >= 0) {
      values.set(withoutPrefix.slice(0, equals), withoutPrefix.slice(equals + 1));
      continue;
    }
    const next = argv[index + 1];
    if (next && !next.startsWith('--')) {
      values.set(withoutPrefix, next);
      index += 1;
    } else {
      values.set(withoutPrefix, true);
    }
  }
  return {values, positionals};
}

export function stringArg(
  args: CliArguments,
  name: string,
  fallback?: string,
): string | undefined {
  const value = args.values.get(name);
  return typeof value === 'string' ? value : fallback;
}

export function numberArg(
  args: CliArguments,
  name: string,
  fallback?: number,
): number | undefined {
  const value = stringArg(args, name);
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`--${name} must be a number`);
  return parsed;
}

export class AppConfig {
  constructor(
    readonly databaseUrl: string,
    readonly port: number,
    readonly sessionCookieSecure: boolean,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
    return new AppConfig(
      required(env, 'DATABASE_URL'),
      Number(env.PORT || 4000),
      sessionCookieSecure(env.SESSION_COOKIE_SECURE),
    );
  }
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

function sessionCookieSecure(value: string | undefined): boolean {
  if (value === undefined || value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`SESSION_COOKIE_SECURE must be "true" or "false", got "${value}"`);
}

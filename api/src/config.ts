export class AppConfig {
  constructor(
    readonly databaseUrl: string,
    readonly port: number,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
    return new AppConfig(required(env, 'DATABASE_URL'), Number(env.PORT || 4000));
  }
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

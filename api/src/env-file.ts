import { existsSync } from 'node:fs';

export function loadOptionalEnvFile(path = '.env'): void {
  if (existsSync(path)) process.loadEnvFile(path);
}

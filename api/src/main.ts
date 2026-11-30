import 'reflect-metadata';
import { createApp } from './app.factory';
import { AppConfig } from './config';
import { loadOptionalEnvFile } from './env-file';

loadOptionalEnvFile();

async function main() {
  const app = await createApp();
  const { port } = app.get(AppConfig);
  await app.listen(port, '0.0.0.0');
  console.log(`satung-satang API listening on port ${port}`);
}

void main();

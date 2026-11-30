import 'reflect-metadata';
import { createApp } from './app.factory';
import { AppConfig } from './config';

// Local development reads api/.env. Docker and CI set real environment
// variables instead, and those always win over the file.
try {
  process.loadEnvFile();
} catch {
  // no .env file: nothing to load
}

async function main() {
  const app = await createApp();
  const { port } = app.get(AppConfig);
  await app.listen(port, '0.0.0.0');
  console.log(`satung-satang API listening on port ${port}`);
}

void main();

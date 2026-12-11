import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const backendDir = fileURLToPath(new URL('..', import.meta.url));

const envFile = resolve(backendDir, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Creates backend/.env with random secrets. Works the same on Windows, macOS and Linux.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../backend/.env', import.meta.url));

if (existsSync(file)) {
  console.log('backend/.env already exists; leaving it unchanged.');
} else {
  const lines = [
    `JWT_SECRET=${randomBytes(48).toString('hex')}`,
    'PORT=3001',
    'DATABASE_PATH=data/tickets.db',
    'ADMIN_EMAIL=admin@example.com',
    `ADMIN_PASSWORD=${randomBytes(12).toString('base64url')}`,
  ];
  writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 });
  console.log('Created backend/.env. Open it to find the admin password.');
}

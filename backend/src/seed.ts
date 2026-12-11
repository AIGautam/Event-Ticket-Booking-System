import { resolve } from 'node:path';
import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { backendDir } from './env.js';
import { seed } from './seedData.js';

const config = loadConfig(process.env);
const db = createDb(resolve(backendDir, config.databasePath));
const email = process.env.ADMIN_EMAIL ?? '';
await seed(db, { email, password: process.env.ADMIN_PASSWORD ?? '' }, new Date());
db.close();
console.log(`Seed complete. Admin account: ${email} (password is in backend/.env)`);

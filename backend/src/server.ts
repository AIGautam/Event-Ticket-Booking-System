import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { backendDir } from './env.js';

const config = loadConfig(process.env);
const db = createDb(resolve(backendDir, config.databasePath));
const app = createApp({ db, jwtSecret: config.jwtSecret });

// After "npm run build", the API also serves the compiled React app.
const webDir = resolve(backendDir, '../frontend/dist');
if (existsSync(webDir)) {
  app.use(express.static(webDir));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(resolve(webDir, 'index.html')));
}

app.listen(config.port, (error?: Error) => {
  if (error) throw error;
  console.log(`API listening on http://localhost:${config.port}`);
});

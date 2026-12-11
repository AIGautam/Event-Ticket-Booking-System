import express from 'express';
import type { DatabaseSync } from 'node:sqlite';

export interface AppDeps {
  db: DatabaseSync;
  jwtSecret: string;
  now?: () => Date;
}

export function createApp(_deps: AppDeps) {
  return express();
}

import bcrypt from 'bcryptjs';
import express, { type ErrorRequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { DatabaseSync } from 'node:sqlite';

export interface AppDeps {
  db: DatabaseSync;
  jwtSecret: string;
  now?: () => Date;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
}

export function createApp({ db, jwtSecret }: AppDeps) {
  const app = express();
  app.use(express.json());

  const session = (user: UserRow) => ({
    token: jwt.sign({ role: user.role }, jwtSecret, { subject: String(user.id), expiresIn: '8h' }),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
  const findByEmail = (email: string) =>
    db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;

  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!cleanName || cleanName.length > 100) {
      return void res.status(400).json({ error: 'Name is required (up to 100 characters)' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return void res.status(400).json({ error: 'A valid email is required' });
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      return void res.status(400).json({ error: 'Password must be 8 to 72 characters' });
    }
    const hash = await bcrypt.hash(password, 10);
    if (findByEmail(cleanEmail)) {
      return void res.status(409).json({ error: 'That email is already registered' });
    }
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(cleanName, cleanEmail, hash);
    res.status(201).json(session(findByEmail(cleanEmail)!));
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    const user = typeof email === 'string' ? findByEmail(email.trim().toLowerCase()) : undefined;
    if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) {
      return void res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json(session(user));
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err.status === 'number' ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong' : 'Invalid request body' });
  };
  app.use(onError);

  return app;
}

import bcrypt from 'bcryptjs';
import { type RequestHandler, Router } from 'express';
import jwt from 'jsonwebtoken';
import type { AppDeps, UserRow } from './types.js';

export function authRouter({ db, jwtSecret }: AppDeps) {
  const router = Router();

  const session = (user: UserRow) => ({
    token: jwt.sign({ role: user.role }, jwtSecret, { subject: String(user.id), expiresIn: '8h' }),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
  const findByEmail = (email: string) =>
    db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;

  router.post('/register', async (req, res) => {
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

  router.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    const user = typeof email === 'string' ? findByEmail(email.trim().toLowerCase()) : undefined;
    if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) {
      return void res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json(session(user));
  });

  return router;
}

export function authGuards({ db, jwtSecret }: AppDeps) {
  const authenticate: RequestHandler = (req, res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    try {
      if (scheme !== 'Bearer' || !token) throw new Error('missing token');
      const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(payload.sub)) as UserRow | undefined;
      if (!user) throw new Error('unknown user');
      res.locals.user = user;
      next();
    } catch {
      res.status(401).json({ error: 'Please log in to continue' });
    }
  };
  const adminOnly: RequestHandler = (_req, res, next) => {
    if (res.locals.user.role !== 'admin') return void res.status(403).json({ error: 'Admin access is required' });
    next();
  };

  return { authenticate, adminOnly };
}

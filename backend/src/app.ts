import express, { type ErrorRequestHandler } from 'express';
import { authGuards, authRouter } from './auth.js';
import { bookingRouter } from './bookings.js';
import { eventRouter } from './events.js';
import type { AppDeps } from './types.js';

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = typeof err.status === 'number' ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : 'Invalid request body' });
};

export function createApp(options: Omit<AppDeps, 'now'> & Partial<Pick<AppDeps, 'now'>>) {
  const deps: AppDeps = { now: () => new Date(), ...options };
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  const { authenticate, adminOnly } = authGuards(deps);
  app.use('/api/auth', authRouter(deps));
  app.use('/api/events', authenticate, eventRouter(deps, adminOnly));
  app.use('/api/bookings', authenticate, bookingRouter(deps));
  app.use(onError);

  return app;
}

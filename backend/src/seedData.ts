import bcrypt from 'bcryptjs';
import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './db.js';

const DEMO_EVENTS = [
  // code, name, venue, category, days from now, UTC hour, price in cents, seats
  ['ROCK-01', 'Monsoon Rock Night', 'City Arena', 'Music', 14, 13, 149900, 120],
  ['JAZZ-02', 'Rooftop Jazz Evening', 'Blue Hall', 'Music', 21, 14, 80000, 40],
  ['TECH-03', 'Cloud Builders Summit', 'Convention Centre', 'Conference', 35, 4, 250000, 300],
  ['COM-04', 'Stand-up Saturday', 'Blue Hall', 'Comedy', 9, 15, 49900, 0],
  ['ART-05', 'Print Making Workshop', 'Studio Nine', 'Workshop', 28, 5, 120000, 12],
  ['FILM-06', 'Short Film Festival', 'Lakeside Theatre', 'Film', 50, 11, 30000, 200],
] as const;

export async function seed(db: DatabaseSync, admin: { email: string; password: string }, now: Date) {
  const email = admin.email.trim().toLowerCase();
  if (!email || admin.password.length < 8) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) must be set. Run "npm run setup".');
  }
  const hash = await bcrypt.hash(admin.password, 10);

  transaction(db, () => {
    const existing = db.prepare('SELECT role FROM users WHERE email = ?').get(email) as { role: string } | undefined;
    if (existing && existing.role !== 'admin') {
      throw new Error(`A normal account already uses ${email}; choose another ADMIN_EMAIL.`);
    }
    if (!existing) {
      db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Administrator', ?, ?, 'admin')").run(
        email,
        hash,
      );
    }

    if (db.prepare('SELECT 1 FROM events LIMIT 1').get()) return;
    const insert = db.prepare(
      `INSERT INTO events (event_code, name, venue, category, starts_at, price_cents, available_seats)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const [code, name, venue, category, days, hour, cents, seats] of DEMO_EVENTS) {
      const startsAt = new Date(now.getTime() + days * 86_400_000);
      startsAt.setUTCHours(hour, 0, 0, 0);
      insert.run(code, name, venue, category, startsAt.toISOString(), cents, seats);
    }
  });
}

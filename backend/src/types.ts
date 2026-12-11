import type { DatabaseSync } from 'node:sqlite';

export interface AppDeps {
  db: DatabaseSync;
  jwtSecret: string;
  now: () => Date;
}

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
}

export interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: string;
  price_cents: number;
  available_seats: number;
}

export interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  total_cents: number;
  booked_at: string;
  status: 'confirmed' | 'cancelled';
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

export interface Session {
  token: string;
  user: User;
}

export interface EventItem {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  price: number;
  availableSeats: number;
}

export interface Booking {
  id: number;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  event: EventItem;
}

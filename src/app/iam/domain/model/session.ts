export type Role = 'ADMIN_TIENDA' | 'CLIENTE';

/** Authenticated user. `customerId` links a CLIENTE account to its customer record. */
export interface Session {
  id: number;
  username: string;
  name: string;
  role: Role;
  customerId?: number;
}

/** First screen after signing in (and when opening the app already signed in). */
export const landingPath = (role: Role) => (role === 'CLIENTE' ? '/collections' : '/dashboard');

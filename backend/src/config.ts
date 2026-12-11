export function loadConfig(env: Record<string, string | undefined>) {
  const jwtSecret = env.JWT_SECRET ?? '';
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters. Run "npm run setup" to create backend/.env.');
  }
  return {
    jwtSecret,
    port: Number(env.PORT) || 3001,
    databasePath: env.DATABASE_PATH || 'data/tickets.db',
  };
}

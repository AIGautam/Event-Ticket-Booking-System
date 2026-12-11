export function loadConfig(_env: Record<string, string | undefined>) {
  return { port: 0, databasePath: '', jwtSecret: '' };
}

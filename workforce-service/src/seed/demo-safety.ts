// Yerel Docker imajı da NODE_ENV=production kullanır.
export function assertDemoTarget(env: Record<string, string | undefined>) {
  const host = env.DB_HOST;
  const port = Number(env.DB_PORT ?? '5433');
  const docker = host === 'postgres' && port === 5432;
  const local = (host === 'localhost' || host === '127.0.0.1') && port === 5433;
  if (
    env.APP_ENV !== 'development' ||
    env.DEMO_SEED_ENABLED !== 'true' ||
    env.DB_NAME !== 'mini_wfm' ||
    (!docker && !local)
  ) {
    throw new Error(
      'Demo işlemi engellendi. APP_ENV=development, DEMO_SEED_ENABLED=true ve yerel mini_wfm veritabanı gerekli.',
    );
  }
}

export function checkedDemoArgs(argv: string[]): string[] {
  const args = argv.filter((arg) => arg !== '--');
  const resets = args.filter((arg) => arg === '--reset').length;
  const confirmations = args.filter((arg) => arg === '--confirm-reset').length;
  if (resets !== confirmations || resets > 1) {
    throw new Error(
      'Sıfırlama için --reset ve --confirm-reset birlikte ve birer kez kullanılmalı.',
    );
  }
  return args.filter((arg) => arg !== '--confirm-reset');
}

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateWebStartup } = await import('@/lib/env');
    validateWebStartup();
  }
}

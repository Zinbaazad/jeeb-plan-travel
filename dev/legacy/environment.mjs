export function requireLocalLegacy() {
  const profile = process.env.APP_ENV ?? process.env.NODE_ENV ?? 'development';
  if (profile !== 'development' && profile !== 'test') {
    throw new Error('The local Users reference requires APP_ENV=development or APP_ENV=test.');
  }
}

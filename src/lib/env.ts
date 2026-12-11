import 'server-only';
import { writeSync } from 'node:fs';
import { loadWebEnv, RuntimeEnvError } from '@/runtime/env';

let webEnv: ReturnType<typeof loadWebEnv> | undefined;

export function getWebEnv() {
  return (webEnv ??= loadWebEnv());
}

export function validateWebStartup() {
  try {
    getWebEnv();
  } catch (error) {
    const message =
      error instanceof RuntimeEnvError ? error.message : 'Web startup configuration failed.';
    // Next can keep its listener open when the instrumentation hook throws.
    writeSync(process.stderr.fd, `${message}\n`);
    process.exit(1);
  }
}

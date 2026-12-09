import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: { worker: 'src/worker/index.ts', migrate: 'src/worker/migrate.ts' },
  outdir: 'dist',
  bundle: true,
  packages: 'external',
  platform: 'node',
  target: 'node24',
  format: 'esm',
});

await writeFile(new URL('../dist/package.json', import.meta.url), '{"type":"module"}\n', 'utf8');

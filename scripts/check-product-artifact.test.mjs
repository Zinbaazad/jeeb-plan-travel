import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkProductArtifacts } from './check-product-artifact.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'jeeb-product-artifact-'));
  t.after(async () => {
    const fixture = await realpath(root);
    assert.equal(dirname(fixture), await realpath(tmpdir()));
    assert.ok(basename(fixture).startsWith('jeeb-product-artifact-'));
    await rm(fixture, { recursive: true });
  });
  const web = join(root, 'web');
  const standalone = join(web, 'standalone', '.next');
  const worker = join(root, 'worker');
  for (const dir of [web, standalone]) {
    await mkdir(join(dir, 'server'), { recursive: true });
    await writeFile(
      join(dir, 'server', 'app-paths-manifest.json'),
      '{"app/(admin)/admin/page":"admin.js"}',
    );
    await writeFile(join(dir, 'server', 'server-reference-manifest.json'), '{"node":{},"edge":{}}');
  }
  await mkdir(worker);
  for (const name of ['worker.js', 'migrate.js']) await writeFile(join(worker, name), '');
  return { web, worker, standalone };
}

test('allows an admin entry in both product web trees', async (t) => {
  const { web, worker } = await fixture(t);
  await checkProductArtifacts(web, worker);
});

test('rejects a legacy route and a legacy action registration', async (t) => {
  const { web, worker, standalone } = await fixture(t);
  await writeFile(
    join(web, 'server', 'app-paths-manifest.json'),
    '{"/(auth)/login/page":"app/login/page.js"}',
  );
  await writeFile(
    join(standalone, 'server', 'server-reference-manifest.json'),
    '{"node":{"action":{"workers":{"app/(reference)/admin/users/page":{}}}},"edge":{}}',
  );
  await assert.rejects(checkProductArtifacts(web, worker), /legacy route.*legacy action/s);
});

test('rejects a seed file and legacy action code referenced from an ordinary route', async (t) => {
  const { web, worker, standalone } = await fixture(t);
  await writeFile(
    join(standalone, 'server', 'admin.js'),
    'export const x = "Invalid legacy environment variables";',
  );
  await mkdir(join(worker, 'prisma'));
  await writeFile(join(worker, 'prisma', 'seed.ts'), '');
  await assert.rejects(checkProductArtifacts(web, worker), /legacy code.*seed/s);
});

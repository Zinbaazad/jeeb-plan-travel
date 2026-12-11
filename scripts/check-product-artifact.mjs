import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

function isLegacyRoute(path) {
  const url = path
    .replaceAll('\\', '/')
    .split('/')
    .filter((segment) => segment && segment !== 'app' && !segment.startsWith('('))
    .join('/');
  return /^(?:login|admin\/users)(?:\/|$)/.test(url);
}

async function manifest(path, optional = false) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (optional && error.code === 'ENOENT') return {};
    throw new Error(`Unreadable product artifact manifest ${path}.`);
  }
}

async function checkWebManifests(build, violations) {
  const server = join(build, 'server');
  const paths = await manifest(join(server, 'app-paths-manifest.json'));
  for (const [route, file] of Object.entries(paths)) {
    if (isLegacyRoute(route) || isLegacyRoute(file)) violations.push(`legacy route ${route}`);
  }
  const actions = await manifest(join(server, 'server-reference-manifest.json'), true);
  for (const table of [actions.node, actions.edge]) {
    for (const { workers } of Object.values(table ?? {})) {
      for (const route of Object.keys(workers ?? {})) {
        if (isLegacyRoute(route)) violations.push(`legacy action registration ${route}`);
      }
    }
  }
}

const legacyCode =
  /(?:dev[\\/]legacy[\\/]|@legacy\/|Invalid legacy environment variables|SEED_ADMIN_PASSWORD)/;

async function checkFiles(root, violations, directory = root) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const name = relative(root, path).replaceAll('\\', '/');
    if (
      /(?:^|\/)(?:dev\/legacy|prisma\/seed\.[cm]?[jt]s)(?:\/|$)/.test(name) ||
      entry.name === 'seed.js' ||
      entry.name === 'seed.ts'
    ) {
      violations.push(`legacy source or seed ${name}`);
    } else if (entry.isDirectory() && entry.name !== 'node_modules') {
      await checkFiles(root, violations, path);
    } else if (entry.isFile() && /(?:\.(?:[cm]?js|map)|\.nft\.json)$/.test(entry.name)) {
      if (legacyCode.test(await readFile(path, 'utf8'))) violations.push(`legacy code in ${name}`);
    }
  }
}

export async function checkProductArtifacts(web = '.next', worker = 'dist') {
  const violations = [];
  const standalone = join(web, 'standalone');
  for (const build of [web, join(standalone, '.next')]) {
    await checkWebManifests(build, violations);
  }
  for (const file of ['worker.js', 'migrate.js']) {
    if (!(await stat(join(worker, file))).isFile())
      throw new Error(`Missing worker artifact ${file}.`);
  }
  await checkFiles(join(web, 'server'), violations);
  await checkFiles(standalone, violations);
  await checkFiles(worker, violations);
  if (violations.length) throw new Error(violations.join('\n'));
}

if (import.meta.main) {
  try {
    await checkProductArtifacts();
    console.log('Product web and worker artifacts passed the legacy boundary check.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

import { isBuiltin } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nextTs from 'eslint-config-next/typescript';

const sourceRoot = fileURLToPath(new URL('../src', import.meta.url));
const legacyRoot = fileURLToPath(new URL('../dev/legacy/src', import.meta.url));
const webCode = /^(?:actions|app|components)(?:\/|$)/;
const serverEntry =
  /^app\/(?:.*\/)?(?:page|layout|template|loading|error|global-error|not-found|global-not-found|route|default)$/;
const sharedCode = /^(?:components|lib|messages|types)\//;
const serviceCode = /^services(?:\/|$)/;
const webLib =
  /^lib\/(?:action-result|auth|env|prisma|admin-session|admin-oidc|guest-session|http|network-identity|pilot-account|pilot-catalog|pilot-http)(?:\/|$)/;
const runtimeCode = /^(?:runtime|worker)(?:\/|$)/;
const database = /^(?:@prisma\/client|lib\/prisma|pg|pg-boss)(?:\/|$)/;
const serverPackage = /^(?:next\/(?:headers|cache|server)|bcryptjs|pino|server-only)(?:\/|$)/;
const framework = /^(?:next|react|react-dom)(?:\/|$)/;

function fromSourceRoot(filePath, root = sourceRoot) {
  return path
    .relative(root, filePath)
    .replaceAll('\\', '/')
    .replace(/\.[cm]?[jt]sx?$/, '');
}

function resolveTarget(filename, specifier, legacy) {
  if (specifier.startsWith('@/'))
    return fromSourceRoot(path.resolve(sourceRoot, specifier.slice(2)));
  if (legacy && specifier.startsWith('@legacy/')) {
    return fromSourceRoot(path.resolve(legacyRoot, specifier.slice(8)), legacyRoot);
  }
  if (specifier.startsWith('.') || path.isAbsolute(specifier)) {
    const target = path.resolve(path.dirname(filename), specifier);
    const local = fromSourceRoot(target, legacyRoot);
    return legacy && !local.startsWith('../') ? local : fromSourceRoot(target);
  }
  return specifier;
}

function isServerLib(moduleName) {
  return webLib.test(moduleName) || moduleName === 'lib/logger';
}

function restriction(importer, target, isClient, legacy) {
  if (!legacy && /^(?:@legacy\/|\.\.\/dev\/legacy(?:\/|$))/.test(target)) {
    return 'Product code cannot import the local Users reference.';
  }
  const isShared = sharedCode.test(importer) && !isServerLib(importer);
  const isAppIsland = importer.startsWith('app/') && !serverEntry.test(importer);
  const isServerDependency =
    isServerLib(target) ||
    runtimeCode.test(target) ||
    database.test(target) ||
    serverPackage.test(target) ||
    isBuiltin(target) ||
    serviceCode.test(target) ||
    serverEntry.test(target) ||
    target === 'instrumentation' ||
    target === 'proxy';

  if ((isClient || isShared || isAppIsland) && isServerDependency) {
    return 'Client and shared code must import server actions, shared utilities or types for server data.';
  }

  if (
    (serverEntry.test(importer) || importer.startsWith('actions/')) &&
    (database.test(target) || runtimeCode.test(target))
  ) {
    return 'Pages, route handlers and server actions access the database through services.';
  }

  if (
    serviceCode.test(importer) &&
    (framework.test(target) ||
      webCode.test(target) ||
      target === 'server-only' ||
      target === 'lib/auth')
  ) {
    return 'Services are framework-free. Keep Next.js and React behavior at the web entry point.';
  }

  if (
    runtimeCode.test(importer) &&
    (framework.test(target) ||
      webCode.test(target) ||
      webLib.test(target) ||
      target === 'server-only')
  ) {
    return 'Runtime and worker code must run in plain Node without web wrappers.';
  }

  if (/^(?:actions|lib)\//.test(importer) && /^(?:app|components)\//.test(target)) {
    return 'Actions and utilities must not depend on pages or components.';
  }
}

function isTypeOnly(node) {
  return (
    node.importKind === 'type' ||
    node.exportKind === 'type' ||
    (node.specifiers?.length > 0 &&
      node.specifiers.every(
        (specifier) => specifier.importKind === 'type' || specifier.exportKind === 'type',
      ))
  );
}

const architectureImports = {
  meta: { type: 'problem', schema: [], messages: { forbidden: '{{reason}}' } },
  create(context) {
    const local = fromSourceRoot(context.filename, legacyRoot);
    const legacy = !local.startsWith('../');
    const importer = legacy ? local : fromSourceRoot(context.filename);
    const isClient = context.sourceCode.ast.body.some((node) => node.directive === 'use client');

    function check(source) {
      const specifier =
        source?.type === 'TemplateLiteral' && source.expressions.length === 0
          ? source.quasis[0].value.cooked
          : source?.value;
      if (typeof specifier !== 'string') return;
      const target = resolveTarget(context.filename, specifier, legacy);
      const reason = restriction(importer, target, isClient, legacy);
      if (reason) context.report({ node: source, messageId: 'forbidden', data: { reason } });
    }

    function checkStatic(node) {
      if (!isTypeOnly(node)) check(node.source);
    }

    return {
      ImportDeclaration: checkStatic,
      ExportNamedDeclaration: checkStatic,
      ExportAllDeclaration: checkStatic,
      ImportExpression: (node) => check(node.source),
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require')
          check(node.arguments[0]);
      },
      TSImportEqualsDeclaration(node) {
        if (!isTypeOnly(node)) check(node.moduleReference.expression);
      },
    };
  },
};

const architectureConfig = [
  ...nextTs,
  {
    files: ['{src,dev/legacy/src}/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}'],
    plugins: { 'jeeb-plan': { rules: { 'architecture-imports': architectureImports } } },
    rules: { 'jeeb-plan/architecture-imports': 'error' },
  },
];

export default architectureConfig;

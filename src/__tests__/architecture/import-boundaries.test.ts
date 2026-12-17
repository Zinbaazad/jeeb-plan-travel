import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ overrideConfigFile: 'scripts/architecture-imports.mjs' });

async function architectureViolations(filePath: string, code: string) {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages.filter((message) => message.ruleId === 'jeeb-plan/architecture-imports');
}

describe('architecture import boundaries', () => {
  it.each([
    ['src/components/client.tsx', "import { loadWebEnv } from '@/runtime/env';"],
    ['src/app/page.tsx', "'use client'; import { loadWebEnv } from '../runtime/env.js';"],
    ['src/app/error.tsx', "'use client'; export { logger } from '@/lib/logger';"],
    ['src/app/planner/planner-form.tsx', "void import('@/worker/index');"],
    ['src/components/client.tsx', 'void import(`@/runtime/env`);'],
    ['src/components/client.tsx', "import { fromError } from '@/lib/action-result';"],
    ['src/components/client.tsx', "import { listPilotPlaces } from '@/lib/pilot-catalog';"],
    ['src/components/client.tsx', "import { readPilotMember } from '@/lib/pilot-account';"],
    ['src/lib/format.ts', "export * from './env';"],
    ['src/app/api/health/route.ts', "import { prisma } from '@/lib/prisma';"],
    ['src/app/(site)/page.tsx', "import { createPrismaClient } from '../../runtime/database';"],
    ['src/actions/catalog.ts', "import { PrismaClient } from '@prisma/client';"],
    ['src/services/catalog/read.ts', "import { cookies } from 'next/headers';"],
    ['src/services/catalog/read.ts', "import { Logo } from '../../components/layout/Logo';"],
    ['src/runtime/database.ts', "import 'server-only';"],
    ['src/worker/index.ts', "import { prisma } from '../lib/prisma';"],
    ['src/worker/index.ts', "import { useState } from 'react';"],
    ['src/app/page.tsx', "import { loginAction } from '@legacy/actions/auth.actions';"],
    ['src/runtime/database.ts', "import '../../dev/legacy/seed.ts';"],
    ['dev/legacy/src/components/form.tsx', "import { getPrisma } from '@legacy/lib/prisma';"],
  ])('rejects private or cross-layer imports in %s', async (filePath, code) => {
    expect(await architectureViolations(filePath, code)).toHaveLength(1);
  });

  it.each([
    ['src/app/page.tsx', "import { listItems } from '@/services/catalog/read';"],
    ['src/app/error.tsx', "'use client'; import { type Prisma } from '@prisma/client';"],
    ['src/components/forms.tsx', "import { save } from '@/actions/catalog';"],
    ['src/actions/catalog.ts', "'use server'; import { ok } from '@/lib/action-result';"],
    [
      'src/app/api/health/route.ts',
      "import { checkDatabase } from '@/services/ops/database-health';",
    ],
    ['src/services/ops/database-health.ts', "import { prisma } from '@/lib/prisma';"],
    ['src/worker/index.ts', "import { createPrismaClient } from '@/runtime/database';"],
    ['src/worker/index.ts', "import { logger } from '@/lib/logger';"],
    ['src/instrumentation.ts', "void import('@/runtime/env');"],
    [
      'dev/legacy/src/components/form.tsx',
      "import { loginAction } from '@legacy/actions/auth.actions';",
    ],
  ])('allows supported imports in %s', async (filePath, code) => {
    expect(await architectureViolations(filePath, code)).toEqual([]);
  });
});

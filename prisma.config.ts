import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

if (process.env.JEEB_MIGRATION_RUNTIME !== '1') config({ quiet: true });

/** Prisma CLI configuration (replaces the deprecated `package.json#prisma` block). */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
});

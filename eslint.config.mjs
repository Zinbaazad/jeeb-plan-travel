import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import architectureConfig from './scripts/architecture-imports.mjs';

// ─── UI import boundary ─────────────────────────────────────────────────
// UI primitives may only be imported inside src/components/ui/**. App code
// goes through '@/components/UiComponents' or '@/components/ui/*' so RTL/LTR
// behaviour, direction and locale stay consistent.
const UI_PRIMITIVE_REGEX = '^(@radix-ui/|sonner$|react-day-picker(/|$)|input-otp$)';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...architectureConfig,

  {
    files: ['{src,dev/legacy/src}/**/*.{ts,tsx}'],
    ignores: ['src/components/ui/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: UI_PRIMITIVE_REGEX,
              message:
                "Import UI from '@/components/UiComponents' or '@/components/ui/*' so RTL/LTR and locale behaviour stay consistent.",
            },
          ],
        },
      ],
    },
  },

  globalIgnores([
    '**/.next/**',
    'out/**',
    'build/**',
    'dist/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    '**/next-env.d.ts',
    '.claude/**',
    '.beads/**',
  ]),
]);

export default eslintConfig;

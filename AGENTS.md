# AGENTS.md — jeeb-plan

Rules for any coding agent (Claude Code, Cursor, Codex, Copilot) working in this repository.

## What this is

A locale-profile-driven web application built on Next.js 16 (App Router), React 19, Tailwind CSS 4,
Prisma 6 and PostgreSQL. One locale: Persian / RTL / Jalali.
The current baseline uses local password authentication and cookie sessions. Read `docs/PRD.md`
for the product overview. Use `docs/specs/product-spec.md` for product behavior and acceptance,
`docs/specs/tech-spec.md` for implementation contracts, `docs/specs/design-scope.md` for MVP design,
and `docs/implementation-plan.md` for task order and gates. Architecture decisions live in
`docs/decisions/`.

Framework docs matching the installed Next.js version are bundled at
`node_modules/next/dist/docs/`. Prefer them over training data.

## What ships, what does not

Match a spec against this table before designing. The table describes the baseline. Use the
product specifications for the guest session, deployed admin identity, product routes and worker.

| Area          | Included                                                                                                                                                                              | Not included → where it would go                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth          | Username + password, httpOnly cookie sessions with hashed tokens (`@/lib/auth`, `auth.service.ts`), per-username login throttle (in-memory, one replica), `SKIP_AUTH` for UI-only dev | Guest sessions and independent OIDC/MFA admin authentication use separate services and credentials as specified.                                                     |
| Authorisation | Two roles `ADMIN` / `USER` (`UserRole` enum), `requireAuth()` / `requireAdmin()`; the admin layout and every admin page guard themselves                                              | Permissions, per-record ownership, more roles → extend the enum, add `requireRole()` to `@/lib/auth`, put ownership checks in services                               |
| Users         | Admin list / create / edit / activate / deactivate / reset password; deactivation and reset revoke sessions; no paging (one `findMany`)                                               | Self-registration, profile page, avatars, paging or search → a module in the Users shape; paging is added to the service and the table together                      |
| Data          | Prisma 6 + PostgreSQL, committed migrations, seed, `prismaMock` and factories for unit tests, `ServiceError` for expected failures                                                    | Soft delete, audit log, multi-tenancy, full-text search, transactions helpers → schema + services per module; nothing generic exists                                 |
| UI            | Local shadcn kit behind one barrel, app shell (sidebar, header, theme toggle, Toaster), forms via `react-hook-form` + `FormField`, `<Ltr>`                                            | Server-side data tables (paging, sorting, filtering), charts, rich text, file pickers, drag and drop → a component under `components/ui/`, exported from the barrel  |
| Locale        | One profile: language, direction, calendar, numerals, time zone, currency; `t()` / `tp()` dictionary; `@/lib/format` for numbers, dates, currency, relative time                      | Runtime language switching, per-user locale, translation management → out of scope by design (decision 003)                                                          |
| Files, email  | —                                                                                                                                                                                     | Upload / storage, email, SMS, push → one service per provider under `services/`, keys through `env.ts`, called from actions or route handlers, never from components |
| Background    | —                                                                                                                                                                                     | A separate worker and pg-boss queue are defined in the technical specification.                                                                                      |
| API           | `/api/health`; the local reference module mutates through server actions returning `ActionResult`                                                                                     | The product JSON API uses Node Route Handlers under `app/api/` with the access rules in the technical specification.                                                 |
| Public pages  | `/` and `/login` (`src/proxy.ts`)                                                                                                                                                     | Product pages use `(site)` with public discovery and owner-guarded private reads. The deployed data admin uses `(admin)`.                                            |
| Ops           | Docker image + compose, CI (lint, unit, build, e2e, image), Renovate, pino logging, security headers, health probe                                                                    | Error tracking, metrics, feature flags → `@/lib/logger` is the seam; config through `env.ts`                                                                         |
| Persian       | `@/lib/persian` input normalisation, `@/lib/validators/iran` (national ID, mobile, SHEBA, card, postal code), Persian digits and Jalali dates through the profile                     | —                                                                                                                                                                    |

## Layout of the code

```
src/
  app/
    layout.tsx        Document shell only: html/body, font, theme, DirectionProvider, Toaster
    page.tsx          Public home
    (auth)/login/     Bare pages (no app chrome)
    (app)/            Authenticated area: layout.tsx runs requireAuth() and renders the shell
      admin/          Admin-only (admin/layout.tsx runs requireAdmin())
    api/health/       Readiness probe, excluded from auth
  actions/            Server actions: authorise → validate (zod) → call a service → revalidate
  services/           Business logic. Framework-free: no next/*, no React, no cookies
  components/
    ui/               Locally owned shadcn components (RTL mode); the only place UI primitives are imported
    UiComponents.tsx  Barrel: the single UI import surface for app code
    layout/           App shell: Sidebar, Header, Logo, providers
  lib/
    locale.ts         Locale profile (lang, dir, calendar, numerals, tz, currency) — source of truth
    t.ts              t() / tp() message lookup; strings live in src/messages/
    format.ts         Intl formatting: numbers, currency, dates, relative time, lists, plural, sort
    persian.ts        Input normalisation (digits, Arabic/Persian characters)
    validators/       Iranian identifiers (national ID, mobile, SHEBA, card, postal code)
    validations/      zod schemas per module, shared by server and client
    env.ts            Validated environment (server-only)
    auth.ts           getSession / requireAuth / requireAdmin (server-only)
    action-result.ts  ActionResult<T>, ok(), fail(), fromZodError(), fromError()
    errors.ts         ServiceError
    navigation.ts     Single nav config for sidebar and header title
    prisma.ts, logger.ts, session-cookie.ts, preferences.ts, app-config.ts, theme.ts, utils.ts
  messages/           User-facing strings: index.ts exports the project's one dictionary
  types/              Shared TypeScript types
  __tests__/          Vitest unit tests (mirrors src/) + factories + prisma mock
prisma/               schema.prisma, migrations/, seed.ts; prisma.config.ts at the root
e2e/                  Playwright config and specs (locators read copy through t())
scripts/              new-module.mjs scaffold, rtl-smoke-check.mjs
```

**The reference module is Users**: `lib/validations/user.ts` → `services/user.service.ts` →
`actions/user.actions.ts` → `app/(app)/admin/users/*` → tests under `src/__tests__/` and `e2e/`.
`npm run new:module <name>` scaffolds a new module in the same shape.

## Layering (enforced by ESLint)

| Layer                                       | May import                                                                                                   | Must not import                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `components/**`, client islands in `app/**` | `@/components`, `@/lib` (non-server), `@/actions`, types                                                     | `@/lib/prisma`, `@/services/*`, `@prisma/client` values, UI primitive packages |
| `app/**/page.tsx`, `layout.tsx`, `route.ts` | services, `@/lib/auth`, components. Writes through services are allowed in specified product Route Handlers. | `@/lib/prisma` directly                                                        |
| `actions/**`                                | services, `@/lib/*`, validations                                                                             | components, `@/lib/prisma`                                                     |
| `services/**`                               | `@/lib/prisma`, `@/lib/env`, `@/lib/t`, other services                                                       | `next/*`, `react`, components, actions                                         |
| `lib/**`                                    | other lib modules                                                                                            | components, actions, services                                                  |
| `components/ui/**`                          | `@radix-ui/*`, `sonner`, `react-day-picker`, `input-otp`                                                     | — (the only place these may be imported)                                       |

Type-only imports are always allowed. `npm run lint` fails on violations.

## How a feature is built

Use the Users flow below for the local reference shape. For the product's JSON endpoints, use
thin Node Route Handlers with the applicable access and ownership checks, shared Zod schemas,
and the response and caching rules in the technical specification. Keep domain work in services.

1. **Scaffold**: `npm run new:module <name>` creates validation, service, action, page, client island and test stubs.
2. **Schema**: add the model to `prisma/schema.prisma`, run `npm run db:migrate -- --name <change>`. Commit the migration.
3. **Strings**: add keys to the dictionary in `src/messages/`. Components call `t('key')`; never inline text.
4. **Validation**: zod schemas in `src/lib/validations/<module>.ts` with `t()` messages. Shared by server and client.
5. **Service**: pure functions. Throw `ServiceError(t('...'), 'CODE')` for expected failures.
6. **Action**: `'use server'` file. `requireAuth`/`requireAdmin` → `schema.safeParse(input)` → service → `revalidatePath` → `ActionResult`. Inputs are typed `unknown`.
7. **UI**: server `page.tsx` calls `requireAuth()` itself, reads through the service, passes data down; client islands call actions and show `toast` on the result. Forms: `react-hook-form` + `zodResolver` + `FormField`.
8. **Tests**: service tests with `prismaMock` + factories; action tests mock the service; an e2e spec for the happy path using `t()` for locators.
9. **Nav**: add the route to `src/lib/navigation.ts`.

## Non-negotiable rules

### Database

- Never run `prisma db push --force-reset` or `prisma migrate reset`. If a migration warns about data loss, stop and ask.
- Every schema change ships with a migration under `prisma/migrations/`.
- Index foreign keys and common filters (`@@index`).

### Security

- Passwords: bcrypt, 12 rounds. Session cookies carry a random token; the database stores its SHA-256.
- The local login throttles attempts in memory. Use the distributed admin authentication controls in the technical specification for deployment.
- Product Route Handlers enforce the endpoint's access rules, validate inputs with shared Zod schemas, and delegate writes to services. Guest and deployed admin credentials are independent.
- Every server action authorises first and validates with zod before touching a service.
- Pages guard their own data access (layouts and pages render in parallel).
- Server-only modules import `'server-only'`. Environment is read through `src/lib/env.ts`, never `process.env` in app code (the proxy is the one exception).
- User-facing error messages come from `ServiceError` or zod; unexpected errors are logged and replaced by `t('errors.unexpected')`.

### Locale and direction

- `src/lib/locale.ts` decides language, direction, calendar, numerals, time zone and currency (fixed at project setup). Never hardcode a direction, a BCP-47 tag, a numbering system or a calendar; read the profile.
- Strings go through `t()` / `tp()`. Numbers, dates and currency through `@/lib/format`.
- The UI kit is written with logical Tailwind utilities (`ms- me- ps- pe- start- end- border-s border-e rounded-s rounded-e text-start text-end`) and logical overlay sides (`side="start" | "end"` on Tooltip, Popover, DropdownMenu, Sheet content). Keep new code in the same style.

### Persian and RTL

- `npm run lint:rtl` rejects physical utilities (`ml- pl- left- text-left …`) and `side="left|right"`; it runs inside `lint:all`.
- Directional icons flip: chevrons and arrows get `rtl:rotate-180`; panel icons get `rtl:-scale-x-100`.
- Free-text input is normalised with `@/lib/persian` and gets `dir="auto"`. Inline Latin runs (usernames, codes, phones) are wrapped in `<Ltr>`. Iranian identifiers are checked with `@/lib/validators/iran`.

### UI

- Import from `@/components/UiComponents` or `@/components/ui/*`. Primitive packages are blocked elsewhere by lint.
- Theme colours come from CSS variables in `src/app/globals.css`; no hex colours in components.
- Icon-only buttons need `aria-label`. Form fields go through `FormField` so labels and errors are wired.

### Code style

- TypeScript strict. `npm run lint:all` = ESLint + RTL check + `tsc` + Prettier; it must pass before you report done.
- camelCase functions/variables, PascalCase components/types, kebab-case files. `@/*` alias; no `../../` chains.
- Keep files small and named after what they export.

## Commands

| Command                                                  | What it does                                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `npm run dev`                                            | Dev server on :3000                                                                            |
| `npm run db:up` / `db:migrate` / `db:deploy` / `db:seed` | Postgres via docker compose / create a migration / apply migrations / seed the first admin     |
| `npm run new:module <name>`                              | Scaffold a module in the reference shape                                                       |
| `npm run lint:all`                                       | ESLint, RTL check, typecheck, Prettier                                                         |
| `npm run test` / `test:coverage`                         | Vitest unit tests                                                                              |
| `npm run test:e2e`                                       | Playwright with PostgreSQL. Use another checkout and `PORT=3001` to start a second dev server. |
| `npm run build`                                          | Production build (needs a syntactically valid `DATABASE_URL`)                                  |
| `npm run deps:update`                                    | Bump dependencies to latest minor/patch (Renovate does this weekly in CI)                      |

## Definition of done

Build passes, `lint:all` passes, unit tests pass, the feature was exercised in the browser
(or an e2e spec covers it), every new string has a dictionary key, and `docs/PRD.md` reflects any
product-visible change.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

import { isAbsolute } from 'node:path';
import { z } from 'zod';

const appEnvironment = z.enum(['development', 'test', 'staging', 'production']);
type AppEnvironment = z.infer<typeof appEnvironment>;
type EnvironmentInput = Readonly<Record<string, string | undefined>>;

export type DatabaseEnv = {
  appEnv: AppEnvironment;
  databaseUrl: string;
  dbPoolMax: number;
  databaseCaPem?: string;
};

export type AdminOidcEnv = {
  issuer: string;
  clientId: string;
  clientSecret: string;
  stateSecret: string;
  requiredAcr: string;
  callback: string;
  allowHttp: boolean;
};

export class RuntimeEnvError extends Error {}

function boundedInteger(fallback: number, maximum: number) {
  return z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(maximum))
    .default(fallback);
}

const databaseUrl = z.string().refine((value) => {
  const parsed = URL.parse(value);
  return /^postgres(?:ql)?:\/\//i.test(value) && !/[#\s]/.test(value) && Boolean(parsed?.hostname);
});

const origin = z
  .string()
  .refine((value) => /^https?:\/\/[^/\\?#@\s]+\/?$/i.test(value) && URL.canParse(value))
  .transform((value) => new URL(value).origin);

const databaseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: appEnvironment.optional(),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  DB_POOL_MAX: boundedInteger(5, 50),
  DATABASE_CA_PEM: z.string().refine(isAbsolute).optional(),
});

const runtimeSchema = databaseSchema.extend({ DATABASE_URL: databaseUrl });
const workerSchema = runtimeSchema.extend({
  WORKER_REPLICA_ID: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/)
    .optional(),
});
const migrationSchema = databaseSchema.extend({ MIGRATION_DATABASE_URL: databaseUrl });
const runtimeSecret = z.string().regex(/^[A-Za-z0-9_-]{43,128}$/);

const issuerUrl = z
  .string()
  .max(1024)
  .refine((value) => {
    const url = URL.parse(value);
    return Boolean(
      url &&
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      !/[\s\\?#]/.test(value),
    );
  });

const webSchema = runtimeSchema.extend({
  PILOT_CATALOG_PATH: z.string().refine(isAbsolute).optional(),
  ADMIN_OIDC_ISSUER: issuerUrl.optional(),
  ADMIN_OIDC_CLIENT_ID: z.string().trim().min(1).max(255).optional(),
  ADMIN_OIDC_CLIENT_SECRET: z.string().min(1).max(1024).optional(),
  ADMIN_SESSION_SECRET: runtimeSecret.optional(),
  ADMIN_OIDC_REQUIRED_ACR: z.string().trim().min(1).max(255).optional(),
  RATE_LIMIT_SECRET: runtimeSecret.optional(),
  TRUSTED_INGRESS_TOKEN: runtimeSecret.optional(),
  APP_ORIGIN: origin.optional(),
  PORT: boundedInteger(3000, 65535),
  HOSTNAME: z
    .string()
    .regex(/^[A-Za-z0-9._:[\]-]+$/)
    .default('0.0.0.0'),
});

function invalidVariables(names: string[]): never {
  throw new RuntimeEnvError(
    `Invalid runtime environment variables: ${names.join(', ')}. See .env.example.`,
  );
}

function parseEnv<T>(schema: z.ZodType<T>, input: EnvironmentInput): T {
  const result = schema.safeParse(input);
  if (!result.success) invalidVariables(result.error.issues.map((issue) => String(issue.path[0])));
  return result.data;
}

function isDeployed(appEnv: AppEnvironment) {
  return appEnv === 'staging' || appEnv === 'production';
}

function hasCompatibleTls(value: string) {
  for (const [parameter, option] of new URL(value).searchParams) {
    const name = parameter.toLowerCase();
    if (name === 'sslmode' && option === 'require') continue;
    if (name === 'sslaccept' && option === 'strict') continue;
    if (
      name.startsWith('ssl') ||
      ['host', 'hostaddr', 'requiressl', 'uselibpqcompat'].includes(name)
    ) {
      return false;
    }
  }
  return true;
}

function readDatabaseConfig(
  source: z.infer<typeof databaseSchema>,
  variable: 'DATABASE_URL' | 'MIGRATION_DATABASE_URL',
  url: string,
) {
  const appEnv = source.APP_ENV ?? source.NODE_ENV;
  if ((isDeployed(appEnv) || source.DATABASE_CA_PEM) && !hasCompatibleTls(url)) {
    invalidVariables([variable]);
  }
  return {
    appEnv,
    nodeEnv: source.NODE_ENV,
    logLevel: source.LOG_LEVEL,
    databaseUrl: url,
    dbPoolMax: source.DB_POOL_MAX,
    databaseCaPem: source.DATABASE_CA_PEM,
  };
}

function readAdminOidc(
  source: z.infer<typeof webSchema>,
  appOrigin: string,
  appEnv: AppEnvironment,
): AdminOidcEnv | undefined {
  const keys = [
    'ADMIN_OIDC_ISSUER',
    'ADMIN_OIDC_CLIENT_ID',
    'ADMIN_OIDC_CLIENT_SECRET',
    'ADMIN_SESSION_SECRET',
    'ADMIN_OIDC_REQUIRED_ACR',
  ] as const;
  if (!isDeployed(appEnv) && keys.every((name) => source[name] === undefined)) return;
  const missing = keys.filter((name) => source[name] === undefined);
  if (missing.length) invalidVariables(missing);

  const issuer = new URL(source.ADMIN_OIDC_ISSUER!);
  const localhost = ['localhost', '127.0.0.1', '[::1]'];
  const allowHttp =
    issuer.protocol === 'http:' &&
    !isDeployed(appEnv) &&
    localhost.includes(new URL(appOrigin).hostname) &&
    localhost.includes(issuer.hostname);
  if (issuer.protocol !== 'https:' && !allowHttp) invalidVariables(['ADMIN_OIDC_ISSUER']);
  if (
    [
      source.RATE_LIMIT_SECRET,
      source.TRUSTED_INGRESS_TOKEN,
      source.ADMIN_OIDC_CLIENT_SECRET,
    ].includes(source.ADMIN_SESSION_SECRET)
  ) {
    invalidVariables(['ADMIN_SESSION_SECRET']);
  }

  return {
    issuer: source.ADMIN_OIDC_ISSUER!,
    clientId: source.ADMIN_OIDC_CLIENT_ID!,
    clientSecret: source.ADMIN_OIDC_CLIENT_SECRET!,
    stateSecret: source.ADMIN_SESSION_SECRET!,
    requiredAcr: source.ADMIN_OIDC_REQUIRED_ACR!,
    callback: new URL('/api/admin/auth/callback', appOrigin).href,
    allowHttp,
  };
}

export function loadWebEnv(input: EnvironmentInput = process.env) {
  const source = parseEnv(webSchema, input);
  const database = readDatabaseConfig(source, 'DATABASE_URL', source.DATABASE_URL);
  if (isDeployed(database.appEnv) && !source.APP_ORIGIN?.startsWith('https://')) {
    invalidVariables(['APP_ORIGIN']);
  }
  const appOrigin = source.APP_ORIGIN ?? `http://localhost:${source.PORT}`;
  const fixture =
    !isDeployed(database.appEnv) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(appOrigin).hostname);
  if (!source.RATE_LIMIT_SECRET && (!fixture || source.TRUSTED_INGRESS_TOKEN)) {
    invalidVariables(['RATE_LIMIT_SECRET']);
  }
  if (source.TRUSTED_INGRESS_TOKEN && source.TRUSTED_INGRESS_TOKEN === source.RATE_LIMIT_SECRET) {
    invalidVariables(['TRUSTED_INGRESS_TOKEN']);
  }
  return {
    ...database,
    appOrigin,
    rateLimitSecret: source.RATE_LIMIT_SECRET ?? 'loopback-unverified-quota-v1',
    trustedIngressToken: source.TRUSTED_INGRESS_TOKEN,
    pilotCatalogPath: source.PILOT_CATALOG_PATH,
    adminOidc: readAdminOidc(source, appOrigin, database.appEnv),
    port: source.PORT,
    hostname: source.HOSTNAME,
  };
}

export function loadWorkerEnv(input: EnvironmentInput = process.env) {
  const source = parseEnv(workerSchema, input);
  return {
    ...readDatabaseConfig(source, 'DATABASE_URL', source.DATABASE_URL),
    replicaId: source.WORKER_REPLICA_ID,
  };
}

export function loadMigrationEnv(input: EnvironmentInput = process.env) {
  const source = parseEnv(migrationSchema, input);
  return readDatabaseConfig(source, 'MIGRATION_DATABASE_URL', source.MIGRATION_DATABASE_URL);
}

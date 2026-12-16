# جیب پلن

جیب پلن وب‌اپ فارسی برای کشف تفریح و برنامه‌ریزی گردش و سفر کوتاه بر اساس زمان، همراهان و بودجه است. اولین عرضه روی جاذبه‌های ثابت تهران تمرکز دارد.

## راه‌اندازی محلی

پیش‌نیازها Node.js 24.23.0 مطابق `.nvmrc`، npm 11.21.3 و PostgreSQL 17 هستند. برای PostgreSQL موجود، `DATABASE_URL` و `MIGRATION_DATABASE_URL` را در `.env` روی دیتابیس توسعه تنظیم کنید. در صورت استفاده از Docker Compose، `npm.cmd run db:up` دیتابیس محلی را روی loopback در دسترس قرار می‌دهد.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run db:generate
npm.cmd run build:worker
node --env-file-if-exists=.env dist/migrate.js
npm.cmd run dev -- --hostname 127.0.0.1
```

[صفحهٔ آغاز](http://localhost:3000) عمومی است. [آمادگی برنامه](http://localhost:3000/api/health/ready) اتصال PostgreSQL و نسخهٔ جدول‌های برنامه و صف را بررسی می‌کند. مسیر `/admin` از جریان OIDC استفاده می‌کند و پیکربندی ارائه‌دهندهٔ واقعی در انتظار Q-05 است.

### پایلوت تهران

پایلوت سه مسیر دارد. مکان‌های بررسی‌شده را در خانه ببینید، برای یک بازدید حضوری برنامه بسازید و برنامه را در همین مرورگر ذخیره کنید. بودجه برای هزینهٔ ورودی گروه است. زمان فرم، بازهٔ حضور در محل به وقت تهران است.

برای نمونهٔ محلی، پس از مهاجرت دیتابیس توسعه در PowerShell اجرا کنید.

```powershell
$fixturePath = Join-Path ([System.IO.Path]::GetTempPath()) "jeeb-pilot-$([Guid]::NewGuid()).json"
node tests/fixtures/pilot-catalog.mjs $fixturePath
$env:PILOT_CATALOG_PATH = $fixturePath
npm.cmd run dev -- --hostname 127.0.0.1
```

سطر `PILOT_FIXTURE_DATE` تاریخ بازدید نمونه را نشان می‌دهد. برای آزمون کامل مرورگر، همین مقدار را در متغیر محیطی `PILOT_FIXTURE_DATE` بگذارید. فایل نمونه مخصوص محیط توسعه و تست است. برای انتشار، وب فایل بررسی‌شدهٔ کاتالوگ را از مسیر مطلق `PILOT_CATALOG_PATH` می‌خواند. بدون پیکربندی کاتالوگ، صفحهٔ کشف حالت خالی نشان می‌دهد. تأیید داده و مجوز منبع در Q-02 ثبت می‌شود. [دامنهٔ پایلوت](docs/decisions/022-tehran-first-pilot.md)

### اجرای ابزار مرجع مدیریت کاربران

ابزار محلی `dev/legacy` را با دیتابیس توسعهٔ جداگانه اجرا کنید. در نشست PowerShell این ابزار، `DATABASE_URL` و `MIGRATION_DATABASE_URL` را روی همان دیتابیس و `APP_ENV` را روی `development` تنظیم کنید. برای ساخت حساب محلی، `SEED_ADMIN_PASSWORD` را در محیط همان فرایند قرار دهید.

```powershell
node --env-file-if-exists=.env dist/migrate.js
npm.cmd run seed:dev
npm.cmd run legacy:dev -- --port 3194
```

[ورود ابزار مرجع](http://localhost:3194/login) روی loopback در دسترس است. اجرای دوبارهٔ seed رمز حساب موجود را عوض نمی‌کند.

### پشتهٔ کانتینری محلی

روی محیطی که Docker Compose دارد، این فرمان‌ها وب و worker محلی را از دو هدف Dockerfile می‌سازند و اجرا می‌کنند.

```bash
docker compose config -q
docker compose up --build -d
curl -fsS http://localhost:3000/api/health
```

سرویس `migrate` پس از آماده‌شدن PostgreSQL اجرا می‌شود. پس از موفقیت آن، وب و worker با نقش‌های جداگانهٔ دیتابیس بالا می‌آیند. Compose وب را روی `127.0.0.1:3000` منتشر می‌کند. فرمان `npm run db:up` برای اجرای `npm run dev`، تنها PostgreSQL را روی `127.0.0.1:5432` در دسترس می‌گذارد.

### اجرای دوباره نصب پرتابل ویندوز

در محیطی که با نسخه پرتابل آماده شده، این دستورات PostgreSQL موجود را در صورت نیاز شروع می‌کنند و وب‌اپ را اجرا می‌کنند.

```powershell
$devtools = Join-Path ([System.IO.Path]::GetTempPath()) 'jeeb-plan-devtools'
$nodeBin = Join-Path $devtools 'node-v24.23.0-win-x64'
$env:Path = "$nodeBin;$env:Path"
$pgCtl = Join-Path $devtools 'postgres17/package/native/bin/pg_ctl.exe'
$pgData = Join-Path $devtools 'jeeb-plan-postgres-local'
$pgLog = Join-Path $devtools 'jeeb-plan-postgres-local.log'
& $pgCtl status -D $pgData
if ($LASTEXITCODE -ne 0) {
    & $pgCtl start -D $pgData -l $pgLog -o '-h 127.0.0.1 -p 5432' -w
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL startup failed.' }
}
npm.cmd run dev -- --hostname 127.0.0.1
```

## بررسی تغییرات

```powershell
npm.cmd run lint:all
npm.cmd run test
npm.cmd run build:worker
npm.cmd run build
npm.cmd run check:product-artifact
```

برای آزمون یکپارچهٔ صف، مهاجرت و worker، `TEST_DATABASE_URL` را روی دیتابیس آزمایشی PostgreSQL 17 با امکان ساخت نقش و دیتابیس آزمایشی تنظیم کنید و `npm.cmd run test:integration` را اجرا کنید. CI برای این آزمون‌ها دیتابیس `queue_test` را می‌سازد.

برای Playwright، دو دیتابیس آزمایشی جداگانه را مهاجرت دهید و نشانی آن‌ها را در `DATABASE_URL` برای محصول و `LEGACY_DATABASE_URL` برای ابزار مرجع قرار دهید. حساب ورود رمزی فقط در دیتابیس ابزار مرجع ساخته می‌شود. حساب OIDC آزمایشی با دادهٔ همان تست در دیتابیس محصول آماده می‌شود.

```powershell
$env:APP_ENV = 'test'
$env:MIGRATION_DATABASE_URL = $env:DATABASE_URL
node dist/migrate.js
$env:MIGRATION_DATABASE_URL = $env:LEGACY_DATABASE_URL
node dist/migrate.js
$previousDatabase = $env:DATABASE_URL
$env:DATABASE_URL = $env:LEGACY_DATABASE_URL
npm.cmd run seed:dev
$env:DATABASE_URL = $previousDatabase
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

مقدار `SEED_ADMIN_PASSWORD` را برای دیتابیس آزمایشی تنظیم کنید تا seed و تست از همان حساب استفاده کنند. Playwright صادرکنندهٔ OIDC آزمایشی را روی loopback اجرا می‌کند. پروژه‌های `guest`، `admin`، `local-auth` و `local` مرورگر و دادهٔ مربوط به هر مسیر را بررسی می‌کنند.

فرمان یک‌باراجرای `node dist/migrate.js` تنظیمات اتصال را از `MIGRATION_DATABASE_URL` می‌گیرد. پس از مهاجرت، worker با `node dist/worker.js` و `DATABASE_URL` مخصوص نقش worker اجرا می‌شود. مقادیر اتصال را در محیط همان فرایند تزریق کنید. [تصمیم مهاجرت و توقف worker](docs/decisions/012-worker-and-release-migration.md)

### بررسی مبنای Linux در CI

گردش‌کار CI روی `ubuntu-latest` نصب تمیز از lockfile، تولید Prisma، بررسی کیفیت و build وب و worker را بدون اعتبارنامهٔ زمان اجرا انجام می‌دهد. گزارش آن نسخهٔ Node و npm، ABI و وابستگی‌های نصب‌شده را ثبت می‌کند. تست مرورگر روی سرویس PostgreSQL 17 با اجرای migration پایه انجام می‌شود. کار Docker دو هدف را با digest پایهٔ Debian slim می‌سازد و اجرای Compose را روی دیتابیس خالی، دیتابیس نسخهٔ پایه و شکست migration بررسی می‌کند. [شواهد و وضعیت بررسی](docs/runbooks/staging-evidence.md)

## مستندات توسعه

- [برنامهٔ پیاده‌سازی، ترتیب کارها و شروط عرضه](docs/implementation-plan.md)
- [نمایه محصول و وضعیت پایه](docs/PRD.md)
- [مشخصات محصول و معیارهای پذیرش](docs/specs/product-spec.md)
- [مشخصات فنی و قرارداد استقرار](docs/specs/tech-spec.md)
- [محدوده طراحی MVP و توکن‌های مصوب](docs/specs/design-scope.md)
- [تصمیم‌های معماری و کامیت مبنا](docs/decisions/README.md) و [راهنمای توسعه](AGENTS.md)

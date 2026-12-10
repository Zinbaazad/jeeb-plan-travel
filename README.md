# جیب پلن

جیب پلن وب‌اپ فارسی برای کشف تفریح و برنامه‌ریزی گردش و سفر کوتاه بر اساس زمان، همراهان و بودجه است. اولین عرضه روی جاذبه‌های ثابت تهران تمرکز دارد.

## راه‌اندازی محلی

پیش‌نیازها Node.js 24.23.0 مطابق `.nvmrc`، npm 11.21.3 و Docker Compose یا PostgreSQL 17 هستند. در PowerShell و از ریشه پروژه اجرا کنید.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:up
npm.cmd run db:deploy
```

برای PostgreSQL محلی، مقدار `DATABASE_URL` در `.env` را تنظیم کنید و از سرویس موجود استفاده کنید. برای ساخت حساب مدیر محلی، `SEED_ADMIN_PASSWORD` را در `.env` وارد کنید و سپس دو دستور زیر را اجرا کنید. اجرای دوباره seed رمز حساب موجود را عوض نمی‌کند.

```powershell
npm.cmd run db:seed
npm.cmd run dev -- --hostname 127.0.0.1
```

صفحه آغاز در [localhost:3000](http://localhost:3000) و مدیریت کاربران در [مسیر مدیریت](http://localhost:3000/admin/users) است. [آمادگی دیتابیس](http://localhost:3000/api/health) اتصال PostgreSQL را بررسی می‌کند.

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
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

برای تست مرورگر از دیتابیس محلی جداگانه با migration و حساب مدیر seedشده استفاده کنید. تست مدیریت کاربران در این دیتابیس حساب آزمایشی می‌سازد. Playwright مشخصات حساب مدیر را از `.env` می‌خواند. در اجرای محلی، اگر وب‌اپِ متصل به دیتابیس تست روی `BASE_URL` آماده باشد، Playwright همان سرور را استفاده می‌کند. برای اجرای هم‌زمان دو سرور `next dev`، از checkout جداگانه و پورت متفاوت استفاده کنید. برای اجرای تست با Edge نصب‌شده می‌توانید `PLAYWRIGHT_CHROMIUM_CHANNEL=msedge` را تنظیم کنید.

برای آزمون یکپارچهٔ صف، مهاجرت و worker، `TEST_DATABASE_URL` را روی یک دیتابیس آزمایشی PostgreSQL 17 با امکان ساخت نقش و دیتابیس آزمایشی تنظیم کنید و فرمان‌های زیر را اجرا کنید. در CI دیتابیس جداگانهٔ `queue_test` ساخته می‌شود.

```powershell
npm.cmd run build:worker
npm.cmd run test:integration
```

فرمان یک‌باراجرای `node dist/migrate.js` تنظیمات اتصال را از `MIGRATION_DATABASE_URL` می‌گیرد. پس از مهاجرت، worker با `node dist/worker.js` و `DATABASE_URL` مخصوص نقش worker اجرا می‌شود. در محیط اجرا مقادیر اتصال را از تنظیمات محرمانهٔ همان فرایند تزریق کنید. [تصمیم مهاجرت و توقف worker](docs/decisions/012-worker-and-release-migration.md)

### بررسی مبنای Linux در CI

گردش‌کار CI روی `ubuntu-latest` نصب تمیز از lockfile، تولید Prisma، بررسی کیفیت و build وب و worker را بدون اعتبارنامهٔ زمان اجرا انجام می‌دهد. گزارش آن نسخهٔ Node و npm، ABI و وابستگی‌های نصب‌شده را ثبت می‌کند. تست مرورگر روی سرویس PostgreSQL 17 با اجرای migration پایه انجام می‌شود. کار Docker دو هدف را با digest پایهٔ Debian slim می‌سازد و اجرای Compose را روی دیتابیس خالی، دیتابیس نسخهٔ پایه و شکست migration بررسی می‌کند. [شواهد و وضعیت بررسی](docs/runbooks/staging-evidence.md)

## مستندات توسعه

- [برنامهٔ پیاده‌سازی، ترتیب کارها و شروط عرضه](docs/implementation-plan.md)
- [نمایه محصول و وضعیت پایه](docs/PRD.md)
- [مشخصات محصول و معیارهای پذیرش](docs/specs/product-spec.md)
- [مشخصات فنی و قرارداد استقرار](docs/specs/tech-spec.md)
- [محدوده طراحی MVP و توکن‌های مصوب](docs/specs/design-scope.md)
- [تصمیم‌های معماری و کامیت مبنا](docs/decisions/README.md) و [راهنمای توسعه](AGENTS.md)

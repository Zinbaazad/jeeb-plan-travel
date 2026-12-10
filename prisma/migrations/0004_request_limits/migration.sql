CREATE TABLE "request_limits" (
    "bucket_key" VARCHAR(64) NOT NULL,
    "used" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "request_limits_pkey" PRIMARY KEY ("bucket_key"),
    CONSTRAINT "request_limits_digest_format" CHECK ("bucket_key" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "request_limits_positive_use" CHECK ("used" > 0)
);

CREATE INDEX "request_limits_expires_at_idx" ON "request_limits"("expires_at");

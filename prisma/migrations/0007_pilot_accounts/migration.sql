CREATE TABLE "pilot_accounts" (
    "id" UUID NOT NULL,
    "username" VARCHAR(32) NOT NULL,
    "password_hash" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pilot_accounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pilot_accounts_username_format" CHECK ("username" ~ '^[a-z0-9][a-z0-9._-]{2,31}$')
);

CREATE UNIQUE INDEX "pilot_accounts_username_key" ON "pilot_accounts"("username");

CREATE TABLE "pilot_member_sessions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL,
    "absolute_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    CONSTRAINT "pilot_member_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pilot_member_sessions_token_hash_format" CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "pilot_member_sessions_expiry" CHECK ("absolute_expires_at" > "created_at"),
    CONSTRAINT "pilot_member_sessions_account_id_fkey"
        FOREIGN KEY ("account_id") REFERENCES "pilot_accounts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "pilot_member_sessions_token_hash_key" ON "pilot_member_sessions"("token_hash");
CREATE INDEX "pilot_member_sessions_account_id_idx" ON "pilot_member_sessions"("account_id");
CREATE INDEX "pilot_member_sessions_absolute_expires_at_idx" ON "pilot_member_sessions"("absolute_expires_at");

ALTER TABLE "saved_pilot_plans" ALTER COLUMN "owner_session_id" DROP NOT NULL;
ALTER TABLE "saved_pilot_plans" ADD COLUMN "owner_account_id" UUID;
ALTER TABLE "saved_pilot_plans"
    ADD CONSTRAINT "saved_pilot_plans_single_owner" CHECK (
        ("owner_session_id" IS NULL) <> ("owner_account_id" IS NULL)
    ),
    ADD CONSTRAINT "saved_pilot_plans_owner_account_id_fkey"
        FOREIGN KEY ("owner_account_id") REFERENCES "pilot_accounts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "saved_pilot_plans_owner_account_id_plan_token_hash_key"
    ON "saved_pilot_plans"("owner_account_id", "plan_token_hash");
CREATE INDEX "saved_pilot_plans_owner_account_id_created_at_id_idx"
    ON "saved_pilot_plans"("owner_account_id", "created_at" DESC, "id" DESC);

CREATE TABLE "saved_pilot_plans" (
    "id" UUID NOT NULL,
    "owner_session_id" UUID NOT NULL,
    "plan_token_hash" VARCHAR(64) NOT NULL,
    "place_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "adult_count" INTEGER NOT NULL,
    "total_irr" BIGINT NOT NULL,
    "verified_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_pilot_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "saved_pilot_plans_token_hash_format" CHECK ("plan_token_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "saved_pilot_plans_positive_adult_count" CHECK ("adult_count" > 0),
    CONSTRAINT "saved_pilot_plans_nonnegative_total" CHECK ("total_irr" >= 0),
    CONSTRAINT "saved_pilot_plans_time_order" CHECK ("starts_at" < "ends_at"),
    CONSTRAINT "saved_pilot_plans_owner_session_id_fkey"
        FOREIGN KEY ("owner_session_id") REFERENCES "guest_sessions"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "saved_pilot_plans_owner_session_id_plan_token_hash_key"
    ON "saved_pilot_plans"("owner_session_id", "plan_token_hash");
CREATE INDEX "saved_pilot_plans_owner_session_id_created_at_id_idx"
    ON "saved_pilot_plans"("owner_session_id", "created_at" DESC, "id" DESC);

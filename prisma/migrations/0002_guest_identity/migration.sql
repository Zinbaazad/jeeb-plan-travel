CREATE TABLE "cities" (
    "id" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

INSERT INTO "cities" ("id", "timezone") VALUES ('tehran', 'Asia/Tehran');

CREATE TABLE "guest_sessions" (
    "id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "home_city_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "absolute_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "guest_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "guest_sessions_token_hash_format" CHECK ("token_hash" ~ '^[0-9a-f]{64}$')
);

CREATE TABLE "session_settings" (
    "session_id" UUID NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'system',
    "interests" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "default_transport_mode" TEXT,
    "personalization_enabled" BOOLEAN NOT NULL DEFAULT true,
    "preference_version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "session_settings_pkey" PRIMARY KEY ("session_id")
);

CREATE UNIQUE INDEX "guest_sessions_token_hash_key" ON "guest_sessions"("token_hash");
CREATE INDEX "guest_sessions_home_city_id_idx" ON "guest_sessions"("home_city_id");
CREATE INDEX "guest_sessions_last_seen_at_idx" ON "guest_sessions"("last_seen_at");
CREATE INDEX "guest_sessions_absolute_expires_at_idx" ON "guest_sessions"("absolute_expires_at");

ALTER TABLE "guest_sessions" ADD CONSTRAINT "guest_sessions_home_city_id_fkey"
    FOREIGN KEY ("home_city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "session_settings" ADD CONSTRAINT "session_settings_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "guest_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TYPE "admin_role" AS ENUM ('DATA_ADMIN');
CREATE TYPE "admin_audit_kind" AS ENUM ('city', 'category', 'source', 'item');

CREATE TABLE "admin_users" (
    "id" UUID NOT NULL,
    "issuer" VARCHAR(1024) NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "role" "admin_role",
    "authorization_revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "admin_users_issuer_length" CHECK (octet_length("issuer") BETWEEN 1 AND 1024),
    CONSTRAINT "admin_users_subject_length" CHECK (octet_length("subject") BETWEEN 1 AND 255)
);

CREATE TABLE "admin_sessions" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "authorization_revision" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "admin_sessions_token_hash_format" CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "admin_sessions_expiry" CHECK ("expires_at" > "created_at")
);

CREATE TABLE "admin_audit_log" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "target_kind" "admin_audit_kind" NOT NULL,
    "target_id" VARCHAR(128) NOT NULL,
    "previous_enabled" BOOLEAN NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "admin_audit_log_target_id_present" CHECK (length("target_id") > 0),
    CONSTRAINT "admin_audit_log_state_changed" CHECK ("previous_enabled" <> "enabled")
);

CREATE UNIQUE INDEX "admin_users_issuer_subject_key" ON "admin_users"("issuer", "subject");
CREATE UNIQUE INDEX "admin_sessions_token_hash_key" ON "admin_sessions"("token_hash");
CREATE INDEX "admin_sessions_admin_user_id_idx" ON "admin_sessions"("admin_user_id");
CREATE INDEX "admin_sessions_expires_at_idx" ON "admin_sessions"("expires_at");
CREATE INDEX "admin_audit_log_admin_user_id_created_at_idx" ON "admin_audit_log"("admin_user_id", "created_at");
CREATE INDEX "admin_audit_log_request_id_idx" ON "admin_audit_log"("request_id");

ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_user_id_fkey"
    FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_admin_user_id_fkey"
    FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "advance_admin_authorization_revision"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.authorization_revision := OLD.authorization_revision + 1;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "admin_users_role_changed"
    BEFORE UPDATE OF "role" ON "admin_users"
    FOR EACH ROW WHEN (OLD.role IS DISTINCT FROM NEW.role)
    EXECUTE FUNCTION "advance_admin_authorization_revision"();

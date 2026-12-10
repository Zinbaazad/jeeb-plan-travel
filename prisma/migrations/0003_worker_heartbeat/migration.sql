CREATE TABLE "worker_heartbeat" (
    "replica_id" VARCHAR(128) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "worker_heartbeat_pkey" PRIMARY KEY ("replica_id")
);

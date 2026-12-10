# 015 · Worker and image architecture checkpoint

T-009 supplies two plain Node entrypoints. T-010 builds them through the worker target with the pinned Linux base and production dependency lock. The web target uses the Next standalone output and copies its static and public assets. Each runtime uses an exec-form command under a non-root identity. [Image targets](../../Dockerfile)

Compose waits for PostgreSQL, runs the one-shot migrator and then starts web and worker. The local Compose wrapper provisions separate fixture roles after migration. Production uses the migration command from the worker image with a separate migration credential. The developer DB-only override binds PostgreSQL to loopback. [Compose services](../../docker-compose.yml) · [Release migration decision](012-worker-and-release-migration.md)

The Linux smoke covers fresh and baseline databases, migration failure, assets, port bindings and the fixture role restrictions. Record results for the reviewed commit on the T-010 status entry. Darkube identity, private networking and TLS evidence belong to Q-01.

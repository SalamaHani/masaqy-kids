#!/bin/sh
# Runs automatically on the first start of an empty Postgres volume, and is safe to re-run:
#   docker compose exec postgres sh /docker-entrypoint-initdb.d/01-service-schemas.sh
#
# ADR 0002: one login role + one schema per service. A role owns only its schema.
# Databases:
#   $POSTGRES_DB          development data
#   ${POSTGRES_DB}_test   e2e tests (wiped by the test suites)
#   ${POSTGRES_DB}_shadow Prisma's scratch database for `prisma migrate dev`
set -eu

SERVICES="identity_svc:identity:IDENTITY_DB_PASSWORD
lms_svc:lms:LMS_DB_PASSWORD
activities_svc:activities:ACTIVITIES_DB_PASSWORD
billing_svc:billing:BILLING_DB_PASSWORD
notifications_svc:notifications:NOTIFICATIONS_DB_PASSWORD"


# 1. roles (cluster-wide)
echo "$SERVICES" | while IFS=: read -r role schema pwvar; do
  eval "pw=\${$pwvar}"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -v role="$role" -v pw="$pw" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'role', :'pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'role') \gexec
SELECT format('ALTER ROLE %I PASSWORD %L', :'role', :'pw') \gexec
SQL
done

# 2. databases
for db in "$POSTGRES_DB" "${POSTGRES_DB}_test" "${POSTGRES_DB}_shadow"; do
  exists=$(psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres -tAc \
    "SELECT 1 FROM pg_database WHERE datname = '$db'")
  [ "$exists" = "1" ] || psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -c "CREATE DATABASE \"$db\""

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db" \
    -c "REVOKE ALL ON SCHEMA public FROM PUBLIC;" \
    -c "REVOKE CONNECT ON DATABASE \"$db\" FROM PUBLIC;" >/dev/null

  echo "$SERVICES" | while IFS=: read -r role schema pwvar; do
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db" \
      -c "CREATE SCHEMA IF NOT EXISTS \"$schema\" AUTHORIZATION $role;" \
      -c "GRANT CONNECT ON DATABASE \"$db\" TO $role;" >/dev/null
  done
done

# Prisma drops and recreates the schema in the shadow database, so roles may CREATE there.
# Never grant this on the real databases.
echo "$SERVICES" | while IFS=: read -r role schema pwvar; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "${POSTGRES_DB}_shadow" \
    -c "GRANT CREATE ON DATABASE \"${POSTGRES_DB}_shadow\" TO $role;" >/dev/null
done

# 3. each role searches only its own schema
echo "$SERVICES" | while IFS=: read -r role schema pwvar; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -c "ALTER ROLE $role SET search_path = \"$schema\";" >/dev/null
done

echo "service roles, schemas and databases ready"

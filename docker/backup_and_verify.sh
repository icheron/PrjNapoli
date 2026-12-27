#!/bin/sh
set -e

# ==============================================================================
# NAPOLI Production Database Automated Encrypted Backup & Restore Verification
# ==============================================================================

BACKUP_DIR="/backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/napoli_backup_${TIMESTAMP}.sql.gz.enc"
TEST_DB="napoli_restore_verify_temp"
RETENTION_DAYS=30

echo "[$(date)] Starting daily encrypted PostgreSQL backup..."

# 1. Stream pg_dump through gzip and AES-256-CBC encryption using PBKDF2
export PGPASSWORD="${POSTGRES_PASSWORD}"

pg_dump -h postgres -U "${POSTGRES_USER}" "${POSTGRES_DB}" | \
  gzip -9 | \
  openssl enc -aes-256-cbc -salt -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -out "${BACKUP_FILE}"

# 2. Verify backup file was created and is non-empty (> 5KB)
FILE_SIZE=$(wc -c < "${BACKUP_FILE}")
if [ "${FILE_SIZE}" -lt 5120 ]; then
  echo "[ERROR] Backup file size is suspiciously small (${FILE_SIZE} bytes). Aborting with failure."
  exit 1
fi
echo "[SUCCESS] Encrypted backup file created: ${BACKUP_FILE} (${FILE_SIZE} bytes)"

# 3. Automated Restore Verification Drill (ISO 27001 Requirement)
echo "[VERIFICATION] Executing dry-run restore drill to verify database integrity..."
dropdb -h postgres -U "${POSTGRES_USER}" --if-exists "${TEST_DB}"
createdb -h postgres -U "${POSTGRES_USER}" "${TEST_DB}"

openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "${BACKUP_FILE}" | \
  gunzip | \
  psql -h postgres -U "${POSTGRES_USER}" -d "${TEST_DB}" -v ON_ERROR_STOP=1 > /dev/null

# Clean up verification test database
dropdb -h postgres -U "${POSTGRES_USER}" "${TEST_DB}"
echo "[VERIFICATION SUCCESS] Dry-run database restore completed without errors. Backup integrity confirmed."

# 4. Prune backups older than retention policy
find "${BACKUP_DIR}" -type f -name "napoli_backup_*.sql.gz.enc" -mtime +"${RETENTION_DAYS}" -delete
echo "[CLEANUP] Pruned archive files older than ${RETENTION_DAYS} days."

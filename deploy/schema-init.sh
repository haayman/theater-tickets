#!/usr/bin/env bash
# Lege database voor een nieuwe organisatie: schema, procedure en triggers uit
# packages/api/database als één bestand voor initdb/.
#
#   deploy/schema-init.sh > initdb/01-schema.sql
set -euo pipefail
cd "$(dirname "$0")/../packages/api/database"

cat schema.sql
echo
sed -E 's/DEFINER=`[^`]*`@`[^`]*` //' update_counts.sql
echo
for file in *_before_*.sql *_after_*.sql; do
  echo 'DELIMITER $$'
  cat "$file"
  echo '$$'
  echo 'DELIMITER ;'
done

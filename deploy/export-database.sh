#!/usr/bin/env bash
# Export van een bestaande database, voor initdb/ van een nieuwe MySQL-container.
#
#   deploy/export-database.sh <database> <uitvoer.sql.gz> [mysqldump-opties]
#   bv. deploy/export-database.sh crescendo initdb/01-crescendo.sql.gz -u arjen -p
#
# mysqldump vraagt zelf om het wachtwoord (-p), zodat het niet in de shellgeschiedenis
# komt. De export bevat tabellen, gegevens, triggers en de procedure; DEFINER is
# eruit gehaald, zodat ze ook werken op een server zonder die gebruiker.
set -euo pipefail

if [[ $# -lt 2 ]]; then
  sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
fi

database="$1"
output="$2"
shift 2

umask 077
mysqldump --single-transaction --routines --triggers --events \
    --no-tablespaces --set-gtid-purged=OFF "$@" "$database" \
  | sed -E 's/DEFINER=`[^`]*`@`[^`]*` ?//g' \
  | gzip > "$output.tmp"
mv "$output.tmp" "$output"
echo "export gemaakt: $output ($(du -h "$output" | cut -f1))"

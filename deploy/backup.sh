#!/usr/bin/env bash
# Dagelijkse dump van de database naar /backups (een map of mountpoint op de host).
# Draait in de backup-container (zie docker-compose.yml).
#
#   backup.sh        wacht tot BACKUP_TIME en maakt dan elke dag een dump
#   backup.sh now    maakt meteen één dump en stopt
#
# Een dump is ook te gebruiken als initdb/ voor een nieuwe database: DEFINER is
# eruit gehaald, zodat triggers en de procedure op elke server werken.
set -euo pipefail

BACKUP_TIME="${BACKUP_TIME:-03:00}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
umask 077

dump() {
  local name
  name="tickets-$(date +%Y-%m-%d-%H%M%S).sql.gz"
  # eerst naar een tijdelijk bestand: een halve dump krijgt nooit de echte naam
  mysqldump -h mysql -uroot --single-transaction --routines --triggers --events \
      --no-tablespaces --set-gtid-purged=OFF tickets \
    | sed -E 's/DEFINER=`[^`]*`@`[^`]*` ?//g' \
    | gzip > "/backups/.${name}.tmp"
  mv "/backups/.${name}.tmp" "/backups/${name}"
  echo "$(date '+%F %T') dump gemaakt: ${name}"
  find /backups -maxdepth 1 -name 'tickets-*.sql.gz' -mtime +"${BACKUP_KEEP_DAYS}" -print -delete
}

if [[ "${1:-}" == "now" ]]; then
  dump
  exit 0
fi

while true; do
  now=$(date +%s)
  next=$(date -d "today ${BACKUP_TIME}" +%s)
  (( next <= now )) && next=$(date -d "tomorrow ${BACKUP_TIME}" +%s)
  echo "$(date '+%F %T') volgende dump: $(date -d "@${next}" '+%F %T')"
  sleep $(( next - now ))
  # een mislukte dump stopt de container niet; de volgende dag gewoon opnieuw
  dump || echo "$(date '+%F %T') dump MISLUKT" >&2
done

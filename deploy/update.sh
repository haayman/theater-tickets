#!/usr/bin/env bash
# Nieuwe versie van één organisatie ophalen en starten. Draai het in de map van de
# organisatie op de server (bv. /srv/tickets/semprecrescendo):
#
#   ./update.sh              de nieuwste versie (tag "latest")
#   ./update.sh <commit>     een bepaalde versie, ook om terug te gaan (zie deploys.log)
#   ./update.sh status       welke versie draait er
#
# Haalt compose.yaml, backup.sh en dit script uit dezelfde image, zodat ze altijd
# bij de versie passen. Start de nieuwe versie niet goed, dan gaat het automatisch
# terug naar de vorige.
set -euo pipefail

KEEP_IMAGES=3

fail() { echo "update: $*" >&2; exit 1; }
log() { echo "$(date '+%F %T') $*"; }

cd "$(dirname "$0")"
[[ -f .env ]] || fail "geen .env in $(pwd); richt de organisatie eerst in (deploy/README.md)"
# compose.yaml controleert dit niet zelf (een melding daar ziet een secret-scanner als wachtwoord)
for var in APP DB_PASSWORD DB_ROOT_PASSWORD; do
  grep -q "^$var=." .env || fail "$var ontbreekt in .env (deploy/README.md)"
done

current_tag() { sed -n 's/^IMAGE_TAG=//p' .env; }

# zelfde image als in compose.yaml; TICKETS_IMAGE in .env voor een andere registry
IMAGE="$(sed -n 's/^TICKETS_IMAGE=//p' .env)"
IMAGE="${IMAGE:-ghcr.io/haayman/theater-tickets}"

set_tag() {
  if grep -q '^IMAGE_TAG=' .env; then
    sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env
  else
    echo "IMAGE_TAG=$1" >> .env
  fi
}

# compose.yaml en backup.sh uit de image; update.sh pas na afloop (zie onder)
extract_files() {
  local image="$1"
  for file in compose.yaml backup.sh update.sh; do
    docker run --rm --entrypoint cat "$image" "/app/deploy/$file" > "$file.new"
  done
  mv compose.yaml.new compose.yaml
  mv backup.sh.new backup.sh
}

if [[ "${1:-}" == "status" ]]; then
  echo "draait: $(current_tag)"
  docker compose ps --format '{{.Service}}: {{.Status}}'
  exit 0
fi

if [[ -n "${1:-}" ]]; then
  [[ "$1" =~ ^[0-9a-f]{40}$ ]] || fail "'$1' is geen volledige commit"
  tag="$1"
  log "$IMAGE:$tag ophalen"
  docker image inspect "$IMAGE:$tag" >/dev/null 2>&1 || docker pull --quiet "$IMAGE:$tag"
else
  log "$IMAGE:latest ophalen"
  docker pull --quiet "$IMAGE:latest"
  # de commit van "latest", zodat .env en deploys.log een vaste versie noemen
  tag=$(docker image inspect "$IMAGE:latest" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')
  [[ "$tag" =~ ^[0-9a-f]{40}$ ]] || fail "de image noemt geen commit (label org.opencontainers.image.revision)"
  docker tag "$IMAGE:latest" "$IMAGE:$tag"
fi

previous="$(current_tag)"
if [[ "$tag" == "$previous" ]]; then
  log "draait al $tag"
fi

extract_files "$IMAGE:$tag"
set_tag "$tag"
log "$tag starten"
if ! docker compose up -d --wait --wait-timeout 300 --remove-orphans; then
  docker compose logs --tail 50 api client >&2 || true
  if [[ -n "$previous" && "$previous" != "$tag" ]]; then
    log "MISLUKT, terug naar $previous" >&2
    extract_files "$IMAGE:$previous"
    set_tag "$previous"
    docker compose up -d --wait --wait-timeout 300 --remove-orphans || true
  fi
  rm -f update.sh.new
  fail "$tag start niet"
fi
echo "$(date '+%F %T') $tag" >> deploys.log
log "draait nu $tag"

# oude images opruimen; de laatste paar blijven voor terugzetten. Een image die een
# andere organisatie op deze server nog gebruikt, weigert docker te verwijderen.
docker image ls "$IMAGE" --format '{{.Tag}}' \
  | grep -vx -e "$tag" -e latest | tail -n +"$KEEP_IMAGES" \
  | while read -r old; do docker image rm "$IMAGE:$old" >/dev/null 2>&1 || true; done \
  || true  # niets op te ruimen

# als laatste: dit script zelf vervangen (mv geeft een nieuw bestand, het draaiende
# script leest gewoon het oude verder)
chmod +x update.sh.new
mv update.sh.new update.sh

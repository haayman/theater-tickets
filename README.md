# theater-tickets

Kaartverkoop voor theatergroepen en muziekverenigingen. Eén app bedient meerdere
organisaties; elke organisatie heeft een eigen database en een eigen thema (naam,
logo, kleuren, mails).

- voorstellingen en uitvoeringen beheren
- online reserveren en betalen via Mollie
- tickets met QR-code per mail, met agenda-uitnodiging
- kassa-scherm om tickets bij de ingang te controleren
- annuleren en terugbetalen, wachtlijst en kaarten te koop aanbieden
- gebruikers met de rollen beheerder, kassa en speler

## Opbouw

| Map | Inhoud |
|---|---|
| `packages/api` | API: NestJS, MikroORM (MySQL), BullMQ (Redis) voor mail en betalingen |
| `packages/client` | site en beheer: Nuxt met Vuetify |
| `themes/<naam>` | thema per organisatie, zie [themes/README.md](themes/README.md) |
| `deploy` | `docker-compose.yml` voor een server en databasescripts |

De Docker-image `ghcr.io/haayman/theater-tickets` bevat de API en de site, zonder
thema of instellingen. Bij elke merge naar `master` test GitHub Actions de code en
publiceert een nieuwe image (`:latest` en `:<commit>`).

## Installatie

Per organisatie draaien vier containers: API, site, MySQL en Redis. Een cronjob op
de server maakt dagelijks een backup. Het thema en de instellingen staan op de
server en worden in de containers gekoppeld. MySQL en Redis zijn alleen intern
bereikbaar; de site luistert op `127.0.0.1` voor een reverse proxy op dezelfde
machine.

In de voorbeelden heet de organisatie `semprecrescendo`.

### Vereisten

- Linux met Docker en de compose-plugin
- een reverse proxy met HTTPS, bijvoorbeeld nginx
- een Mollie-account en een mailserver of Gmail-account

### 1. Map aanmaken

```sh
mkdir -p /srv/tickets/semprecrescendo
cd /srv/tickets/semprecrescendo
mkdir config initdb backups
```

De map ziet er na de installatie zo uit:

```
docker-compose.yml   de containers
.env                 instellingen en wachtwoorden
theme/               het thema (of een andere map, zie THEME_DIR)
config/              optioneel: production.js en local.js
initdb/              database voor de eerste start
backups/             dagelijkse dumps (zie Backups)
```

### 2. docker-compose.yml

```sh
curl -fsSLO https://raw.githubusercontent.com/haayman/theater-tickets/master/deploy/docker-compose.yml
```

<details>
<summary>Inhoud van docker-compose.yml</summary>

```yaml
# Eén organisatie: API, site, MySQL en Redis. Backups: cron op de host (README.md).
# Uitleg en de inhoud van .env: zie "Installatie" in README.md.
#
# In dezelfde map:
#   .env         alle instellingen en wachtwoorden
#   theme/       het thema (theme.json, public/, emails/); ander pad: THEME_DIR in .env
#   config/      optioneel: production.js en/of local.js voor de API
#   initdb/      database voor de eerste start

x-app: &app
  image: ghcr.io/haayman/theater-tickets:${TICKETS_TAG:-latest}
  restart: unless-stopped
  # de app kan niets wegschrijven en geen rechten bijkrijgen
  read_only: true
  tmpfs: [/tmp]
  cap_drop: [ALL]
  security_opt: ["no-new-privileges:true"]

x-healthcheck: &healthcheck
  interval: 30s
  timeout: 5s
  retries: 3
  start_period: 60s
  start_interval: 2s

services:
  api:
    <<: *app
    volumes:
      - ${THEME_DIR:-./theme}:/theme:ro
      - ./config:/config:ro
    environment:
      TZ: Europe/Amsterdam
      API_PORT: 3000
      DB_HOST: mysql
      DB_PORT: 3306
      DB_NAME: tickets
      DB_USER: tickets
      DB_PASSWORD: ${DB_PASSWORD}
      REDIS_HOST: redis
      REDIS_PORT: 6379
      JWT_PRIVATE_KEY: ${JWT_PRIVATE_KEY}
      MOLLIE_KEY: ${MOLLIE_KEY}
      SERVER_URL: ${SERVER_URL:?SERVER_URL ontbreekt in .env}
      SERVER_BANK: ${SERVER_BANK:-${SERVER_URL}}
      EMAIL_AFZENDER: ${EMAIL_AFZENDER:-}
      EMAIL_AFZENDER_EMAIL: ${EMAIL_AFZENDER_EMAIL:-}
      EMAIL_SUBJECT_PREFIX: ${EMAIL_SUBJECT_PREFIX:-}
      EMAIL_BCC: ${EMAIL_BCC:-}
      # leeg: de mailserver uit config/production.js
      MAIL_HOST: ${MAIL_HOST:-}
      MAIL_PORT: ${MAIL_PORT:-}
      MAIL_SECURE: ${MAIL_SECURE:-}
      MAIL_USER: ${MAIL_USER:-}
      MAIL_PASSWORD: ${MAIL_PASSWORD:-}
      TERUGGAVE_TERMIJN: ${TERUGGAVE_TERMIJN:-}
      LOG_LEVEL: ${LOG_LEVEL:-info}
    # gezond als de API een vraag aan de database kan beantwoorden
    healthcheck:
      <<: *healthcheck
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/voorstelling').then((response) => process.exit(response.ok ? 0 : 1), () => process.exit(1))"]
    depends_on:
      mysql: { condition: service_healthy }
      redis: { condition: service_healthy }
    # backend voor de database en Redis, default voor internet (Mollie, mail)
    networks: [backend, default]

  client:
    <<: *app
    command: ["node", "/app/client/server/index.mjs"]
    volumes:
      - ${THEME_DIR:-./theme}:/theme:ro
    environment:
      TZ: Europe/Amsterdam
      PORT: 3000
      NUXT_API_BASE_URL: http://api:3000
      NUXT_PUBLIC_TERUGGAVE_TERMIJN: ${TERUGGAVE_TERMIJN:-14}
    healthcheck:
      <<: *healthcheck
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/theme/theme.json').then((response) => process.exit(response.ok ? 0 : 1), () => process.exit(1))"]
    depends_on:
      api: { condition: service_healthy }
    # alleen bereikbaar via de reverse proxy op deze machine
    ports: ["127.0.0.1:${CLIENT_PORT:-3000}:3000"]
    networks: [default]

  mysql:
    image: mysql:8.4
    restart: unless-stopped
    # de API maakt bij migraties triggers en procedures aan als gewone gebruiker; met
    # binary logging mag dat alleen met deze instelling (er is geen replicatie)
    command: ["--log-bin-trust-function-creators=1"]
    environment:
      TZ: Europe/Amsterdam
      MYSQL_DATABASE: tickets
      MYSQL_USER: tickets
      MYSQL_PASSWORD: ${DB_PASSWORD}
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD}
    volumes:
      - mysql-data:/var/lib/mysql
      # alleen bij een lege database (de eerste start): *.sql en *.sql.gz op naam
      - ./initdb:/docker-entrypoint-initdb.d:ro
    healthcheck:
      # via TCP: slaagt pas als de definitieve server draait (niet de init-server)
      test: ["CMD-SHELL", "MYSQL_PWD=\"$$MYSQL_ROOT_PASSWORD\" mysql -h127.0.0.1 -uroot -e 'SELECT 1' tickets"]
      interval: 5s
      timeout: 5s
      retries: 60
      start_period: 5m
    networks: [backend]

  redis:
    image: redis:7.4-alpine
    restart: unless-stopped
    # appendonly: jobs overleven een herstart; noeviction: eis van BullMQ
    command: ["redis-server", "--appendonly", "yes", "--maxmemory-policy", "noeviction"]
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks: [backend]

networks:
  # database en Redis kunnen niet bij internet en zijn niet van buiten bereikbaar
  backend:
    internal: true

volumes:
  mysql-data:
  redis-data:
```

</details>

### 3. Thema

Een bestaand thema uit deze repository, met git (alleen die ene map):

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/haayman/theater-tickets.git repo
git -C repo sparse-checkout set themes/semprecrescendo
```

Zet dan in `.env`: `THEME_DIR=./repo/themes/semprecrescendo`. Bijwerken:
`git -C repo pull`.

Of zonder git:

```sh
mkdir theme
curl -fsSL https://github.com/haayman/theater-tickets/archive/refs/heads/master.tar.gz \
  | tar -xz -C theme --strip-components=3 theater-tickets-master/themes/semprecrescendo
```

Of maak een eigen thema in `theme/`; zie [themes/README.md](themes/README.md).

### 4. .env

```sh
# adres van de site; met https gaat de sessie-cookie alleen over https
SERVER_URL=https://kaarten.voorbeeld.nl
CLIENT_PORT=4002                        # per organisatie op deze server een andere poort

# geheimen: maak elk met  openssl rand -base64 32
DB_PASSWORD=
DB_ROOT_PASSWORD=
JWT_PRIVATE_KEY=                        # ondertekent inlogtokens en wachtwoordlinks
MOLLIE_KEY=live_…

# afzender van de mails
EMAIL_AFZENDER=Sempre Crescendo
EMAIL_AFZENDER_EMAIL=kaarten@voorbeeld.nl
EMAIL_SUBJECT_PREFIX=[Sempre Crescendo]
# EMAIL_BCC=

# mailserver (SMTP); laat MAIL_HOST weg bij een mailserver in config/production.js
MAIL_HOST=smtp.voorbeeld.nl
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=kaarten@voorbeeld.nl
MAIL_PASSWORD=

# dagen voor de uitvoering waarbinnen kaarten niet meer worden terugbetaald
TERUGGAVE_TERMIJN=14

# optioneel
# TICKETS_TAG=latest                    # of een commit, om een versie vast te zetten
# THEME_DIR=./theme                     # map van het thema
# LOG_LEVEL=info
```

Maak het bestand alleen leesbaar voor jezelf: `chmod 600 .env`.

### 5. Eventueel config/production.js

Voor instellingen die niet in `.env` passen. Volgorde, laatste wint: standaardwaarden
< `production.js` < `local.js` < `.env`. Het bestand moet leesbaar zijn voor de
container (`chmod 644`); zet wachtwoorden daarom in `.env`.

Gmail in plaats van SMTP: laat `MAIL_HOST`, `MAIL_PORT` en `MAIL_SECURE` weg uit
`.env`, zet in `MAIL_USER` het Gmail-adres en in `MAIL_PASSWORD` een
[app-wachtwoord](https://myaccount.google.com/apppasswords), en maak
`config/production.js`:

```js
module.exports = {
  // naar nodemailer; user en pass komen uit MAIL_USER en MAIL_PASSWORD
  mail_transport: { service: "gmail" },
};
```

Alles in `mail_transport` gaat ongewijzigd naar
[nodemailer](https://nodemailer.com/smtp/), dus ook andere instellingen kunnen hier:

```js
module.exports = {
  mail_transport: {
    host: "smtp.voorbeeld.nl",
    port: 465,
    secure: true,
    tls: { minVersion: "TLSv1.2" },
  },
  email: { bcc: "archief@voorbeeld.nl" },
};
```

### 6. Database

Een nieuwe organisatie heeft hier niets nodig: de API bouwt het schema bij de eerste
start op met de migraties (zie [Databasemigraties](#databasemigraties)).

Een bestaande database overzetten: MySQL laadt de bestanden in `initdb/` bij de
eerste start. Maak de export op een machine met een checkout van deze repository:

```sh
deploy/export-database.sh <database> 01-semprecrescendo.sql.gz -u <gebruiker> -p
```

Een dump die op een andere manier is gemaakt, bijvoorbeeld met phpMyAdmin, bevat
meestal `DEFINER=<gebruiker>@<host>` bij de procedure. Die gebruiker bestaat niet in
de nieuwe MySQL. De import lukt dan wel, maar elke wijziging aan tickets faalt met
`The user specified as a definer ... does not exist`. Haal `DEFINER` er eerst uit:

```sh
sed -i -E 's/DEFINER=`[^`]*`@`[^`]*` ?//g' 01-semprecrescendo.sql
```

Kopieer het naar `initdb/` op de server en maak het leesbaar:
`chmod 644 initdb/*`. Een onleesbaar bestand geeft geen foutmelding maar een lege
database.

MySQL leest `initdb/` alleen bij de eerste start, als de database nog leeg is. Een
aangepaste dump later opnieuw laden: `docker compose down -v` (verwijdert de
database en de wachtrijen in Redis) en daarna opnieuw starten.

### 7. Starten

```sh
docker compose up -d --wait
```

Bij een overgezette database: controleer de inhoud en verwijder daarna de export uit
`initdb/`.

```sh
docker compose exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets -e "SELECT COUNT(*) FROM reserveringen"'
```

### 8. Beheerder aanmaken

```sh
docker compose exec api node /app/api/dist/cli/create-admin.js anna anna@voorbeeld.nl "Anna de Vries"
```

Het commando toont een link waarmee de beheerder een wachtwoord instelt. Geef die
link alleen aan die persoon.

### 9. Reverse proxy

Stuur het domein door naar `http://127.0.0.1:<CLIENT_PORT>`. De site geeft `/api`
door aan de API.

De proxy moet het adres van de bezoeker in `X-Forwarded-For` zetten: de API telt
daarmee hoe vaak iemand iets probeert (rate limiting, bv. inloggen). Zonder die
header delen alle bezoekers één teller, en wat een bezoeker zelf in de header zet,
zou de API dan geloven.

Caddy doet het vanzelf:

```
kaarten.voorbeeld.nl {
    reverse_proxy 127.0.0.1:<CLIENT_PORT>
}
```

Apache (`mod_proxy_http`) ook: die voegt `X-Forwarded-For` standaard toe
(`ProxyAddHeaders On`):

```apache
<VirtualHost *:443>
    ServerName kaarten.voorbeeld.nl
    # … SSL-instellingen …
    ProxyPreserveHost On
    ProxyPass        / http://127.0.0.1:<CLIENT_PORT>/
    ProxyPassReverse / http://127.0.0.1:<CLIENT_PORT>/
</VirtualHost>
```

Bij nginx moet het erbij:

```nginx
location / {
    proxy_pass http://127.0.0.1:<CLIENT_PORT>;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

## Beheer

Voer de commando's uit in de map van de organisatie.

| Taak | Commando |
|---|---|
| Nieuwste versie | `docker compose pull && docker compose up -d --wait` |
| Bepaalde versie | `TICKETS_TAG=<commit>` in `.env`, dan `docker compose up -d --wait` |
| Thema bijwerken | `git -C repo pull`, dan `docker compose restart api` (voor de mails) |
| Status | `docker compose ps` |
| Logs | `docker compose logs -f api` (of `client`, `mysql`) |
| Herstarten | `docker compose restart api client` |

### Backups

Een cronjob op de server maakt elke nacht een dump `backups/tickets-<datum>.sql.gz`
en verwijdert dumps ouder dan 14 dagen. Zet met `crontab -e` deze twee regels in de
crontab van een gebruiker die Docker mag gebruiken, met het pad naar de map van de
organisatie:

```
SHELL=/bin/bash
0 3 * * * cd /srv/tickets/semprecrescendo && umask 077 && set -o pipefail && docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers --events --no-tablespaces --set-gtid-purged=OFF tickets' | sed -E 's/DEFINER=`[^`]*`@`[^`]*` ?//g' | gzip > backups/.dump.sql.gz && mv backups/.dump.sql.gz backups/tickets-$(date +\%F).sql.gz && find backups -name 'tickets-*.sql.gz' -mtime +14 -delete
```

- De `sed` haalt `DEFINER` uit de dump, zodat triggers en de procedure ook op een
  andere server werken.
- Mislukt de dump, dan komt er geen nieuw bestand en blijven de oude staan. Cron
  mailt de foutmelding als `MAILTO` in de crontab staat.
- Een backup met de hand: voer het deel na `0 3 * * *` uit in een shell, met `%` in
  plaats van `\%`.
- Meerdere organisaties op één server: een regel per map, op verschillende tijden.

Kopieer de dumps regelmatig naar een andere machine.

Terugzetten (overschrijft de huidige database):

```sh
docker compose stop api
gunzip -c backups/tickets-….sql.gz \
  | docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets'
docker compose start api
```

Een dump werkt ook in `initdb/` om de organisatie op een andere server te
installeren.

### Databasemigraties

De API voert bij het starten de openstaande migraties uit, vóórdat hij verzoeken
aanneemt; na `docker compose pull && docker compose up -d` is de database dus bij.
Een mislukte migratie houdt de API tegen (zie `docker compose logs api`).

De migraties staan in `packages/api/database/migrations` en draaien op volgorde van
de naam (`0002_…`, `0003_…`). Wat al gedraaid is, staat in de tabel `migrations`.

- `.sql`: een of meer statements, ook triggers en procedures (zonder `DELIMITER`).
- `.js`: voor wat niet in SQL past, zoals gegevens omzetten. Het bestand exporteert
  een default-functie die de verbinding krijgt (`mysql2/promise`):

  ```js
  export default async function (connection) {
    const [rows] = await connection.query("SELECT id, description FROM voorstellingen");
    // …
  }
  ```

Een migratie die eenmaal op een server heeft gedraaid, pas je niet meer aan: maak een
nieuwe. MySQL voert schemawijzigingen niet in een transactie uit; een migratie die
halverwege faalt, maak je met de hand af of draai je terug.

`0001_initial_schema.sql` is het schema van vóór de migraties. Bij een database die al
bestond (wel tabellen, nog geen tabel `migrations`) wordt die alleen genoteerd.

MySQL moet draaien met `--log-bin-trust-function-creators=1` (staat in
`deploy/docker-compose.yml`): anders mag de gebruiker van de API met binary logging
geen triggers of procedures aanmaken. Een bestaande installatie: neem die regel over
in de eigen `docker-compose.yml`.

## Ontwikkelen

Vereisten: pnpm en Docker. pnpm installeert de Node-versie uit `.nvmrc` zelf.

```sh
pnpm install
cp themes/semprecrescendo/.env.example themes/semprecrescendo/.env   # invullen
pnpm dev:semprecrescendo       # MySQL en Redis in Docker, dan API en site met het thema semprecrescendo
```

Instellingen die niet in `.env` passen, staan in `themes/<naam>/config/`
(`development.js`). `.env` en `config/` staan niet in git.

MySQL en Redis draaien in Docker (`docker-compose.yml` in de root, los te starten
met `pnpm docker:up`). MySQL is bereikbaar op `127.0.0.1:3307`: de database
`tickets_dev`, gebruiker `tickets`, wachtwoord `tickets` (zie `dev/mysql-init.sql`).
Alle thema's gebruiken die ene database, zodat je de sites met dezelfde
voorstellingen en reserveringen kunt vergelijken. Een lege database krijgt zijn
schema bij de eerste start van de API (de migraties).

Gegevens van een andere database overzetten, bijvoorbeeld een export van de server.
Doe dit vóór de eerste start van de API, of maak de database eerst leeg (`DROP
DATABASE` en `CREATE DATABASE`):

```sh
deploy/export-database.sh <database> /tmp/export.sql.gz -h <server> -u <gebruiker> -p
gunzip -c /tmp/export.sql.gz | docker compose exec -T mysql mysql -utickets -ptickets tickets_dev
```

Opnieuw beginnen met lege databases: `docker compose down -v` (verwijdert ook de
wachtrijen in Redis).

Een nieuw thema toevoegen aan de repository: maak `themes/<naam>` en voeg in
`package.json` een script `dev:<naam>` toe.

## Testen

```sh
cd packages/api && pnpm test                       # API, met tijdelijke MySQL en Redis in Docker
cd packages/api && pnpm test:coverage              # API, met dekking
cd packages/client && pnpm test                    # site
cd packages/client && pnpm lint && pnpm typecheck
```

De image lokaal bouwen: `docker build -t theater-tickets .`

## Kwetsbaarheden en updates

- **pnpm audit**: bij elke PR (en elke maandag op master) op de lockfile. Een
  kwetsbaarheid met niveau high of critical houdt de PR tegen; lokaal: `pnpm audit`.
- **Trivy**: scant de gebouwde image (Debian, Node en alle node_modules) vóór het
  pushen naar ghcr.io, en elke maandag de image die de servers draaien. Alleen
  high/critical waarvoor een oplossing bestaat, houdt de build tegen.
- **Renovate** (`renovate.json`): PR's voor nieuwe versies van dependencies,
  GitHub Actions en Node (.nvmrc, Dockerfile en `devEngines` samen), op
  maandagochtend; voor een bekende kwetsbaarheid meteen. Een nieuwe versie pas
  na 3 dagen. Nooit automatisch gemerged. Vereist de
  [Renovate-app](https://github.com/apps/renovate) op de repository.
- **overrides** in `pnpm-workspace.yaml`: een veilige versie van een
  dependency van een dependency, zolang dat pakket zelf nog een kwetsbare vraagt.
  Weghalen zodra het niet meer nodig is (`pnpm audit` na weghalen).

GitHub Actions staan vast op een commit (SHA) in plaats van een tag: een tag kan
worden verplaatst (zo is trivy-action in maart 2026 gekaapt). Renovate werkt de
SHA's bij.

Rood in de wekelijkse controle: Renovate-PR mergen of de versie met de hand
bijwerken, en na de merge op elke server `docker compose pull && docker compose up -d --wait`.
